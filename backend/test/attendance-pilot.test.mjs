import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {clock, validatePunch, smartPlan, intentPunch, automaticPunch, shiftInsights, breakReturnSnapshot, departureSnapshot, testWindow, requireScope, makeChallenge, readChallenge, installAttendancePilot} from '../src/attendance-pilot.js';
const row={is_submitted:false,status:'PRESENT',branch_id:'B'};
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const env={ATTENDANCE_PILOT_ENABLED:'1',ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY:publicKey.export({format:'der',type:'spki'}).toString('base64')};
const req={user:{role:'EMPLOYEE',employeeId:'HED2073',isActive:true}};
test('server MYT boundaries',()=>{assert.deepEqual(clock(new Date('2026-12-20T21:00:00Z')),{date:'2026-12-21',time:'05:00:00',minute:300});assert.equal(validatePunch('MAIN IN',row,300),'check_in');assert.equal(validatePunch('MAIN IN',row,780),'check_in');assert.equal(validatePunch('MAIN IN',row,1439),'check_in');assert.throws(()=>validatePunch('MAIN OUT',{...row,check_in:'09:00'},839));assert.equal(validatePunch('MAIN OUT',{...row,check_in:'09:00'},840),'check_out');});
test('scope fails closed',()=>{assert.throws(()=>requireScope(req,{}));assert.throws(()=>requireScope({...req,user:{...req.user,employeeId:'HED2074'}},env));assert.throws(()=>requireScope({...req,user:{...req.user,mustChangePassword:true}},env));assert.equal(requireScope(req,env).asymmetricKeyType,'ec');});
test('break order, duplicate, submitted, missing row',()=>{const active={...row,check_in:'08:00:00'};assert.throws(()=>validatePunch('MORNING IN',row,600));assert.throws(()=>validatePunch('MORNING OUT',active,600));assert.equal(validatePunch('MORNING IN',active,600),'morning_in');assert.throws(()=>validatePunch('MORNING IN',{...active,morning_in:'10:00'},600));assert.throws(()=>validatePunch('EVENING IN',{...active,morning_in:'10:00'},600));assert.equal(validatePunch('EVENING OUT',{...active,overtime_in:'10:00'},600),'overtime_out');assert.throws(()=>validatePunch('MORNING IN',{...active,is_submitted:true},600));assert.throws(()=>validatePunch('MORNING IN',null,600));});
test('challenge integrity and expiry',()=>{const c=makeChallenge('secret','MORNING IN',clock(),1000);assert.equal(readChallenge('secret',c,2000).action,'MORNING IN');assert.throws(()=>readChallenge('wrong',c,2000));assert.throws(()=>readChallenge('secret',c,92000));});
test('mock transaction writes exact field once; forged proof rejected',async()=>{let saved={...row,check_in:'08:00:00'},updates=0;const routes={};const app={get:(path,...handlers)=>routes[path]=handlers.at(-1),post:(path,...handlers)=>routes[path]=handlers.at(-1)};const query=async(sql,params)=>{if(sql.startsWith('SELECT'))return {rows:[{row:saved}]};if(sql.startsWith('UPDATE')){assert.match(sql,/SET morning_in=\$1/);assert.equal(params[1],'HED2073');assert.equal(params[3],'B');saved={...saved,morning_in:params[0]};updates++;return {rowCount:1,rows:[{saved_time:params[0]}]};}return {rows:[]};};const pool={query,connect:async()=>({query,release(){}})};installAttendancePilot(app,{authenticate(){},pool,challengeSecret:'secret',env});async function call(path,body){let status=200,payload;await routes['/api/attendance-pilot/'+path]({...req,body},{set(){},status(s){status=s;return this;},json(p){payload=p;return this;}});return {status,payload};}
const c=await call('challenge',{action:'MORNING IN'});assert.equal(c.status,200);const challenge=c.payload.challenge;assert.equal((await call('punch',{challenge,signature:'AA=='})).status,403);const proof=sign('sha256',Buffer.from(challenge),privateKey).toString('base64');const good=await call('punch',{challenge,signature:proof});assert.equal(good.status,200);assert.equal(good.payload.action,'MORNING IN');assert.equal((await call('punch',{challenge,signature:proof})).status,409);assert.equal(updates,1);});

test('late first MAIN IN creates one unsubmitted record only after signed proof; server date/time and branch',async()=>{
 const fixed=new Date('2026-12-21T11:15:30Z');let saved=null,inserts=0,updates=0,commits=0,rollbacks=0,allowBranch=true,conflict=false;
 const routes={};const app={get:(path,...handlers)=>routes[path]=handlers.at(-1),post:(path,...handlers)=>routes[path]=handlers.at(-1)};
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id')){assert.deepEqual(params,['HED2073','2026-12-21']);return {rows:allowBranch&&!saved?[{branch_id:'B'}]:[]};}
  if(sql.startsWith('INSERT')){assert.match(sql,/ON CONFLICT \(employee_id,attendance_date\) DO NOTHING/);assert.deepEqual(params,['HED2073','B','2026-12-21','19:15:30']);assert.match(sql,/'Present',false/);if(conflict)return {rowCount:0,rows:[]};inserts++;saved={...row,check_in:params[3]};return {rowCount:1,rows:[{saved_time:params[3]}]};}
  if(sql.startsWith('UPDATE')){updates++;throw Error('No update expected');}
  if(sql==='COMMIT')commits++;if(sql==='ROLLBACK')rollbacks++;return {rows:[]};
 };
 const pool={query,connect:async()=>({query,release(){}})};
 installAttendancePilot(app,{authenticate(){},pool,challengeSecret:'secret',env,now:()=>fixed});
 async function call(path,body){let status=200,payload;await routes['/api/attendance-pilot/'+path]({...req,body},{set(){},status(s){status=s;return this;},json(p){payload=p;return this;}});return {status,payload};}
 let st=await call('status');assert.equal(st.payload.hasRow,false);assert.equal(st.payload.canCreateRow,true);assert.equal(inserts,0);
 assert.equal((await call('challenge',{action:'MORNING IN'})).status,409);
 assert.equal((await call('challenge',{action:'MAIN OUT'})).status,409);
 allowBranch=false;assert.equal((await call('status')).payload.canCreateRow,false);assert.equal((await call('challenge',{action:'MAIN IN'})).status,409);
 allowBranch=true;let ch=await call('challenge',{action:'MAIN IN'});assert.equal(ch.status,200);assert.equal(inserts,0);
 let challenge=ch.payload.challenge,signature=sign('sha256',Buffer.from(challenge),privateKey).toString('base64');
 assert.equal((await call('punch',{challenge,signature:'AA=='})).status,403);assert.equal(inserts,0);
 conflict=true;assert.equal((await call('punch',{challenge,signature})).status,409);assert.equal(inserts,0);assert.equal(rollbacks,1);
 conflict=false;let done=await call('punch',{challenge,signature});assert.equal(done.status,200);assert.equal(done.payload.created,true);assert.equal(done.payload.time,'19:15:30');assert.equal(commits,1);
 st=await call('status');assert.equal(st.payload.hasRow,true);assert.equal(st.payload.canCreateRow,false);
 assert.equal((await call('punch',{challenge,signature})).status,409);assert.equal(inserts,1);assert.equal(updates,0);
});
test('empty day can be created only during MAIN IN window',()=>{
 assert.equal(validatePunch('MAIN IN',null,300),'check_in');
 assert.equal(validatePunch('MAIN IN',null,779),'check_in');
 for(const m of [0,299,1440])assert.throws(()=>validatePunch('MAIN IN',null,m));
 for(const m of [780,900,1439])assert.equal(validatePunch('MAIN IN',null,m),'check_in');
 for(const a of ['MAIN OUT','MORNING IN','AFTERNOON IN','EVENING IN'])assert.throws(()=>validatePunch(a,null,600));
});

