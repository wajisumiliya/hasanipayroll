import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {clock} from '../src/attendance-pilot.js';
import {installAttendancePayrollV53,methodEnabled,selectAction} from '../src/attendance-payroll-v53.js';
import {createPin,verifyPin,validCard,cardDigest,unrestrictedAdmin} from '../src/attendance-credentials-v5.js';
const key=randomBytes(32),base=Date.parse('2026-12-24T01:00:00Z');
const env={ATTENDANCE_PAYROLL_V53_ENABLED:'1',ATTENDANCE_ENROLLMENT_V54_ENABLED:'1',ATTENDANCE_CREDENTIALS_V5_ENABLED:'1',ATTENDANCE_CREDENTIALS_V5_SECRET:key.toString('hex'),ATTENDANCE_PAYROLL_V53_METHODS:'PIN,NFC_PIN,QR_PIN'};
test('activation and biometrics fail closed',()=>{
 assert.equal(methodEnabled({},'PIN'),false);assert.equal(methodEnabled(env,'FACE'),false);assert.equal(methodEnabled(env,'FINGERPRINT'),false);assert.equal(methodEnabled(env,'QR_PIN'),true);
});
test('reuse payroll clock, repeat guard and submitted row protection',()=>{
 const stamp=clock(new Date(base));assert.equal(selectAction(null,stamp,null,'AUTO',null),'MAIN IN');
 const row={check_in:'08:59:45',is_submitted:false,status:'Present'};
 assert.throws(()=>selectAction(row,stamp,null,'BREAK',null),/Recent punch/);
 assert.equal(selectAction({...row,check_in:'08:00:00'},stamp,null,'BREAK',null),'MORNING IN');
 assert.throws(()=>selectAction({...row,check_in:'08:00:00',is_submitted:true},stamp,null,'BREAK',null),/submitted/);
 assert.throws(()=>selectAction(null,stamp,{assignment_type:'OFF'},'MAIN',null),/Roster/);
 assert.throws(()=>selectAction({...row,check_in:'08:00:00'},stamp,null,'AUTO',null),/Shift not assigned/);
});
async function fixture(overrides={}){
 let time=base,devices=[],receipts=[],qr=null,attendance=null,attendanceWrites=0,queries=[],credential={employee_id:'E1',branch_id:'B1',name:'Test One',failures:0,locked_until:null,card_digest:cardDigest(key,'01020304'),...await createPin('792461',key)};
 const client={async query(sql,args=[]){
  queries.push(sql);
  if(['BEGIN','COMMIT','ROLLBACK'].includes(sql))return {};
  if(sql.startsWith('SELECT id FROM public.branches'))return {rows:args[0]==='B1'||args[0]==='B2'?[{id:args[0]}]:[]};
  if(sql.startsWith('INSERT INTO app_private.attendance_v53_devices')){devices.push({id:args[0],branch_id:args[1],label:args[2],token_digest:args[3],expires_at:args[4],revoked:false,attempts:0});return {};}
  if(sql.startsWith('SELECT id,label'))return {rows:devices.filter(d=>d.branch_id===args[0])};
  if(sql.startsWith('UPDATE app_private.attendance_v53_devices SET revoked')){const d=devices.find(d=>d.id===args[0]&&d.branch_id===args[1]);if(d)d.revoked=true;return {rowCount:d?1:0};}
  if(sql.startsWith('SELECT * FROM app_private.attendance_v53_devices'))return {rows:devices.filter(d=>d.token_digest===args[0])};
  if(sql.startsWith('UPDATE app_private.attendance_v53_devices SET token_digest')){const d=devices.find(d=>d.id===args[0]);d.token_digest=args[1];d.expires_at=args[2];return {rowCount:1};}
  if(sql.startsWith('UPDATE app_private.attendance_v53_devices SET window_start')){const d=devices.find(d=>d.id===args[0]);d.window_start=args[1];d.attempts=args[2];return {};}
  if(sql.startsWith('SELECT e.employee_id FROM public.employees'))return {rows:args[0]==='E1'&&args[1]==='B1'?[{employee_id:'E1'}]:[]};
  if(sql.startsWith('INSERT INTO app_private.attendance_v53_qr')){qr=args[2];return {};}
  if(sql.startsWith('DELETE FROM app_private.attendance_v53_qr')){qr=null;return {};}
  if(sql.startsWith('SELECT v.*')){const matches=sql.includes('v.employee_id=$2')?args[1]==='E1':sql.includes('v.card_digest=$2')?args[1]===credential.card_digest:args[1]===qr;return {rows:args[0]==='B1'&&matches?[credential]:[]};}
  if(sql.startsWith('UPDATE app_private.attendance_credentials_v5')){credential.failures=args[2];credential.locked_until=args[3];return {};}
  if(sql.startsWith('SELECT * FROM app_private.attendance_v53_receipts'))return {rows:receipts.filter(x=>x.device_id===args[0]&&x.request_id===args[1])};
  if(sql.startsWith('SELECT to_jsonb(a)'))return {rows:attendance?[{row:attendance}]:[]};
  if(sql.includes('public.daily_rosters')||sql.includes('public.monthly_rosters'))return {rows:[]};
  if(sql.startsWith('INSERT INTO public.attendance')){attendanceWrites++;attendance={employee_id:'E1',branch_id:'B1',check_in:args[3],status:'Present',is_submitted:false};return {rowCount:1,rows:[{saved_time:args[3]}]};}
  if(sql.startsWith('UPDATE public.attendance SET ')){attendanceWrites++;attendance[sql.split(' SET ')[1].split('=')[0]]=args[0];return {rowCount:1,rows:[{saved_time:args[0]}]};}
  if(sql.startsWith('INSERT INTO app_private.attendance_v53_receipts')){receipts.push(Object.fromEntries(['device_id','request_id','employee_id','attendance_date','action','saved_time','method','mode'].map((k,i)=>[k,args[i]])));return {};}
  throw Error(sql);
 },release(){}};
 const routes={};const app={post(path,...f){routes[path.split('/').pop()]=f.at(-1)}};
 installAttendancePayrollV53(app,{authenticate(){},pool:{connect:async()=>client},env:{...env,...overrides},now:()=>time,admin:unrestrictedAdmin,verifyPin,validCard,cardDigest});
 async function call(path,body,token,admin=true){const res={set(){},status(code){this.code=code;return this},json(body){this.body=body;return this}};await routes[path]({body,headers:{authorization:token?'Bearer '+token:''},user:{role:admin?'ADMIN':'EMPLOYEE',isActive:true}},res);return res;}
 return {call,advance:ms=>time+=ms,writes:()=>attendanceWrites,queries,credential,devices};
}
test('authorized branch PIN, replay, NFC and QR write same payroll table; no other branch or revoked terminal',async()=>{
 const f=await fixture();
 assert.equal((await f.call('device-create',{branchId:'B1',label:'Tablet'},null,false)).code,403);
 const d=(await f.call('device-create',{branchId:'B1',label:'Tablet'})).body;
 assert.equal(d.ok,true);assert.notEqual(d.deviceToken,f.devices[0].token_digest);
 const other=(await f.call('device-create',{branchId:'B2',label:'Other'})).body.deviceToken;
 const req={method:'PIN',employeeId:'E1',pin:'792461',mode:'MAIN',requestId:randomUUID()};
 assert.equal((await f.call('punch',req,other)).code,403);
 assert.equal((await f.call('punch',req,d.deviceToken)).body.action,'MAIN IN');assert.equal(f.writes(),1);
 assert.equal((await f.call('punch',req,d.deviceToken)).body.replayed,true);assert.equal(f.writes(),1);
 assert.equal((await f.call('punch',{...req,requestId:randomUUID()},d.deviceToken)).code,409);assert.equal(f.writes(),1);
 f.advance(31000);
 assert.equal((await f.call('punch',{...req,method:'NFC_PIN',mode:'BREAK',card:'01020304',requestId:randomUUID()},d.deviceToken)).body.action,'MORNING IN');
 const code=(await f.call('qr-issue',{employeeId:'E1',branchId:'B1'})).body.qrPayload;
 f.advance(31000);
 assert.equal((await f.call('punch',{...req,method:'QR_PIN',mode:'BREAK',qr:code,requestId:randomUUID()},d.deviceToken)).body.action,'MORNING OUT');
 assert.equal(f.writes(),3);
 await f.call('qr-revoke',{employeeId:'E1',branchId:'B1'});assert.equal((await f.call('punch',{...req,method:'QR_PIN',qr:code,requestId:randomUUID()},d.deviceToken)).code,403);
 await f.call('device-revoke',{branchId:'B1',deviceId:d.deviceId});assert.equal((await f.call('punch',req,d.deviceToken)).code,401);
});
test('wrong PIN commits lockout, unsupported face fails closed, no attendance writes',async()=>{
 const f=await fixture(),d=(await f.call('device-create',{branchId:'B1',label:'Tablet'})).body.deviceToken;
 const req={method:'PIN',employeeId:'E1',pin:'792462',mode:'MAIN',requestId:randomUUID()};
 for(let i=0;i<5;i++)assert.equal((await f.call('punch',req,d)).code,403);
 assert.equal((await f.call('punch',{...req,pin:'792461'},d)).code,429);
 assert.equal((await f.call('punch',{...req,method:'FACE'},d)).code,400);assert.equal(f.writes(),0);
 f.advance(301000);assert.equal((await f.call('punch',{...req,pin:'792461'},d)).code,200);
});

