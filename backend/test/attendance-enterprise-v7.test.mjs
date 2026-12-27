import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readEnterpriseStatus,pilotHealth} from '../src/attendance-enterprise-v7.js';
import {classifyVerifiedDualThumbV7} from '../src/attendance-dual-thumb-policy.js';
import {installAttendanceHq} from '../src/attendance-hq.js';
import {HQ_HTML,HQ_JS} from '../src/attendance-hq-ui.js';
import {enterpriseHtml,V7_JS} from '../src/attendance-enterprise-ui-v7.js';
const now=Date.parse('2026-12-27T08:00:00Z'),stamp={date:'2026-12-27',time:'16:00:00',minute:960};
const env={ATTENDANCE_PILOT_ENABLED:'1',ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY:'never-return-this-key',ATTENDANCE_PILOT_QUEUE_V63_ENABLED:'1'};
test('V7 verified thumb intent respects flexible pairs and protected payroll state',()=>{
 const roster={source:'DAILY',assignment_type:'SHIFT',shift_start:'09:00',shift_end:'18:00',break_minutes:90};
 const row={check_in:'09:00',status:'Present',is_submitted:false};
 const plan=(thumb,r)=>classifyVerifiedDualThumbV7(thumb,r,stamp,true,roster);
 assert.equal(plan('RIGHT_THUMB',null).action,'MAIN IN');
 assert.equal(plan('RIGHT_THUMB',row).action,'MAIN OUT');
 assert.equal(plan('LEFT_THUMB',row).action,'MORNING IN');
 assert.equal(plan('LEFT_THUMB',{...row,morning_in:'10:00'}).action,'MORNING OUT');
 assert.equal(plan('RIGHT_THUMB',{...row,morning_in:'10:00'}).action,null);
 assert.equal(plan('LEFT_THUMB',{...row,morning_in:'10:00',morning_out:'10:30'}).action,'AFTERNOON IN');
 const three={...row,morning_in:'10:00',morning_out:'10:20',afternoon_in:'11:00',afternoon_out:'11:20',overtime_in:'13:00',overtime_out:'13:30'};
 assert.equal(plan('LEFT_THUMB',three).review,true);
 assert.equal(plan('LEFT_THUMB',{...three,is_submitted:true}).action,null);
 assert.equal(plan('UNKNOWN',row).action,null);
});
test('V7 terminal registration never implies online, no fabricated local queue',async()=>{
 const calls=[];
 const db={query:async(sql,params)=>{calls.push(sql);assert.match(sql,/^SELECT /);
  if(sql.includes('to_regclass'))return {rows:[{exists:true}]};
  if(sql.includes('FROM public.branches'))return {rows:[{id:'B',name:'Branch B'},{id:'C',name:'Branch C'}]};
  if(sql.includes('FROM public.employees'))return {rows:[{branch_id:'B'}]};
  if(sql.includes('enabled,last_seen_at'))return {rows:[{enabled:true,last_seen_at:new Date(now-30000)}]};
  if(sql.includes('committed_today'))return {rows:[{branch_id:'B',committed_today:8,pending_review:2,reviewed_today:1}]};
  if(sql.includes('valid_registration'))return {rows:[{branch_id:'C',valid_registration:4,expired_registration:1,revoked_registration:2}]};
  throw Error(sql);
 }};
 const r=await readEnterpriseStatus(db,env,stamp,now);
 assert.equal(r.recentPilotHeartbeats,1);assert.equal(r.monitoredPilotCount,1);assert.equal(r.branches[1].validRegistrations,4);assert.equal(r.branches[1].pilotHealth,'NO_PILOT_TELEMETRY');
 assert.equal(r.committedToday,8);assert.equal(r.pendingReview,2);assert.equal(r.localUnuploaded,null);
 assert.equal(r.deviceMonitoringVersion,'8.3');
 assert.equal(r.branches[0].deviceMonitoring.lastHeartbeat.getTime(),now-30000);
 assert.equal(r.branches[1].deviceMonitoring.lastHeartbeat,null);
 assert.equal(r.branches[1].deviceMonitoring.localPending,null);
 assert.equal(r.branches[1].deviceMonitoring.scannerHealth,'UNKNOWN');
 assert.ok(r.alerts.some(a=>a.code==='EXPIRED_REGISTRATION'&&a.branchId==='C'&&a.count===1));
 assert.ok(r.alerts.some(a=>a.code==='PAYROLL_REVIEW_REQUIRED'&&a.branchId==='B'&&a.count===2));
 assert.equal(r.as608ProductionEnabled,false);assert.equal(r.multiEmployeeQueueProductionEnabled,false);
 assert.ok(!JSON.stringify(r).includes(env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY));assert.ok(calls.length>4);
});
test('V7 unavailable optional tables report unknown and never create tables',async()=>{
 const db={query:async(sql)=>{assert.match(sql,/^SELECT /);if(sql.includes('to_regclass'))return {rows:[{exists:false}]};return {rows:[]};}};
 const r=await readEnterpriseStatus(db,env,stamp,now);
 assert.equal(r.ledgerReady,false);assert.equal(r.committedToday,null);assert.equal(r.pendingReview,null);assert.equal(r.pilot.health,'NOT_MONITORED');
 assert.equal(pilotHealth({configured:true,controlReady:true,enabled:true,lastSeen:new Date(now-120001)},now),'STALE_HEARTBEAT');
 assert.equal(pilotHealth({configured:true,controlReady:true,enabled:false},now),'PAUSED');
});
test('V7 enterprise route uses existing HQ administrator authentication; scoped users cannot query',async()=>{
 const routes={};const auth=()=>{};const app={get:(path,...h)=>routes[path]=h,post(){}};
 installAttendanceHq(app,{authenticate:auth,pool:{query:async()=>{throw Error('must not query');}},env,now:()=>new Date(now)});
 const handlers=routes['/api/attendance-hq/enterprise'];assert.equal(handlers[0],auth);
 let status,payload;const res={set(){},status(s){status=s;return this;},json(v){payload=v;return this;}};
 await handlers[1]({user:{role:'EMPLOYEE',isActive:true,username:'user'}},res);
 assert.equal(status,403);assert.equal(payload.ok,false);
});
test('V7 extension integrates existing HQ, new pane plus safe text rendering',()=>{
 const html=enterpriseHtml(HQ_HTML);assert.match(html,/data-tab="enterpriseV7"/);assert.match(html,/id="enterpriseV7" hidden/);
 assert.match(html,/id="reconciliation"/);assert.doesNotThrow(()=>new vm.Script(HQ_JS+V7_JS));
 assert.match(V7_JS,/textContent/);assert.doesNotMatch(V7_JS,/innerHTML/);
});