test('admin enrollment grants only a pinned HED2073 device capability; no employee login; signed punches only',async()=>{
 const fixed=new Date('2026-12-21T02:15:30Z');let active=true,saved=null,writes=0;
 const routes={};const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id'))return {rows:active&&((params[1]==='B')||(!saved&&params[1]==='2026-12-21'))?[{branch_id:'B'}]:[]};
  if(sql.startsWith('INSERT')){writes++;saved={...row,attendance_date:params[2],check_in:params[3]};return {rowCount:1,rows:[{saved_time:params[3]}]};}
  if(sql.startsWith('UPDATE')){writes++;return {rowCount:1,rows:[{saved_time:params[0]}]};}
  return {rows:[]};
 };
 installAttendancePilot(app,{authenticate(){},pool:{query,connect:async()=>({query,release(){}})},challengeSecret:'secret',env,now:()=>fixed});
 const admin={user:{role:'admin',isActive:true}},scoped={user:{role:'admin',isActive:true,admin_scope:'attendance'}};
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(n){status=n;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const registration={employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY};
 assert.equal((await call('register-challenge',registration,req)).status,403);
 assert.equal((await call('register-challenge',registration,scoped)).status,403);
 assert.equal((await call('register-challenge',{...registration,employeeId:'HED2074'},admin)).status,403);
 assert.equal((await call('register-challenge',{...registration,branchId:'OTHER'},admin)).status,403);
 assert.equal((await call('register-challenge',{...registration,publicKey:'wrong'},admin)).status,403);
 const c=(await call('register-challenge',registration,admin)).payload.challenge;
 assert.ok(c);assert.equal((await call('register',{challenge:c,signature:'AA=='},admin)).status,403);
 const signature=sign('sha256',Buffer.from(c),privateKey).toString('base64');
 assert.equal((await call('register',{challenge:c,signature},req)).status,403);
 const result=await call('register',{challenge:c,signature},admin);
 assert.equal(result.status,200);assert.equal(result.payload.employeeId,'HED2073');assert.equal(writes,0);
 const device={headers:{authorization:'Bearer '+result.payload.deviceToken}};
 assert.equal((await call('device/status',null)).status,401);
 assert.equal((await call('device/status',null,{headers:{authorization:'Bearer '+c}})).status,403);
 assert.equal((await call('device/status',null,device)).payload.canCreateRow,true);
 const ch=await call('device/challenge',{automatic:true},device);assert.equal(ch.status,200);assert.equal(ch.payload.action,'MAIN IN');assert.equal(readChallenge('secret',ch.payload.challenge, fixed.getTime()).automatic,true);
 const proof=sign('sha256',Buffer.from(ch.payload.challenge),privateKey).toString('base64');
 assert.equal((await call('device/punch',{challenge:ch.payload.challenge,signature:'AA=='},device)).status,403);
 assert.equal((await call('device/punch',{challenge:ch.payload.challenge,signature:proof},device)).status,200);
 assert.equal(writes,1);
 assert.equal((await call('device/punch',{challenge:ch.payload.challenge,signature:proof},device)).status,409);
 assert.equal((await call('device/status',null,device)).payload.row.check_in,'10:15:30');
 active=false;assert.equal((await call('device/status',null,device)).status,403);
});

test('Dec 20 HED2073 live test: eight signed ordered actions in temporary test mode, photo returned only after save, no duplicate',async()=>{
 const fixed=new Date('2026-12-20T09:30:00Z');let saved=null,writes=0;
 const routes={};const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const photo=Buffer.from([255,216,255,217]);
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id'))return {rows:params[1]==='B'||!saved?[{branch_id:'B'}]:[]};
  if(sql.startsWith('SELECT name'))return {rows:[{name:'Pilot Employee'}]};
  if(sql.startsWith('SELECT content_type'))return {rows:[{content_type:'image/jpeg',photo_bytes:photo}]};
  if(sql.startsWith('INSERT')){writes++;saved={...row,attendance_date:params[2],check_in:params[3]};return {rowCount:1,rows:[{saved_time:params[3]}]};}
  if(sql.startsWith('UPDATE')){const f=sql.match(/SET ([a-z_]+)=/)[1];writes++;saved[f]=params[0];return {rowCount:1,rows:[{saved_time:params[0]}]};}
  return {rows:[]};
 };
 installAttendancePilot(app,{authenticate(){},pool:{query,connect:async()=>({query,release(){}})},challengeSecret:'secret',env,now:()=>fixed});
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(n){status=n;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const admin={user:{role:'admin',isActive:true}};
 const c=(await call('register-challenge',{employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY},admin)).payload.challenge;
 const reg=await call('register',{challenge:c,signature:sign('sha256',Buffer.from(c),privateKey).toString('base64')},admin);
 const device={headers:{authorization:'Bearer '+reg.payload.deviceToken}};
 const status=(await call('device/status',null,device)).payload;
 assert.equal(status.testWindow,true);assert.deepEqual(status.allowedActions,['MAIN IN']);assert.equal(status.profile,undefined);
 assert.equal((await call('challenge',{action:'MAIN IN'},req)).status,200);assert.equal(writes,0);
 for(const action of ['MAIN IN','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT','MAIN OUT']){
  const ch=await call('device/challenge',{action},device);assert.equal(ch.status,200,action);
  const challenge=ch.payload.challenge,signature=sign('sha256',Buffer.from(challenge),privateKey).toString('base64');
  const punch=await call('device/punch',{challenge,signature},device);
  assert.equal(punch.status,200,action);assert.equal(punch.payload.profile.name,'Pilot Employee');assert.equal(punch.payload.profile.photo,photo.toString('base64'));
  assert.equal((await call('device/punch',{challenge,signature},device)).status,409);
  if(action==='MAIN IN')assert.equal((await call('device/challenge',{action:'MAIN OUT'},device)).status,409);
 }
 assert.equal(writes,8);assert.deepEqual((await call('device/status',null,device)).payload.allowedActions,[]);
});
test('temporary window is exact MYT date and fixed device identity; protected records remain protected',()=>{
 assert.equal(testWindow({employee:'HED2073'},'2026-12-20'),true);
 for(const date of ['2026-12-19','2026-12-21'])assert.equal(testWindow({employee:'HED2073'},date),false);
 assert.equal(testWindow(null,'2026-12-20'),false);
 assert.equal(testWindow({employee:'OTHER'},'2026-12-20'),false);
 assert.throws(()=>validatePunch('MAIN IN',{...row,is_submitted:true},1000,true));
 assert.throws(()=>validatePunch('MAIN IN',{...row,is_public_holiday:true},1000,true));
 assert.throws(()=>validatePunch('MAIN IN',{...row,check_in:'10:00'},1000,true));
});

