import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {validPin,validCard,cardDigest,createPin,verifyPin,unrestrictedAdmin,installAttendanceCredentialsV5} from '../src/attendance-credentials-v5.js';
const key=randomBytes(32);
test('PIN policy and salted verifier',async()=>{
 for(const p of ['123456','111111','012345','12345','abcdef',null,123456])assert.equal(validPin(p),false);
 const a=await createPin('792461',key),b=await createPin('792461',key);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.hash,b.hash);
 assert.equal(await verifyPin('792461',a,key),true);assert.equal(await verifyPin('792462',a,key),false);
 assert.equal(await verifyPin('792461',a,randomBytes(32)),false);
});
test('NFC card digest case normalization and key isolation',()=>{
 assert.equal(validCard('12345678'),true);assert.equal(validCard('xx123456'),false);assert.equal(validCard('00'),false);
 assert.equal(cardDigest(key,'a1b2c3d4'),cardDigest(key,'A1B2C3D4'));
 assert.notEqual(cardDigest(key,'a1b2c3d4'),cardDigest(randomBytes(32),'a1b2c3d4'));
});
test('admin scope denies staff and reviewer',()=>{
 const req={user:{role:'ADMIN',isActive:true},auth:{app_metadata:{}}};
 assert.equal(unrestrictedAdmin(req),true);
 for(const u of [{role:'EMPLOYEE'},{isActive:false},{admin_scope:'branch'},{adminScoped:true},{mustChangePassword:true}])assert.equal(unrestrictedAdmin({...req,user:{...req.user,...u}}),false);
 assert.equal(unrestrictedAdmin({...req,auth:{app_metadata:{is_reviewer:true}}}),false);
});
test('disabled default and auth guard never reach database',async()=>{
 const handlers={};const app={get(){},post(p,a,h){handlers[p]=h}};
 const pool={connect(){throw Error('Must not connect');}};
 const req={body:{employeeId:'HED2073',branchId:'B'},user:{role:'EMPLOYEE',isActive:true}};
 const res={set(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 installAttendanceCredentialsV5(app,{authenticate(){},pool,env:{}});
 await handlers['/api/attendance-credentials-v5/verify'](req,res);assert.equal(res.code,503);
 installAttendanceCredentialsV5(app,{authenticate(){},pool,env:{ATTENDANCE_CREDENTIALS_V5_ENABLED:'1',ATTENDANCE_CREDENTIALS_V5_SECRET:key.toString('hex')}});
 await handlers['/api/attendance-credentials-v5/verify'](req,res);assert.equal(res.code,403);
});
test('enrollment and NFC+PIN acceptance: scoped employee, lockout, revoke, never attendance writes',async()=>{
 let row=null,time=1000000,queries=[];
 const client={async query(sql,args=[]){
  queries.push(sql);assert.ok(!sql.includes('public.attendance'));
  if(sql.includes('SELECT e.employee_id'))return {rows:args[0]==='E1'&&args[1]==='B1'?[{employee_id:'E1'}]:[]};
  if(sql.includes('SELECT pin_salt'))return {rows:row?[row]:[]};
  if(sql.startsWith('INSERT INTO app_private')){row={salt:args[2],hash:args[3],card_digest:args[4],failures:0,locked_until:null};return {}}
  if(sql.startsWith('UPDATE app_private')){row.failures=args[2];row.locked_until=args[3];return {}}
  if(sql.startsWith('DELETE FROM app_private')){row=null;return {}}
  if(['BEGIN','COMMIT','ROLLBACK'].includes(sql))return {};
  throw Error(sql);
 },release(){}};
 const handlers={};const app={get(){},post(p,a,h){handlers[p.split('/').pop()]=h}};
 installAttendanceCredentialsV5(app,{authenticate(){},pool:{connect:async()=>client},now:()=>time,env:{ATTENDANCE_CREDENTIALS_V5_ENABLED:'1',ATTENDANCE_CREDENTIALS_V5_SECRET:key.toString('hex')}});
 async function call(name,body){const res={set(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};await handlers[name]({user:{role:'ADMIN',isActive:true},body:{employeeId:'E1',branchId:'B1',...body}},res);return res;}
 assert.equal((await call('enroll',{pin:'792461',card:'01020304',branchId:'OTHER'})).code,403);
 assert.equal((await call('enroll',{pin:'792461',card:'01020304'})).code,200);
 assert.equal(row.card_digest.length,64);assert.notEqual(row.hash,'792461');
 const v=await call('verify',{method:'NFC_PIN',pin:'792461',card:'01020304'});assert.equal(v.code,200);assert.equal(v.body.payrollSaved,false);
 for(let i=0;i<5;i++)assert.equal((await call('verify',{method:'NFC_PIN',pin:'792461',card:'01020305'})).code,403);
 assert.equal((await call('verify',{method:'PIN',pin:'792461'})).code,429);
 time+=300001;assert.equal((await call('verify',{method:'PIN',pin:'792461'})).code,200);
 assert.equal((await call('revoke',{})).code,200);assert.equal((await call('verify',{method:'PIN',pin:'792461'})).code,403);
});
