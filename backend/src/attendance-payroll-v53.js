import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {clock,smartPlan,automaticPunch,validatePunch,shiftInsights} from './attendance-pilot.js';
import {pilotBranchFallback} from './attendance-fallback.js';

const deny=(status,message)=>Object.assign(Error(message),{status});
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_. -]{1,128}$/.test(v)&&v.trim()===v;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const digest=(key,domain,s)=>createHmac('sha256',key).update('hasani-v53:'+domain+':').update(s).digest('hex');
export const METHODS=Object.freeze(['PIN','NFC_PIN','QR_PIN']);
export function methodEnabled(env,method){
 return METHODS.includes(method)&&env.ATTENDANCE_PAYROLL_V53_ENABLED==='1'&&String(env.ATTENDANCE_PAYROLL_V53_METHODS??'').split(',').map(x=>x.trim()).includes(method);
}
export function selectAction(row,s,roster,mode,fallback){
 const plan=smartPlan(row,s,true,false),choices=plan.choices;
 if(!choices.length)throw deny(409,plan.message);
 if(shiftInsights(row,s,roster).shift.state==='NON_WORKING'||['ROSTER_DUPLICATE','ROSTER_BRANCH_MISMATCH','ROSTER_UNAVAILABLE'].includes(roster?.source))throw deny(409,'Roster requires administrator review.');
 if(mode==='AUTO'){
  const p=automaticPunch(row,s,true,false,roster,fallback);
  if(!p.action)throw deny(409,p.message);
  return p.action;
 }
 const open=choices.filter(x=>x!=='MAIN OUT'&&x.endsWith(' OUT'));
 if(mode==='MAIN'){
  if(choices.includes('MAIN IN'))return 'MAIN IN';
  if(open.length)throw deny(409,'Finish the open break first.');
  if(choices.includes('MAIN OUT'))return 'MAIN OUT';
 }else if(mode==='BREAK'){
  if(open.length===1)return open[0];
  if(open.length>1)throw deny(409,'Multiple open breaks; contact payroll.');
  const band=s.minute<720?'MORNING IN':s.minute<960?'AFTERNOON IN':'EVENING IN';
  if(choices.includes(band))return band;
 }
 throw deny(409,'No eligible operation for this selection.');
}
async function rosterFor(c,employee,date,branch){
 const q=await c.query('SELECT branch_id,shift_start::text AS shift_start,shift_end::text AS shift_end,break_minutes,assignment_type FROM public.daily_rosters WHERE employee_id=$1 AND roster_date=$2::date',[employee,date]);
 const match=(rows,source)=>rows.length>1?{source:'ROSTER_DUPLICATE'}:rows.length===1?(String(rows[0].branch_id)===branch?{...rows[0],source,...(source==='WEEKLY'?{assignment_type:'SHIFT'}:{})}:{source:'ROSTER_BRANCH_MISMATCH'}):null;
 if(q.rows.length)return match(q.rows,'DAILY');
 const [y,m,d]=date.split('-').map(Number);
 const w=await c.query('SELECT branch_id,shift_start::text AS shift_start,shift_end::text AS shift_end,break_minutes FROM public.monthly_rosters WHERE employee_id=$1 AND roster_year=$2 AND roster_month=$3 AND week_number=$4',[employee,y,m,Math.floor((d-1)/7)+1]);
 return match(w.rows,'WEEKLY');
}
/** No enrollment or punch routes activate unless explicitly configured. Reuse existing PIN verifier and admin guard. */
export function installAttendancePayrollV53(app,{authenticate,pool,env,now,admin,verifyPin,validCard,cardDigest}){
 const prefix='/api/attendance-payroll-v53/';
 const key=(enrollment=false,terminal=false)=>{
  if(terminal&&env.ATTENDANCE_TERMINAL_V61_RENEWAL_ENABLED==='1'){
   if(env.ATTENDANCE_CREDENTIALS_V5_ENABLED!=='1'||env.ATTENDANCE_ENROLLMENT_V54_ENABLED!=='1')throw deny(503,'Terminal renewal unavailable.');
   if(!/^[0-9a-fA-F]{64}$/.test(env.ATTENDANCE_CREDENTIALS_V5_SECRET??''))throw deny(503,'Credential configuration unavailable.');
   return Buffer.from(env.ATTENDANCE_CREDENTIALS_V5_SECRET,'hex');
  }
  if(enrollment){
   if(env.ATTENDANCE_ENROLLMENT_V54_ENABLED!=='1'||env.ATTENDANCE_CREDENTIALS_V5_ENABLED!=='1')throw deny(503,'V5.4 terminal and QR enrollment is disabled.');
  }else if(env.ATTENDANCE_PAYROLL_V53_ENABLED!=='1'||env.ATTENDANCE_CREDENTIALS_V5_ENABLED!=='1')throw deny(503,'Payroll multi-method attendance is disabled.');
  if(!/^[0-9a-fA-F]{64}$/.test(env.ATTENDANCE_CREDENTIALS_V5_SECRET??''))throw deny(503,'Credential configuration unavailable.');
  return Buffer.from(env.ATTENDANCE_CREDENTIALS_V5_SECRET,'hex');
 };
 const run=(fn,authorize=false,terminal=false)=>async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
   if(authorize&&!admin(req))throw deny(403,'Unrestricted active payroll administrator required.');
   const k=key(authorize,terminal);const c=await pool.connect();
   try{
    await c.query('BEGIN');const out=await fn(c,req,k);await c.query('COMMIT');
    // A missing photo must not obscure a committed punch.
    if(out.body.payrollSaved===true&&out.body.employeeId){
     try{const photo=(await c.query("SELECT photo_bytes FROM app_private.employee_photos WHERE employee_id=$1 AND octet_length(photo_bytes)<=524288 AND content_type IN ('image/jpeg','image/png','image/webp')",[out.body.employeeId])).rows[0];
      if(Buffer.isBuffer(photo?.photo_bytes)&&photo.photo_bytes.length)out.body.photo=photo.photo_bytes.toString('base64');
     }catch{}
    }
    return res.status(out.status??200).json(out.body);
   }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  }catch(e){return res.status(e.status??503).json({ok:false,message:e.status?e.message:'Attendance unavailable. Check payroll before retrying.'});}
 };
 const activeBranch=async(c,branch)=>{
  if(!id(branch)||(await c.query('SELECT id FROM public.branches WHERE id=$1 AND is_active=true FOR SHARE',[branch])).rows.length!==1)throw deny(403,'Active branch required.');
 };
 app.post(prefix+'device-create',authenticate,run(async(c,req,k)=>{
  const {branchId,label}=req.body??{};await activeBranch(c,branchId);
  if(!id(label))throw deny(400,'Enter a terminal label.');
  const secret=randomBytes(32).toString('base64url'),deviceId=randomUUID(),expires=new Date(now()+30*86400000);
  await c.query('INSERT INTO app_private.attendance_v53_devices(id,branch_id,label,token_digest,expires_at) VALUES($1,$2,$3,$4,$5)',[deviceId,branchId,label,digest(k,'device',secret),expires]);
  return {body:{ok:true,deviceId,deviceToken:secret,expires:expires.toISOString()}};
 },true));
 app.post(prefix+'devices',authenticate,run(async(c,req)=>{
  const branch=req.body?.branchId;await activeBranch(c,branch);
  const q=await c.query('SELECT id,label,expires_at,revoked FROM app_private.attendance_v53_devices WHERE branch_id=$1 ORDER BY expires_at DESC LIMIT 100',[branch]);
  return {body:{ok:true,devices:q.rows}};
 },true));
 app.post(prefix+'device-revoke',authenticate,run(async(c,req)=>{
  const {branchId,deviceId}=req.body??{};await activeBranch(c,branchId);
  if(!uuid(deviceId))throw deny(400,'Invalid device.');
  const q=await c.query('UPDATE app_private.attendance_v53_devices SET revoked=true WHERE id=$1 AND branch_id=$2',[deviceId,branchId]);
  if(q.rowCount!==1)throw deny(404,'Device unavailable.');
  return {body:{ok:true}};
 },true));
 app.post(prefix+'qr-issue',authenticate,run(async(c,req,k)=>{
  const {employeeId,branchId}=req.body??{};await activeBranch(c,branchId);
  if(!id(employeeId))throw deny(400,'Employee required.');
  const e=await c.query('SELECT e.employee_id FROM public.employees e JOIN app_private.attendance_credentials_v5 v ON v.employee_id=e.employee_id AND v.branch_id=e.branch_id WHERE e.employee_id=$1 AND e.branch_id=$2 AND e.is_active=true FOR UPDATE OF e,v',[employeeId,branchId]);
  if(e.rows.length!==1)throw deny(403,'Enroll the active employee PIN first.');
  const value='HSA53:'+randomBytes(32).toString('base64url');
  await c.query('INSERT INTO app_private.attendance_v53_qr(employee_id,branch_id,digest) VALUES($1,$2,$3) ON CONFLICT(employee_id) DO UPDATE SET branch_id=EXCLUDED.branch_id,digest=EXCLUDED.digest',[employeeId,branchId,digest(k,'qr',value)]);
  return {body:{ok:true,qrPayload:value}};
 },true));
 app.post(prefix+'qr-revoke',authenticate,run(async(c,req)=>{
  const {employeeId,branchId}=req.body??{};await activeBranch(c,branchId);if(!id(employeeId))throw deny(400,'Invalid employee.');
  await c.query('DELETE FROM app_private.attendance_v53_qr WHERE employee_id=$1 AND branch_id=$2',[employeeId,branchId]);return {body:{ok:true}};
 },true));
 const device=async(c,req,k,limit=false)=>{
  const a=req.headers?.authorization??'',secret=a.startsWith('Bearer ')?a.slice(7):'';
  if(!token(secret))throw deny(401,'Terminal registration required.');
  const q=await c.query('SELECT * FROM app_private.attendance_v53_devices WHERE token_digest=$1 FOR UPDATE',[digest(k,'device',secret)]);
  const d=q.rows[0],t=now();
  if(!d||d.revoked||new Date(d.expires_at).getTime()<=t)throw deny(401,'Terminal registration expired or revoked.');
  await activeBranch(c,d.branch_id);
  if(limit){
   const current=d.window_start&&t-new Date(d.window_start).getTime()<60000;
   const attempts=current?Number(d.attempts):0;
   if(attempts>=30)throw deny(429,'Terminal request limit reached. Try again shortly.');
   await c.query('UPDATE app_private.attendance_v53_devices SET window_start=$2,attempts=$3 WHERE id=$1',[d.id,current?d.window_start:new Date(t),attempts+1]);
  }
  return d;
 };
 app.post(prefix+'device-renew',run(async(c,req,k)=>{
  if(env.ATTENDANCE_TERMINAL_V61_RENEWAL_ENABLED!=='1')throw deny(503,'Terminal renewal disabled.');
  const next=req.body?.nextToken;
  if(!token(next))throw deny(400,'Invalid replacement token.');
  const d=await device(c,req,k,true),t=now(),expires=new Date(d.expires_at).getTime();
  if(t>=expires)throw deny(401,'Terminal registration expired.');
  if(t<expires-5*86400000)throw deny(409,'Renewal window not open.');
  const nextDigest=digest(k,'device',next);
  if(nextDigest===d.token_digest)throw deny(400,'Replacement must differ.');
  const until=new Date(t+30*86400000);
  await c.query('UPDATE app_private.attendance_v53_devices SET token_digest=$2,expires_at=$3 WHERE id=$1',[d.id,nextDigest,until]);
  return {body:{ok:true,deviceId:d.id,expires:until.toISOString()}};
 },false,true));
 app.post(prefix+'device-status',run(async(c,req,k)=>{
  const d=await device(c,req,k),expires=new Date(d.expires_at).getTime();
  const renewalEnabled=env.ATTENDANCE_TERMINAL_V61_RENEWAL_ENABLED==='1';
  return {body:{ok:true,branchId:d.branch_id,label:d.label,deviceId:d.id,expires:new Date(expires).toISOString(),renewalEnabled,renewalDue:renewalEnabled&&now()>=expires-5*86400000,methods:METHODS.filter(m=>methodEnabled(env,m)),faceReady:false,externalFingerprintReady:false}};
 },false,true));
 // A single transaction verifies identity, enforces branch/day/repeat guards, writes
 // actual time to the same attendance table, and stores an idempotent receipt.
 app.post(prefix+'punch',run(async(c,req,k)=>{
  const b=req.body??{};
  if(!methodEnabled(env,b.method)||!['AUTO','MAIN','BREAK'].includes(b.mode)||!uuid(b.requestId)||typeof b.pin!=='string'||!/^\d{6,8}$/.test(b.pin))throw deny(400,'Invalid or disabled attendance method.');
  if(b.method==='PIN'&&!id(b.employeeId)||b.method==='NFC_PIN'&&!validCard(b.card)||b.method==='QR_PIN'&&!(typeof b.qr==='string'&&/^HSA53:[A-Za-z0-9_-]{43}$/.test(b.qr)))throw deny(400,'Invalid credential input.');
  const d=await device(c,req,k,true);
  const reject=(status,message)=>({status,body:{ok:false,message,payrollSaved:false}});
  const lookup=b.method==='PIN'?'v.employee_id=$2':b.method==='NFC_PIN'?'v.card_digest=$2':'EXISTS (SELECT 1 FROM app_private.attendance_v53_qr q WHERE q.employee_id=v.employee_id AND q.branch_id=v.branch_id AND q.digest=$2)';
  const value=b.method==='PIN'?b.employeeId:b.method==='NFC_PIN'?cardDigest(k,b.card):digest(k,'qr',b.qr);
  const r=await c.query('SELECT v.*,v.pin_salt AS salt,v.pin_hash AS hash,e.name FROM app_private.attendance_credentials_v5 v JOIN public.employees e ON e.employee_id=v.employee_id AND e.branch_id=v.branch_id WHERE v.branch_id=$1 AND e.is_active=true AND '+lookup+' FOR UPDATE OF v,e',[d.branch_id,value]);
  if(r.rows.length!==1)return reject(403,'Credential not accepted.');
  const e=r.rows[0],t=now(),employee=e.employee_id;
  if(e.locked_until&&new Date(e.locked_until).getTime()>t)return reject(429,'Credential temporarily locked.');
  const verified=await verifyPin(b.pin,e,k);
  const count=verified?0:(e.locked_until?0:Number(e.failures))+1;
  await c.query('UPDATE app_private.attendance_credentials_v5 SET failures=$3,locked_until=$4 WHERE employee_id=$1 AND branch_id=$2',[employee,d.branch_id,count,count>=5?new Date(t+300000):null]);
  if(!verified)return reject(403,'Credential not accepted.');
  // Failures and throttling are committed even if the attendance state rejects a punch.
  const prior=(await c.query('SELECT * FROM app_private.attendance_v53_receipts WHERE device_id=$1 AND request_id=$2',[d.id,b.requestId])).rows[0];
  if(prior){
   if(prior.employee_id!==employee||prior.method!==b.method||prior.mode!==b.mode)return reject(409,'Request already used.');
   return {body:{ok:true,payrollSaved:true,employeeId:employee,name:e.name,date:String(prior.attendance_date instanceof Date?prior.attendance_date.toISOString().slice(0,10):prior.attendance_date),action:prior.action,time:prior.saved_time,replayed:true}};
  }
  const s=clock(new Date(now())),rows=(await c.query('SELECT to_jsonb(a) AS row FROM public.attendance a WHERE a.employee_id=$1 AND a.attendance_date=$2::date FOR UPDATE OF a',[employee,s.date])).rows;
  if(rows.length>1||rows[0]&&rows[0].row.branch_id!==d.branch_id)return reject(409,'Attendance branch or duplicate record requires administrator review.');
  const row=rows[0]?.row??null,roster=await rosterFor(c,employee,s.date,d.branch_id);
  let action,field;
  try{action=selectAction(row,s,roster,b.mode,b.mode==='AUTO'?pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,d.branch_id):null);field=validatePunch(action,row,s.minute,false);}catch(err){if(err.status)return reject(err.status,err.message);throw err;}
  const saved=row?await c.query('UPDATE public.attendance SET '+field+'=$1 WHERE employee_id=$2 AND attendance_date=$3::date AND branch_id=$4 AND is_submitted=false RETURNING '+field+' AS saved_time',[s.time,employee,s.date,d.branch_id]):await c.query("INSERT INTO public.attendance(employee_id,branch_id,attendance_date,check_in,status,is_submitted) VALUES($1,$2,$3::date,$4,'Present',false) ON CONFLICT(employee_id,attendance_date) DO NOTHING RETURNING check_in AS saved_time",[employee,d.branch_id,s.date,s.time]);
  if(saved.rowCount!==1)return reject(409,'Attendance changed; no punch saved.');
  const time=String(saved.rows[0].saved_time);
  await c.query('INSERT INTO app_private.attendance_v53_receipts(device_id,request_id,employee_id,attendance_date,action,saved_time,method,mode) VALUES($1,$2,$3,$4::date,$5,$6,$7,$8)',[d.id,b.requestId,employee,s.date,action,time,b.method,b.mode]);
  return {body:{ok:true,payrollSaved:true,employeeId:employee,name:e.name,date:s.date,action,time,replayed:false}};
 }));
}