test('smart first morning scan is MAIN IN, never a break; no eligible row blocks',()=>{
 const s={time:'08:30:00',minute:510};
 assert.equal(smartPlan(null,s,true).auto,'MAIN IN');
 assert.equal(smartPlan(row,s,false).auto,'MAIN IN');
 assert.deepEqual(smartPlan(null,s,false).choices,[]);
 assert.deepEqual(smartPlan(null,{time:'16:00:00',minute:960},true).choices,['MAIN IN']);
});
test('smart break return is automatic only when sole valid action; break starts stay confirmable',()=>{
 const active={...row,check_in:'08:00:00'};
 let plan=smartPlan(active,{time:'10:30:00',minute:630},false);
 assert.equal(plan.auto,null);assert.equal(plan.recommended,'MORNING IN');assert.ok(plan.choices.includes('AFTERNOON IN'));
 plan=smartPlan({...active,morning_in:'10:30:00'},{time:'10:45:00',minute:645},false);
 assert.equal(plan.auto,'MORNING OUT');
 plan=smartPlan({...active,afternoon_in:'13:00:00'},{time:'14:15:00',minute:855},false);
 assert.equal(plan.auto,null);assert.deepEqual(plan.choices,['AFTERNOON OUT','MAIN OUT']);
});
test('smart shift end prioritizes MAIN OUT; skipped breaks are not generated; cooldown and completed rows',()=>{
 const active={...row,check_in:'08:00:00'};
 const plan=smartPlan(active,{time:'18:00:00',minute:1080},false,false,'18:00:00');
 assert.equal(plan.recommended,'MAIN OUT');assert.equal(plan.auto,null);
 assert.deepEqual(smartPlan({...active,check_out:'18:00:00'},{time:'18:01:00',minute:1081},false).choices,[]);
 assert.deepEqual(smartPlan({...active,morning_in:'10:30:00'},{time:'10:30:29',minute:630},false).choices,[]);
 assert.equal(smartPlan({...active,morning_in:'10:30:00'},{time:'10:30:30',minute:630},false).auto,'MORNING OUT');
 const signed=makeChallenge('secret','MAIN IN',{date:'2026-12-21'},1000,true);
 assert.equal(readChallenge('secret',signed,2000).smart,true);
 assert.deepEqual(smartPlan({...active,is_submitted:true},{time:'18:00:00',minute:1080},false).choices,[]);
});

test('shift guidance uses assigned roster and counts open break against allowance',()=>{
 const roster={shift_start:'08:30:00',shift_end:'17:00:00',break_minutes:60,assignment_type:'SHIFT',source:'DAILY'};
 const sample={check_in:'08:40',morning_in:'10:00',morning_out:'10:15',afternoon_in:'13:00'};
 const result=shiftInsights(sample,{time:'13:50:00'},roster);
 assert.equal(result.shift.state,'ASSIGNED');assert.equal(result.lateSeconds,600);
 assert.equal(result.activeBreak,'AFTERNOON');assert.equal(result.usedSeconds,3900);assert.equal(result.remainingBreakSeconds,-300);
 assert.match(result.warnings.join(' '),/exceeded/);
 assert.equal(shiftInsights({check_in:'08:30',check_out:'16:50'},{time:'18:00'},roster).earlySeconds,600);
 assert.equal(shiftInsights({check_in:'08:30',check_out:'17:20'},{time:'18:00'},roster).potentialOvertimeSeconds,1200);
 assert.equal(shiftInsights(sample,{time:'13:50'},null).remainingBreakSeconds,null);
 assert.equal(shiftInsights(null,{time:'09:00'},roster).warnings[0],'MAIN IN not recorded after shift start.');
 assert.equal(shiftInsights({...sample,check_out:'13:40'},{time:'13:50'},roster).usedSeconds,null);
 assert.equal(shiftInsights(null,{time:'09:00'},{...roster,assignment_type:'OFF'}).shift.state,'NON_WORKING');
 assert.equal(shiftInsights(null,{time:'09:00'},{...roster,shift_end:'05:00'}).shift.state,'OVERNIGHT_REVIEW');
});

test('automatic terminal: normal eight punches, skipped break, cooldown and shift-end policy',()=>{
 const roster={shift_start:'08:00:00',shift_end:'19:00:00',assignment_type:'SHIFT'};
 const stamps=['08:00:00','10:00:00','10:15:00','13:00:00','13:30:00','16:30:00','16:45:00','19:00:00'];
 const actions=['MAIN IN','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT','MAIN OUT'];
 const stamp=time=>({time,minute:Number(time.slice(0,2))*60+Number(time.slice(3,5))});
 let saved={...row};
 for(let i=0;i<actions.length;i++){
  const t=stamp(stamps[i]),a=actions[i];
  assert.equal(automaticPunch(saved,t,false,false,roster).action,a);
  saved[validatePunch(a,saved,t.minute)]=t.time;
 }
 assert.equal(automaticPunch(saved,stamp('19:05:00'),false,false,roster).action,null);
 const active={...row,check_in:'08:00:00'};
 assert.equal(automaticPunch(active,stamp('13:00:00'),false,false,roster).action,'AFTERNOON IN');
 assert.equal(automaticPunch(active,stamp('19:00:00'),false,false,roster).action,'MAIN OUT');
 assert.equal(automaticPunch(active,stamp('13:00:00'),false,false,null).action,null);
 assert.equal(automaticPunch({...active,afternoon_in:'13:00:00'},stamp('13:00:20'),false,false,roster).action,null);
 assert.equal(automaticPunch({...active,afternoon_in:'13:00:00'},stamp('19:00:00'),false,false,roster).action,'AFTERNOON OUT');
 assert.equal(automaticPunch({...active,afternoon_in:'13:00:00',afternoon_out:'13:30:00'},stamp('14:00:00'),false,false,roster).action,null);
 assert.equal(automaticPunch({...active,is_submitted:true},stamp('19:00:00'),false,false,roster).action,null);
 const c=makeChallenge('secret','MAIN IN',{date:'2026-12-22'},1000,true,true);
 assert.equal(readChallenge('secret',c,2000).automatic,true);
});

