/** Read-only, admin-scoped operational telemetry. No credentials, biometric templates,
 * payroll writes, fabricated terminal heartbeats, or local queue claims. */
const CONTROL='app_private.attendance_hq_device_v22';
const RECEIPTS='app_private.attendance_pilot_v63_receipts';
const DEVICES='app_private.attendance_v53_devices';
const TELEMETRY='app_private.attendance_v83_pilot_telemetry';
const PILOT='HED2073';
const verifiedHeartbeat=(b,pilot,branchId)=>b.branchId===branchId&&['RECENT_HEARTBEAT','STALE_HEARTBEAT'].includes(pilot.health)?pilot.lastSeen:null;
const count=value=>Number.isSafeInteger(Number(value))&&Number(value)>=0?Number(value):0;
const exists=async(db,name)=>(await db.query('SELECT to_regclass($1) IS NOT NULL AS exists',[name])).rows[0]?.exists===true;
export function pilotHealth({configured,controlReady,enabled,lastSeen},nowMs){
 if(!configured)return 'NOT_CONFIGURED';
 if(!controlReady)return 'NOT_MONITORED';
 if(!enabled)return 'PAUSED';
 const seen=lastSeen?new Date(lastSeen).getTime():NaN;
 if(!Number.isFinite(seen)||seen>nowMs)return 'NO_VERIFIED_HEARTBEAT';
 return nowMs-seen<=120000?'RECENT_HEARTBEAT':'STALE_HEARTBEAT';
}
export async function readEnterpriseStatus(pool,env,stamp,nowMs){
 const configured=env.ATTENDANCE_PILOT_ENABLED==='1'&&!!env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY;
 const [controlReady,ledgerReady,devicesReady,branches,employee]=await Promise.all([
  exists(pool,CONTROL),exists(pool,RECEIPTS),exists(pool,DEVICES),
  pool.query('SELECT id,name FROM public.branches WHERE is_active=true ORDER BY name'),
  pool.query('SELECT e.branch_id FROM public.employees e JOIN public.branches b ON b.id=e.branch_id WHERE e.employee_id=$1 AND e.is_active=true AND b.is_active=true',[PILOT])
 ]);
 const [control,receiptRows,registrations]=await Promise.all([
  controlReady?pool.query('SELECT enabled,last_seen_at FROM '+CONTROL+' WHERE id=$1',[PILOT]):{rows:[]},
  ledgerReady?pool.query("SELECT branch_id, count(*) FILTER (WHERE attendance_date=$1::date AND outcome='COMMITTED')::int AS committed_today, count(*) FILTER (WHERE outcome='PENDING_REVIEW')::int AS pending_review, count(*) FILTER (WHERE attendance_date=$1::date AND outcome='REVIEWED')::int AS reviewed_today FROM "+RECEIPTS+" WHERE attendance_date=$1::date OR outcome='PENDING_REVIEW' GROUP BY branch_id",[stamp.date]):{rows:[]},
  devicesReady?pool.query('SELECT branch_id,count(*) FILTER (WHERE revoked=false AND expires_at>$1)::int AS valid_registration,count(*) FILTER (WHERE revoked=true)::int AS revoked_registration,count(*) FILTER (WHERE revoked=false AND expires_at<=$1)::int AS expired_registration FROM '+DEVICES+' GROUP BY branch_id',[new Date(nowMs)]):{rows:[]}
 ]);
 const c=control.rows[0],branchId=employee.rows.length===1?String(employee.rows[0].branch_id):null;
 const pilot={employeeId:PILOT,branchId,configured,controlReady:controlReady&&!!c,enabled:c?.enabled===true,lastSeen:c?.last_seen_at??null};
 pilot.health=pilotHealth(pilot,nowMs);
 const byReceipt=new Map(receiptRows.rows.map(r=>[String(r.branch_id),r])),byDevice=new Map(registrations.rows.map(r=>[String(r.branch_id),r]));
 const branchRows=branches.rows.map(b=>{const id=String(b.id),r=byReceipt.get(id)??{},d=byDevice.get(id)??{};
  return {branchId:id,branchName:String(b.name),pilotHealth:id===branchId?pilot.health:'NO_PILOT_TELEMETRY',
   committedToday:ledgerReady?count(r.committed_today):null,pendingReview:ledgerReady?count(r.pending_review):null,reviewedToday:ledgerReady?count(r.reviewed_today):null,
   validRegistrations:devicesReady?count(d.valid_registration):null,expiredRegistrations:devicesReady?count(d.expired_registration):null,revokedRegistrations:devicesReady?count(d.revoked_registration):null};
 });
 const telemetryEnabled=env.ATTENDANCE_PILOT_TELEMETRY_V83_ENABLED==='1';
 let snapshot=null;
 if(telemetryEnabled&&branchId&&pilot.configured&&pilot.enabled&&await exists(pool,TELEMETRY)){
  snapshot=(await pool.query('SELECT received_at,apk_version,local_pending FROM '+TELEMETRY+' WHERE pilot_id=$1 AND branch_id=$2',[PILOT,branchId])).rows[0]??null;
 }
 const received=snapshot?new Date(snapshot.received_at).getTime():NaN;
 const observed=Number.isFinite(received)&&received<=nowMs;
 const fresh=observed&&nowMs-received<=120000;
 const pending=fresh&&[0,1].includes(snapshot.local_pending)?snapshot.local_pending:null;
 const alerts=[];
 if(observed&&!fresh)alerts.push({code:'STALE_DEVICE_REPORT',severity:'warning',branchId});
 if(pilot.health==='STALE_HEARTBEAT'||pilot.health==='NO_VERIFIED_HEARTBEAT') alerts.push({code:pilot.health,severity:'warning',branchId});
 for(const b of branchRows){
  if(b.expiredRegistrations>0) alerts.push({code:'EXPIRED_REGISTRATION',severity:'warning',branchId:b.branchId,count:b.expiredRegistrations});
  if(b.pendingReview>0) alerts.push({code:'PAYROLL_REVIEW_REQUIRED',severity:'warning',branchId:b.branchId,count:b.pendingReview});
  b.deviceMonitoring={heartbeat:b.pilotHealth,lastHeartbeat:verifiedHeartbeat(b,pilot,branchId),localPending:b.branchId===branchId?pending:null,apkVersion:b.branchId===branchId&&fresh?snapshot.apk_version:null,lastReport:b.branchId===branchId&&observed?snapshot.received_at:null,reportState:b.branchId===branchId&&observed?(fresh?'RECENT':'STALE'):'UNKNOWN',lastSuccessfulSync:null,scannerHealth:'UNKNOWN'};
 }
 const sum=key=>receiptRows.rows.reduce((n,r)=>n+count(r[key]),0);
 return {deviceMonitoringVersion:'8.3',alerts,date:stamp.date,time:stamp.time,plannedTerminals:12,activeBranches:branchRows.length,pilot,
  monitoredPilotCount:pilot.controlReady&&branchId?1:0,recentPilotHeartbeats:branchId&&pilot.health==='RECENT_HEARTBEAT'?1:0,
  ledgerReady,devicesReady,committedToday:ledgerReady?sum('committed_today'):null,pendingReview:ledgerReady?sum('pending_review'):null,reviewedToday:ledgerReady?sum('reviewed_today'):null,
  localUnuploaded:pending,as608ProductionEnabled:false,multiEmployeeQueueProductionEnabled:false,
  explicitIntentEnabled:env.ATTENDANCE_PILOT_INTENT_V66_ENABLED==='1',queueEnabled:env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED==='1',
  alternateMethodsEnabled:env.ATTENDANCE_CREDENTIALS_V5_ENABLED==='1'&&env.ATTENDANCE_PAYROLL_V53_ENABLED==='1',branches:branchRows};
}