test('V8.3 pilot snapshots are branch scoped, freshness limited and disabled by default',async()=>{
 const read=async(age,enabled=true,reportedBranch='B')=>{
  const db={query:async(sql,params)=>{
   assert.match(sql,/^SELECT /);
   if(sql.includes('to_regclass'))return {rows:[{exists:true}]};
   if(sql.includes('FROM public.branches'))return {rows:[{id:'B',name:'Pilot'},{id:'C',name:'Other'}]};
   if(sql.includes('FROM public.employees'))return {rows:[{branch_id:'B'}]};
   if(sql.includes('enabled,last_seen_at'))return {rows:[{enabled:true,last_seen_at:new Date(now-30000)}]};
   if(sql.includes('committed_today')||sql.includes('valid_registration'))return {rows:[]};
   if(sql.includes('received_at,apk_version,local_pending')){
    assert.equal(enabled,true);assert.deepEqual(params,['HED2073','B']);
    return {rows:reportedBranch==='B'?[{received_at:new Date(now-age),apk_version:'8.3',local_pending:1}]:[]};
   }
   throw Error(sql);
  }};
  return readEnterpriseStatus(db,{...env,ATTENDANCE_PILOT_TELEMETRY_V83_ENABLED:enabled?'1':'0'},stamp,now);
 };
 const fresh=await read(30000);
 assert.equal(fresh.localUnuploaded,1);
 assert.equal(fresh.branches[0].deviceMonitoring.apkVersion,'8.3');
 assert.equal(fresh.branches[0].deviceMonitoring.reportState,'RECENT');
 assert.equal(fresh.branches[1].deviceMonitoring.localPending,null);
 const stale=await read(120001);
 assert.equal(stale.localUnuploaded,null);
 assert.equal(stale.branches[0].deviceMonitoring.apkVersion,null);
 assert.equal(stale.branches[0].deviceMonitoring.reportState,'STALE');
 assert.ok(stale.alerts.some(a=>a.code==='STALE_DEVICE_REPORT'));
 for(const result of [await read(-1),await read(0,false),await read(0,true,'C')]){
  assert.equal(result.localUnuploaded,null);
  assert.equal(result.branches[0].deviceMonitoring.reportState,'UNKNOWN');
 }
});