test('registered pilot fallback: 12 elapsed hours, flexible 90-minute breaks, no rewrite when roster later assigned',async()=>{
 let fixed=new Date('2026-12-22T00:00:00Z'),saved=null,roster=null,writes=0;
 const routes={};const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id'))return {rows:[{branch_id:'B'}]};
  if(sql.includes('FROM public.daily_rosters'))return {rows:roster?[roster]:[]};
  if(sql.includes('FROM public.monthly_rosters'))return {rows:[]};
  if(sql.startsWith('INSERT')){writes++;saved={...row,attendance_date:params[2],check_in:params[3]};return {rowCount:1,rows:[{saved_time:params[3]}]};}
  if(sql.startsWith('UPDATE')){writes++;saved[sql.match(/SET ([a-z_]+)=/)[1]]=params[0];return {rowCount:1,rows:[{saved_time:params[0]}]};}
  return {rows:[]};
 };
 installAttendancePilot(app,{authenticate(){},pool:{query,connect:async()=>({query,release(){}})},challengeSecret:'secret',env,now:()=>fixed});
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(n){status=n;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const admin={user:{role:'admin',isActive:true}};
 const c=(await call('register-challenge',{employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY},admin)).payload.challenge;
 const reg=await call('register',{challenge:c,signature:sign('sha256',Buffer.from(c),privateKey).toString('base64')},admin);
 const device={headers:{authorization:'Bearer '+reg.payload.deviceToken}};
 const stamps=['08:00:00','10:00:00','10:30:00','13:00:00','13:30:00','17:00:00','17:30:00','20:00:00'];
 const actions=['MAIN IN','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT','MAIN OUT'];
 for(let i=0;i<actions.length;i++){
  fixed=new Date('2026-12-22T'+stamps[i]+'+08:00');
  const beforeWrites=writes;
  const prefetched=await call('device/challenge',{automatic:true},device);
  assert.equal(prefetched.status,200);assert.equal(writes,beforeWrites);
  const ch=await call('device/challenge',{automatic:true},device);
  assert.equal(ch.status,200,JSON.stringify(ch));assert.equal(ch.payload.action,actions[i]);
  const challenge=ch.payload.challenge,signature=sign('sha256',Buffer.from(challenge),privateKey).toString('base64');
  const punch=await call('device/punch',{challenge,signature},device);
  assert.equal(punch.status,200,JSON.stringify(punch));assert.equal(punch.payload.time,stamps[i]);
  const stale=prefetched.payload.challenge;
  assert.equal((await call('device/punch',{challenge:stale,signature:sign('sha256',Buffer.from(stale),privateKey).toString('base64')},device)).status,409);
  assert.equal(writes,beforeWrites+1);
 }
 const pending=(await call('device/status',null,device)).payload.insights;
 assert.equal(pending.reconciliation.state,'PENDING_SHIFT');assert.equal(pending.fallback.durationMinutes,720);assert.equal(pending.fallback.breakAllowanceMinutes,90);assert.equal(pending.usedSeconds,5400);
 assert.equal(pending.allowanceSeconds,null);assert.equal(pending.lateSeconds,null);assert.equal(pending.earlySeconds,null);
 const before={...saved};
 roster={branch_id:'B',shift_start:'08:00:00',shift_end:'20:00:00',break_minutes:90,assignment_type:'SHIFT'};
 const after=(await call('device/status',null,device)).payload.insights;
 assert.equal(after.reconciliation.state,'SHIFT_ASSIGNED');assert.equal(after.allowanceSeconds,5400);assert.equal(after.earlySeconds,0);assert.equal(after.lateSeconds,0);
 assert.deepEqual(saved,before);assert.equal(writes,8);
});

test('fallback config exact branch, invalid policy, no inference on missing scope, overnight, or protected row',async()=>{
 const {branchFallback,pilotBranchFallback,absentRoster,classifyFallback}=await import('../src/attendance-fallback.js');
 const raw=JSON.stringify({A:{durationMinutes:720,breakAllowanceMinutes:90},B:{start:'08:00',end:'20:00',breaks:{MORNING:['09:00','11:00'],AFTERNOON:['12:00','15:00'],EVENING:['16:00','18:00']}}});
 assert.equal(branchFallback(raw,'a').durationMinutes,720);assert.equal(branchFallback(raw,'C'),null);
 assert.equal(pilotBranchFallback(undefined,'A').pilotOnly,true);assert.equal(pilotBranchFallback(undefined,''),null);assert.equal(pilotBranchFallback(raw,'C'),null);
 assert.throws(()=>branchFallback('{"A":{"durationMinutes":720,"breakAllowanceMinutes":721}}','A'));
 assert.throws(()=>branchFallback('{"A":{"start":"08:00","end":"20:00","breaks":{"MORNING":["09:00","15:00"],"AFTERNOON":["13:00","14:00"]}}}','A'));
 const active={...row,check_in:'08:00:30'},stamp={time:'20:00:29',minute:1200},rule=branchFallback(raw,'A');
 assert.equal(classifyFallback(rule,stamp,active),'EVENING IN');
 assert.equal(classifyFallback(rule,{...stamp,time:'20:00:30'},active),'MAIN OUT');
 assert.equal(classifyFallback(rule,stamp,{...active,check_in:'12:30:00'}),null);
 assert.equal(classifyFallback(branchFallback(raw,'B'),{time:'11:30:00',minute:690},active),null);
 assert.equal(absentRoster(null),true);assert.equal(absentRoster({source:'DAILY',assignment_type:'OFF'}),false);
 assert.equal(absentRoster({source:'ROSTER_UNAVAILABLE'}),false);
 assert.equal(automaticPunch(active,{time:'13:00:00',minute:780},false,false,{source:'ROSTER_DUPLICATE'},rule).action,null);
 assert.equal(automaticPunch({...active,is_submitted:true},stamp,false,false,null,rule).action,null);
 assert.equal(automaticPunch(active,{time:'18:00:00',minute:1080},false,false,{shift_start:'08:00',shift_end:'18:00',assignment_type:'SHIFT'},rule).action,'MAIN OUT');
});

test('late first MAIN IN auto-selects actual time without bypassing record protections',()=>{
 const s={time:'19:45:22',minute:1185};
 for(const r of [null,row])assert.equal(automaticPunch(r,s,true,false,null).action,'MAIN IN');
 assert.equal(automaticPunch({...row,is_submitted:true},s,false,false,null).action,null);
 assert.match(automaticPunch({...row,is_submitted:true},s,false,false,null).message,/submitted/);
 assert.match(automaticPunch({...row,check_in:'09:00:00',check_out:'19:00:00'},s,false,false,null).message,/MAIN OUT already/);
 assert.equal(automaticPunch({...row,status:'OFF'},s,false,false,null).action,null);
 assert.equal(automaticPunch(row,s,false,false,{assignment_type:'OFF'}).action,null);
 assert.match(automaticPunch({...row,status:'OFF'},s,false,false,null).message,/OFF/);
 assert.equal(automaticPunch(null,{time:'04:59:59',minute:299},true,false,null).action,null);
});