test('V5.4 enrollment-only switch permits device/QR enrollment and rejects all live punches',async()=>{
 const f=await fixture({ATTENDANCE_PAYROLL_V53_ENABLED:'0',ATTENDANCE_PAYROLL_V53_METHODS:''});
 const d=await f.call('device-create',{branchId:'B1',label:'Acceptance terminal'});
 assert.equal(d.code,200);
 assert.equal((await f.call('qr-issue',{employeeId:'E1',branchId:'B1'})).code,200);
 assert.equal((await f.call('device-status',{},d.body.deviceToken)).code,503);
 assert.equal((await f.call('punch',{method:'PIN',employeeId:'E1',pin:'792461',mode:'MAIN',requestId:randomUUID()},d.body.deviceToken)).code,503);
 assert.equal(f.writes(),0);
 const off=await fixture({ATTENDANCE_ENROLLMENT_V54_ENABLED:'0'});
 assert.equal((await off.call('device-create',{branchId:'B1',label:'Disabled'})).code,503);
 assert.equal(off.queries.length,0);
});

test('V6.1 rotation stays disabled unless all renewal gates permit it; punch gate remains independent',async()=>{
 const off=await fixture(),d=(await off.call('device-create',{branchId:'B1',label:'Tablet'})).body;
 const next=randomBytes(32).toString('base64url');
 assert.equal((await off.call('device-renew',{nextToken:next},d.deviceToken)).code,503);
 assert.equal((await off.call('devices',{branchId:'B1'})).body.renewalEnabled,false);
 const f=await fixture({ATTENDANCE_TERMINAL_V61_RENEWAL_ENABLED:'1',ATTENDANCE_PAYROLL_V53_ENABLED:'0',ATTENDANCE_PAYROLL_V53_METHODS:''});
 const dev=(await f.call('device-create',{branchId:'B1',label:'Tablet'})).body;
 assert.equal((await f.call('devices',{branchId:'B1'})).body.renewalEnabled,true);
 const status=(await f.call('device-status',{},dev.deviceToken)).body;
 assert.equal(status.renewalEnabled,true);assert.equal(status.renewalDue,false);assert.deepEqual(status.methods,[]);
 assert.equal((await f.call('device-renew',{nextToken:next},dev.deviceToken)).code,409);
 f.advance(25*86400000);
 assert.equal((await f.call('device-status',{},dev.deviceToken)).body.renewalDue,true);
 assert.equal((await f.call('device-renew',{nextToken:dev.deviceToken},dev.deviceToken)).code,400);
 const rotated=await f.call('device-renew',{nextToken:next},dev.deviceToken);
 assert.equal(rotated.code,200);assert.equal(rotated.body.deviceId,dev.deviceId);
 assert.equal(Date.parse(rotated.body.expires),base+55*86400000);
 assert.equal((await f.call('device-status',{},dev.deviceToken)).code,401);
 const recovery=(await f.call('device-status',{},next)).body;
 assert.equal(recovery.deviceId,dev.deviceId);assert.equal(recovery.renewalDue,false);assert.equal(f.devices[0].branch_id,'B1');assert.equal(f.devices[0].label,'Tablet');
 assert.equal((await f.call('device-renew',{nextToken:next},dev.deviceToken)).code,401);
 assert.equal((await f.call('punch',{method:'PIN',employeeId:'E1',pin:'792461',mode:'MAIN',requestId:randomUUID()},next)).code,503);
 await f.call('device-revoke',{branchId:'B1',deviceId:dev.deviceId});
 assert.equal((await f.call('device-status',{},next)).code,401);
 assert.equal((await f.call('device-renew',{nextToken:randomBytes(32).toString('base64url')},next)).code,401);
 assert.equal(f.writes(),0);
});
test('V6.1 cannot renew past expiry',async()=>{
 const f=await fixture({ATTENDANCE_TERMINAL_V61_RENEWAL_ENABLED:'1'});
 const d=(await f.call('device-create',{branchId:'B1',label:'Tablet'})).body;f.advance(30*86400000);
 assert.equal((await f.call('device-renew',{nextToken:randomBytes(32).toString('base64url')},d.deviceToken)).code,401);assert.equal(f.writes(),0);
});