test('V6.2 fast ACK: commit before response, photo isolated by short-lived exact-token receipt, duplicate protection retained',async()=>{
 let fixed=new Date('2026-12-22T00:15:00Z'),saved=null,writes=0,commits=0,photos=0,releases=0,active=true,failCommit=false,paused=false,lockedPolicyChecks=0;
 const routes={};const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const photo=Buffer.from([255,216,255,217]);
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id'))return {rows:active?[{branch_id:'B',name:'Pilot Employee'}]:[]};
  if(sql.includes('FROM public.daily_rosters')||sql.includes('FROM public.monthly_rosters'))return {rows:[]};
  if(sql.startsWith('SELECT e.name, p.photo_bytes')){photos++;assert.ok(commits>0);assert.deepEqual(params,['HED2073','B']);return {rows:[{name:'Pilot Employee',photo_bytes:photo}]};}
  if(sql.startsWith('SELECT name')||sql.startsWith('SELECT content_type'))throw Error('Fast ACK must not read the profile on its critical path.');
  if(sql.startsWith('INSERT')){writes++;return {rowCount:1,rows:[{saved_time:params[3]}]};}
  if(sql==='COMMIT'){if(failCommit)throw Error('commit failed');commits++;saved={...row,check_in:'08:15:00'};}
  return {rows:[]};
 };
 const config={...env};
 installAttendancePilot(app,{authenticate(){},pool:{query,connect:async()=>({query,release(){releases++;}})},challengeSecret:'secret',env:config,now:()=>fixed,devicePolicy:async(db,{lock=false}={})=>{if(lock)lockedPolicyChecks++;if(paused)throw Object.assign(Error('paused'),{status:503});}});
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(n){status=n;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const admin={user:{role:'admin',isActive:true}};
 const register=async()=>{
  const c=(await call('register-challenge',{employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY},admin)).payload.challenge;
  const r=await call('register',{challenge:c,signature:sign('sha256',Buffer.from(c),privateKey).toString('base64')},admin);
  return {headers:{authorization:'Bearer '+r.payload.deviceToken}};
 };
 const device=await register();
 let ch=(await call('device/challenge',{automatic:true},device)).payload.challenge;
 const proof=sign('sha256',Buffer.from(ch),privateKey).toString('base64');
 const body={challenge:ch,signature:proof,fastAck:true};
 assert.equal((await call('device/punch-profile',{profileTicket:ch},device)).status,403);
 assert.equal((await call('device/punch',{...body,signature:'AA=='},device)).status,403);
 assert.equal(writes,0);assert.equal(photos,0);
 paused=true;assert.equal((await call('device/punch',body,device)).status,503);paused=false;
 active=false;assert.equal((await call('device/punch',body,device)).status,403);active=true;
 assert.equal(writes,0);assert.equal(lockedPolicyChecks,2);
 failCommit=true;
 const failed=await call('device/punch',body,device);
 assert.equal(failed.status,503);assert.equal(failed.payload.profileTicket,undefined);assert.equal(commits,0);
 failCommit=false;
 const ack=await call('device/punch',body,device);
 assert.equal(ack.status,200);assert.equal(commits,1);assert.equal(releases,4);assert.equal(lockedPolicyChecks,4);assert.equal(photos,0);
 assert.equal(ack.payload.profile.name,'Pilot Employee');assert.equal(ack.payload.profile.photo,null);
 assert.ok(ack.payload.profileTicket);
 assert.equal((await call('device/punch',body,device)).status,409);
 const receipt={profileTicket:ack.payload.profileTicket};
 assert.equal((await call('device/punch-profile',receipt)).status,401);
 assert.equal((await call('device/punch-profile',{profileTicket:receipt.profileTicket+'x'},device)).status,403);
 fixed=new Date(fixed.getTime()+1000);
 const secondDevice=await register();
 assert.notEqual(secondDevice.headers.authorization,device.headers.authorization);
 assert.equal((await call('device/punch-profile',receipt,secondDevice)).status,403);
 assert.equal(photos,0);
 const profile=await call('device/punch-profile',receipt,device);
 assert.equal(profile.status,200);assert.equal(profile.payload.profile.photo,photo.toString('base64'));
 assert.equal(profile.payload.time,ack.payload.time);assert.equal(profile.payload.action,ack.payload.action);
 active=false;assert.equal((await call('device/punch-profile',receipt,device)).status,403);active=true;
 config.ATTENDANCE_PILOT_ENABLED='0';assert.equal((await call('device/punch-profile',receipt,device)).status,503);config.ATTENDANCE_PILOT_ENABLED='1';
 fixed=new Date(fixed.getTime()+60000);
 assert.equal((await call('device/punch-profile',receipt,device)).status,403);
 assert.equal(photos,1);assert.equal(commits,1);
});

test('V6.3 queued pilot: gated grant, signed capture time, durable receipt, lost response, conflict and admin recovery',async()=>{
 const config={...env};
 const day='2026-12-27';
 let fixed=new Date(day+'T00:15:00Z'),saved=null,receiptMap=new Map(),committedWrites=0,tableReady=true,paused=false,active=true,failCommit=false;
 const routes={};const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const sql=async(sql,params,tx=null)=>{
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{ready:tableReady}]};
  if(sql.startsWith('SELECT count(*)=2'))return {rows:[{ready:tableReady}]};
  if(sql.startsWith('SELECT 1 FROM app_private.attendance_pilot_v63_receipts'))return {rows:[...(tx?tx.receipts:receiptMap).values()].filter(r=>r.employee_id===params[0]&&r.branch_id===params[1]&&Math.abs(Number(r.capture_ms)-params[2])<30000&&(params[3]||r.action==='PENDING REVIEW')).map(()=>({one:1}))};
  if(sql.startsWith('SELECT grant_id,employee_id'))return {rows:[...receiptMap.values()].filter(r=>r.outcome==='PENDING_REVIEW')};
  if(sql.startsWith('UPDATE app_private.attendance_pilot_v63_receipts')){
   const m=tx?tx.receipts:receiptMap,r=m.get(params[0]);
   if(r?.action==='PENDING REVIEW'&&r.outcome==='PENDING_REVIEW'){m.set(params[0],{...r,outcome:'REVIEWED'});return {rowCount:1,rows:[{grant_id:params[0]}]};}
   return {rowCount:0,rows:[]};
  }
  if(sql.startsWith('SELECT e.name, p.photo_bytes')){assert.deepEqual(params,['HED2073','B']);return {rows:active?[{name:'Synthetic Pilot',photo_bytes:Buffer.from([255,216,255,217])}]:[]};}
  if(sql.startsWith('SELECT e.branch_id'))return {rows:active?[{branch_id:'B',name:'Synthetic Pilot'}]:[]};
  const current=tx?tx.row:saved;
  if(sql.startsWith('SELECT to_jsonb'))return {rows:current?[{row:current}]:[]};
  if(sql.includes('FROM public.daily_rosters')||sql.includes('FROM public.monthly_rosters'))return {rows:[]};
  if(sql.startsWith('SELECT grant_id'))return {rows:(tx?tx.receipts:receiptMap).has(params[0])?[(tx?tx.receipts:receiptMap).get(params[0])]:[]};
  if(sql.startsWith('INSERT INTO app_private.attendance_pilot_v63_receipts')){
   assert.ok(tx);const [grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms,saved_time,outcome]=params;
   assert.equal(tx.receipts.has(grant_id),false);tx.receipts.set(grant_id,{grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms:String(capture_ms),saved_time,outcome});return {rowCount:1,rows:[]};
  }
  if(sql.startsWith('INSERT INTO public.attendance')){
   assert.ok(tx);assert.equal(tx.row,null);tx.row={...row,attendance_date:params[2],check_in:params[3]};tx.writes++;return {rowCount:1,rows:[{saved_time:params[3]}]};
  }
  if(sql.startsWith('UPDATE public.attendance')){
   assert.ok(tx);const field=sql.match(/SET ([a-z_]+)=/)[1];assert.equal(tx.row[field]==null,true);
   tx.row={...tx.row,[field]:params[0]};tx.writes++;return {rowCount:1,rows:[{saved_time:params[0]}]};
  }
  return {rows:[]};
 };
 const pool={query:(s,p)=>sql(s,p),connect:async()=>{
  const tx={row:saved&&{...saved},receipts:new Map(receiptMap),writes:0};
  return {query:async(s,p)=>{
    if(s==='COMMIT'){if(failCommit)throw Error('commit rejected');saved=tx.row;receiptMap=tx.receipts;committedWrites+=tx.writes;return {rows:[]};}
    return sql(s,p,tx);
   },release(){}};
 }};
 installAttendancePilot(app,{authenticate(){},pool,challengeSecret:'secret',env:config,now:()=>fixed,devicePolicy:async()=>{if(paused)throw Object.assign(Error('paused'),{status:503});}});
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(s){status=s;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const admin={user:{role:'admin',isActive:true}};
 const enroll=async()=>{
  const c=(await call('register-challenge',{employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY},admin)).payload.challenge;
  const r=await call('register',{challenge:c,signature:sign('sha256',Buffer.from(c),privateKey).toString('base64')},admin);
  assert.equal(r.status,200);return {headers:{authorization:'Bearer '+r.payload.deviceToken}};
 };
 const device=await enroll();
 const request=()=>call('device/challenge',{automatic:true,queuedCapture:true},device);
 const signCapture=(grant,captureMs)=>({grant,captureMs,signature:sign('sha256',Buffer.from('hasani-pilot-queued-v63:'+grant+':'+captureMs),privateKey).toString('base64')});
 assert.equal((await request()).payload.queueGrant,undefined);
 config.ATTENDANCE_PILOT_QUEUE_V63_ENABLED='1';tableReady=false;
 assert.equal((await request()).payload.queueGrant,undefined);tableReady=true;
 assert.equal((await call('device/challenge',{automatic:true,queuedCapture:true})).status,401);
 const grant=(await request()).payload;
 assert.ok(grant.queueGrant);assert.equal(grant.action,'MAIN IN');assert.equal(grant.captureWindowMs,90000);
 // V6.5 preload is scoped to a fresh queue grant and the registered pilot.
 const preload=()=>call('device/profile-preload',{grant:grant.queueGrant},device);
 assert.equal((await call('device/profile-preload',{grant:grant.queueGrant})).status,401);
 assert.equal((await call('device/profile-preload',{grant:'bad'},device)).status,401);
 config.ATTENDANCE_PILOT_QUEUE_V63_ENABLED='0';assert.equal((await preload()).status,503);config.ATTENDANCE_PILOT_QUEUE_V63_ENABLED='1';
 paused=true;assert.equal((await preload()).status,503);paused=false;
 active=false;assert.equal((await preload()).status,403);active=true;
 const pre=await preload();assert.equal(pre.status,200);assert.equal(pre.payload.employeeId,'HED2073');assert.equal(pre.payload.date,day);
 assert.equal(pre.payload.profile.name,'Synthetic Pilot');assert.equal(pre.payload.profile.photo,Buffer.from([255,216,255,217]).toString('base64'));
 assert.equal(committedWrites,0);assert.equal(receiptMap.size,0);
 fixed=new Date(grant.serverTimeMs+1000);const another=await enroll();
 assert.equal((await call('device/profile-preload',{grant:grant.queueGrant},another)).status,403);
 fixed=new Date(grant.serverTimeMs+90001);assert.equal((await preload()).status,403);
 const capture=grant.serverTimeMs+5000,proof=signCapture(grant.queueGrant,capture);
 fixed=new Date(capture+15000);
 assert.equal((await call('device/queued-punch',{...proof,signature:'AA=='},device)).status,403);
 assert.equal((await call('device/queued-punch',{...proof,captureMs:capture+1},device)).status,403);
 assert.equal((await call('device/queued-punch',proof)).status,401);
 const other=await enroll();assert.notEqual(other.headers.authorization,device.headers.authorization);
 assert.equal((await call('device/queued-punch',proof,other)).status,403);
 const afterWindow=signCapture(grant.queueGrant,grant.serverTimeMs+90001);
 assert.equal((await call('device/queued-punch',afterWindow,device)).status,403);
 config.ATTENDANCE_PILOT_QUEUE_V63_ENABLED='0';assert.equal((await call('device/queued-punch',proof,device)).status,503);config.ATTENDANCE_PILOT_QUEUE_V63_ENABLED='1';
 paused=true;assert.equal((await call('device/queued-punch',proof,device)).status,503);paused=false;
 active=false;assert.equal((await call('device/queued-punch',proof,device)).status,403);active=true;
 tableReady=false;assert.equal((await call('device/queued-punch',proof,device)).status,503);tableReady=true;
 assert.equal(committedWrites,0);assert.equal(receiptMap.size,0);
 failCommit=true;assert.equal((await call('device/queued-punch',proof,device)).status,503);failCommit=false;
 assert.equal(committedWrites,0);assert.equal(receiptMap.size,0);assert.equal(saved,null);
 const first=await call('device/queued-punch',proof,device);
 assert.equal(first.status,200,JSON.stringify(first));assert.equal(first.payload.outcome,'COMMITTED');
 assert.equal(first.payload.grantId,grant.grantId);assert.equal(first.payload.captureMs,capture);
 assert.equal(first.payload.time,'08:15:05');assert.equal(saved.check_in,'08:15:05');assert.equal(committedWrites,1);assert.equal(receiptMap.size,1);
 const retry=await call('device/queued-punch',proof,device);assert.equal(retry.payload.outcome,'COMMITTED');assert.equal(committedWrites,1);
 // Exact receipt remains recoverable after the automatic-upload deadline.
 fixed=new Date(capture+800000);
 assert.equal((await call('device/queued-punch',proof,device)).payload.outcome,'COMMITTED');
 assert.equal((await call('device/queued-punch',signCapture(grant.queueGrant,capture+1000),device)).status,409);
 assert.equal(committedWrites,1);
 // A later captured break that has expired may not auto-post. It remains
 // reviewable by unrestricted admin and cannot post after review.
 fixed=new Date(day+'T02:30:00Z');
 const g2=(await request()).payload;assert.equal(g2.action,'MORNING IN');const p2=signCapture(g2.queueGrant,g2.serverTimeMs+1000);
 fixed=new Date(g2.serverTimeMs+601001);
 assert.equal((await call('device/queued-punch',p2,device)).status,409);assert.equal(committedWrites,1);
 assert.equal((await call('queue-review',{...p2,acknowledge:'REVIEWED_IN_PAYROLL'},req)).status,403);
 assert.equal((await call('queue-review',{...p2,acknowledge:'REVIEWED_IN_PAYROLL'},{user:{...admin.user,admin_scope:'attendance'}})).status,403);
 assert.equal((await call('queue-review',p2,admin)).status,400);
 paused=true;
 const review=await call('queue-review',{...p2,acknowledge:'REVIEWED_IN_PAYROLL'},admin);
 assert.equal(review.status,200);assert.equal(review.payload.outcome,'REVIEWED');assert.equal(committedWrites,1);
 paused=false;
 assert.equal((await call('device/queued-punch',p2,device)).payload.outcome,'REVIEWED');assert.equal(committedWrites,1);
 // A new grant during a valid period cannot reorder an already recorded later punch.
 fixed=new Date(day+'T03:00:00Z');
 const g3=(await request()).payload;assert.equal(g3.action,'MORNING IN');
 const p3=signCapture(g3.queueGrant,g3.serverTimeMs+1000);fixed=new Date(g3.serverTimeMs+12000);
 saved.morning_in='11:00:10';
 assert.equal((await call('device/queued-punch',p3,device)).status,409);assert.equal(committedWrites,1);
 // Submitted attendance remains locked even if the grant was valid before submission.
 delete saved.morning_in; saved.is_submitted=true;
 assert.equal((await call('device/queued-punch',p3,device)).status,409);assert.equal(committedWrites,1);
 // V6.5.1 review-only event, exact branch window, no payroll mutation.
 saved.is_submitted=false;
 fixed=new Date(day+'T05:00:00Z');
 config.ATTENDANCE_PILOT_BRANCH_FALLBACKS=JSON.stringify({B:{start:'08:00',end:'20:00',breaks:{MORNING:['10:00','11:00'],AFTERNOON:['14:00','15:00']}}});
 const flexible=()=>call('device/challenge',{automatic:true,queuedCapture:true,flexibleReview:true},device);
 assert.equal((await flexible()).status,409);
 config.ATTENDANCE_PILOT_FLEX_V651_ENABLED='1';
 assert.equal((await request()).status,409); // old terminal not opted in
 assert.equal((await call('device/challenge',{automatic:true,flexibleReview:true},device)).status,409);
 const rv=(await flexible()).payload;
 assert.equal(rv.action,'PENDING REVIEW');assert.equal(rv.challenge,null);assert.ok(rv.queueGrant);
 const rp=signCapture(rv.queueGrant,rv.serverTimeMs+1000);
 fixed=new Date(rv.serverTimeMs+2000);
 assert.equal((await call('device/profile-preload',{grant:rv.queueGrant},device)).status,200);
 assert.equal((await call('device/queued-punch',{...rp,signature:'AA=='},device)).status,403);
 failCommit=true;assert.equal((await call('device/queued-punch',rp,device)).status,503);failCommit=false;
 assert.equal(receiptMap.has(rv.grantId),false);
 const r1=await call('device/queued-punch',rp,device);
 assert.equal(r1.status,200,JSON.stringify(r1));assert.equal(r1.payload.outcome,'PENDING_REVIEW');assert.equal(r1.payload.profile.name,'Synthetic Pilot');
 assert.equal(committedWrites,1);assert.equal(saved.afternoon_in,undefined);
 assert.equal((await call('device/queued-punch',rp,device)).payload.outcome,'PENDING_REVIEW');
 assert.equal((await flexible()).status,409); // recent review blocks another punch
 assert.equal((await call('flex-review/pending',null,req)).status,403);
 const inbox=await call('flex-review/pending',null,admin);
 assert.equal(inbox.status,200);assert.equal(inbox.payload.pending.length,1);assert.equal(inbox.payload.pending[0].grant_id,rv.grantId);
 assert.equal((await call('flex-review',{grantId:rv.grantId,acknowledge:'REVIEWED_IN_PAYROLL'},req)).status,403);
 assert.equal((await call('flex-review',{grantId:rv.grantId},admin)).status,400);
 assert.equal((await call('flex-review',{grantId:rv.grantId,acknowledge:'REVIEWED_IN_PAYROLL'},admin)).status,200);
 assert.equal((await call('device/queued-punch',rp,device)).payload.outcome,'REVIEWED');
 assert.equal(committedWrites,1);
 fixed=new Date(rv.serverTimeMs+60000);
 const rv2=(await flexible()).payload;assert.equal(rv2.action,'PENDING REVIEW');
 const rp2=signCapture(rv2.queueGrant,rv2.serverTimeMs+1000);
 fixed=new Date(rv2.serverTimeMs+86400000);
 assert.equal((await call('device/queued-punch',rp2,device)).payload.outcome,'PENDING_REVIEW'); // offline retry
 assert.equal(committedWrites,1);
 fixed=new Date(rv2.serverTimeMs+120000);
 const explicit=()=>call('device/challenge',{automatic:true,queuedCapture:true,flexibleReview:true,intent:'BREAK'},device);
 assert.equal((await explicit()).status,503);
 config.ATTENDANCE_PILOT_INTENT_V66_ENABLED='1';
 assert.equal((await call('device/challenge',{automatic:true,intent:'BREAK'},device)).status,400);
 const next=(await explicit()).payload;
 assert.equal(next.intent,'BREAK');assert.equal(next.action,'MORNING IN');assert.equal(next.challenge,null);
 assert.ok(next.queueGrant);
 const np=signCapture(next.queueGrant,next.serverTimeMs+1000);
 fixed=new Date(next.serverTimeMs+2000);
 config.ATTENDANCE_PILOT_INTENT_V66_ENABLED='0';
 assert.equal((await call('device/queued-punch',np,device)).status,503);
 config.ATTENDANCE_PILOT_INTENT_V66_ENABLED='1';
 const ack=await call('device/queued-punch',np,device);
 assert.equal(ack.status,200,JSON.stringify(ack));assert.equal(ack.payload.outcome,'COMMITTED');
 assert.equal(committedWrites,2);assert.equal(saved.morning_in,ack.payload.time);
 assert.equal((await call('device/queued-punch',np,device)).payload.outcome,'COMMITTED');
 assert.equal(committedWrites,2);

 // Immediate estimate is generated on a registered, read-only break-return grant.
 config.ATTENDANCE_PILOT_BRANCH_FALLBACKS=JSON.stringify({B:{durationMinutes:720,breakAllowanceMinutes:90}});
 fixed=new Date(next.serverTimeMs+20*60000);
 const beforeReturn=await explicit();
 assert.equal(beforeReturn.status,200);assert.equal(beforeReturn.payload.action,'MORNING OUT');
 assert.deepEqual(beforeReturn.payload.breakReturnSnapshot,{allowanceSeconds:5400,previousUsedSeconds:0,breakStartSeconds:Number(saved.morning_in.slice(0,2))*3600+Number(saved.morning_in.slice(3,5))*60+Number(saved.morning_in.slice(6,8)),source:'PROVISIONAL'});
 assert.equal(committedWrites,2);
 const returnProof=signCapture(beforeReturn.payload.queueGrant,beforeReturn.payload.serverTimeMs+1000);
 fixed=new Date(beforeReturn.payload.serverTimeMs+2000);
 assert.equal((await call('device/queued-punch',returnProof,device)).payload.outcome,'COMMITTED');
 assert.equal(committedWrites,3);
 // MAIN OUT guidance is read-only and bound to the already authorized action.
 fixed=new Date(day+'T12:30:00Z');
 const leave=await call('device/challenge',{automatic:true,queuedCapture:true,flexibleReview:true,intent:'MAIN'},device);
 assert.equal(leave.status,200);assert.equal(leave.payload.action,'MAIN OUT');
 const seconds=t=>Number(t.slice(0,2))*3600+Number(t.slice(3,5))*60+Number(t.slice(6,8));
 assert.deepEqual(leave.payload.departureSnapshot,{mainInSeconds:seconds(saved.check_in),completedBreakSeconds:seconds(saved.morning_out)-seconds(saved.morning_in)});
 assert.equal(committedWrites,3);
 const leaveProof=signCapture(leave.payload.queueGrant,leave.payload.serverTimeMs+1000);
 fixed=new Date(leave.payload.serverTimeMs+2000);
 assert.equal((await call('device/queued-punch',leaveProof,device)).payload.outcome,'COMMITTED');
 assert.equal(committedWrites,4);

});



test('V6.6 roster gross/net targets use actual assignment, not nationality',()=>{
 const stamp={time:'21:00:00',minute:1260};
 for(const [end,allowance,gross,net] of [['17:30',60,510,450],['18:00',90,540,450],['21:00',90,720,630]]){
  const roster={source:'DAILY',assignment_type:'SHIFT',shift_start:'09:00',shift_end:end,break_minutes:allowance};
  const r={...row,check_in:'09:00',check_out:end,morning_in:'10:15',morning_out:'10:35',afternoon_in:'12:05',afternoon_out:'12:45',...(allowance===90?{overtime_in:'15:10',overtime_out:'15:40'}:{})};
  const i=shiftInsights(r,stamp,roster);
  assert.equal(i.plannedGrossSeconds,gross*60);assert.equal(i.plannedNetSeconds,net*60);
  assert.equal(i.actualGrossSeconds,gross*60);assert.equal(i.actualNetSeconds,net*60);
  assert.equal(i.remainingBreakSeconds,0);
 }
});
test('V6.6 explicit main and arbitrary break timing, ordered slots, no guessed fourth pair',()=>{
 const roster={source:'DAILY',assignment_type:'SHIFT',shift_start:'09:00',shift_end:'18:00',break_minutes:90};
 let r={...row}; const pick=(time,intent)=>intentPunch(r,{time,minute:Number(time.slice(0,2))*60+Number(time.slice(3,5))},true,false,roster,intent);
 assert.equal(pick('09:00:00','BREAK').action,null);
 assert.equal(pick('09:00:00','MAIN').action,'MAIN IN');r.check_in='09:00:00';
 assert.equal(pick('09:00:20','BREAK').action,null);
 assert.equal(pick('09:33:00','BREAK').action,'MORNING IN');r.morning_in='09:33:00';
 assert.equal(pick('10:03:00','BREAK').action,'MORNING OUT');r.morning_out='10:03:00';
 assert.equal(pick('10:45:00','BREAK').action,'AFTERNOON IN');r.afternoon_in='10:45:00';
 assert.equal(pick('11:15:00','BREAK').action,'AFTERNOON OUT');r.afternoon_out='11:15:00';
 assert.equal(pick('12:00:00','BREAK').action,'EVENING IN');r.overtime_in='12:00:00';
 assert.equal(pick('14:00:00','MAIN').action,null);
 assert.equal(pick('12:30:00','BREAK').action,'EVENING OUT');r.overtime_out='12:30:00';
 assert.equal(pick('13:00:00','BREAK').review,true);
 assert.equal(pick('18:00:00','BREAK').review,true);
 assert.equal(pick('18:00:00','MAIN').action,'MAIN OUT');
 assert.equal(pick('13:00:00','MAIN').action,null); // existing departure window
 r.is_submitted=true;assert.equal(pick('18:00:00','BREAK').review,undefined);
 r={...row,check_in:'09:00',afternoon_in:'11:00',afternoon_out:'11:30'};
 assert.equal(pick('14:00:00','BREAK').action,null);
 r={...row,check_in:'09:00',morning_in:'10:00'};
 assert.equal(shiftInsights({...r,check_out:'18:00'},{time:'21:00:00'},roster).actualNetSeconds,null);
});

test('break-return snapshots use the actual completed intervals and roster allowance',()=>{
 const r={...row,check_in:'09:00:00',morning_in:'10:00:00',morning_out:'10:15:00',afternoon_in:'13:00:00'};
 const stamp={time:'13:20:00'};
 for(const [end,allowance] of [['17:30',60],['18:00',90],['21:00',90]]){
  const roster={shift_start:'09:00',shift_end:end,break_minutes:allowance,source:'DAILY',assignment_type:'SHIFT'};
  assert.deepEqual(breakReturnSnapshot(r,stamp,roster,'AFTERNOON OUT'),{allowanceSeconds:allowance*60,previousUsedSeconds:900,breakStartSeconds:46800,source:'ASSIGNED'});
 }
 assert.deepEqual(breakReturnSnapshot(r,stamp,null,'AFTERNOON OUT',{breakAllowanceMinutes:90}),{allowanceSeconds:5400,previousUsedSeconds:900,breakStartSeconds:46800,source:'PROVISIONAL'});
 assert.equal(breakReturnSnapshot(r,stamp,{source:'ROSTER_UNAVAILABLE'},'AFTERNOON OUT',{breakAllowanceMinutes:90}),null);
 assert.equal(breakReturnSnapshot(r,stamp,null,'AFTERNOON OUT'),null);
 assert.equal(breakReturnSnapshot(r,stamp,null,'MAIN OUT',{breakAllowanceMinutes:90}),null);
 assert.equal(breakReturnSnapshot({...r,morning_out:'13:10:00'},stamp,null,'AFTERNOON OUT',{breakAllowanceMinutes:90}),null);
 assert.equal(breakReturnSnapshot({...r,afternoon_out:'13:10:00'},stamp,null,'AFTERNOON OUT',{breakAllowanceMinutes:90}),null);
 assert.equal(breakReturnSnapshot({...r,check_out:'13:20:00'},stamp,null,'AFTERNOON OUT',{breakAllowanceMinutes:90}),null);
 assert.equal(breakReturnSnapshot({...r,status:'OFF'},stamp,null,'AFTERNOON OUT',{breakAllowanceMinutes:90}),null);
});

test('departure estimate excludes actual completed breaks, refuses missing or invalid attendance',()=>{
 const stamp={time:'21:00:00'};
 const complete={...row,check_in:'09:00',morning_in:'10:00',morning_out:'10:25',afternoon_in:'13:00',afternoon_out:'13:35',overtime_in:'17:00',overtime_out:'17:30'};
 assert.deepEqual(departureSnapshot(complete,stamp),{mainInSeconds:32400,completedBreakSeconds:5400});
 assert.equal(departureSnapshot({...complete,overtime_out:null},stamp),null);
 assert.equal(departureSnapshot({...complete,afternoon_out:'12:00'},stamp),null);
 assert.equal(departureSnapshot({...complete,check_out:'21:00'},stamp),null);
 assert.equal(departureSnapshot({...complete,status:'OFF'},stamp),null);
 assert.equal(departureSnapshot({...complete,check_in:'22:00'},stamp),null);
 assert.equal(departureSnapshot(null,stamp),null);
});

test('V8.3 telemetry upload requires registered pilot, enabled flag and bounded payload',async()=>{
 const routes={},settings={...env};let active=true,ready=true,writes=0;
 const app={get:(p,...h)=>routes[p]=h.at(-1),post:(p,...h)=>routes[p]=h.at(-1)};
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT e.branch_id'))return {rows:active&&params[1]==='B'?[{branch_id:'B'}]:[]};
  if(sql.includes('to_regclass'))return {rows:[{ready}]};
  assert.match(sql,/^INSERT INTO app_private.attendance_v83_pilot_telemetry /);
  assert.deepEqual(params,['HED2073','B','8.3',1]);writes++;return {rows:[],rowCount:1};
 };
 installAttendancePilot(app,{authenticate(){},pool:{query},challengeSecret:'telemetry-test',env:settings,now:()=>new Date('2026-12-27T08:00:00Z')});
 const call=async(path,body,identity={})=>{let status=200,payload;await routes['/api/attendance-pilot/'+path]({...identity,body},{set(){},status(n){status=n;return this;},json(p){payload=p;return this;}});return {status,payload};};
 const admin={user:{role:'admin',isActive:true}};
 const c=(await call('register-challenge',{employeeId:'HED2073',branchId:'B',publicKey:env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY},admin)).payload.challenge;
 const signature=sign('sha256',Buffer.from(c),privateKey).toString('base64');
 const token=(await call('register',{challenge:c,signature},admin)).payload.deviceToken;
 assert.ok(token);
 const device={headers:{authorization:'Bearer '+token}},body={apkVersion:'8.3',localPending:1};
 assert.equal((await call('device/telemetry',body)).status,401);
 assert.equal((await call('device/telemetry',body,device)).status,403);
 settings.ATTENDANCE_PILOT_TELEMETRY_V83_ENABLED='1';
 for(const invalid of [{...body,localPending:2},{...body,localPending:-1},{...body,localPending:'1'},{...body,apkVersion:'<script>'}])assert.equal((await call('device/telemetry',invalid,device)).status,400);
 ready=false;assert.equal((await call('device/telemetry',body,device)).status,503);ready=true;
 active=false;assert.equal((await call('device/telemetry',body,device)).status,403);active=true;
 assert.equal(writes,0);
 assert.equal((await call('device/telemetry',{...body,branchId:'OTHER'},device)).payload.accepted,true);
 assert.equal(writes,1);
});
