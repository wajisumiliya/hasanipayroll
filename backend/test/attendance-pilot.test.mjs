import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {clock, validatePunch, requireScope, makeChallenge, readChallenge, installAttendancePilot} from '../src/attendance-pilot.js';
const row={is_submitted:false,status:'PRESENT',branch_id:'B'};
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const env={ATTENDANCE_PILOT_ENABLED:'1',ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY:publicKey.export({format:'der',type:'spki'}).toString('base64')};
const req={user:{role:'EMPLOYEE',employeeId:'HED2073',isActive:true}};
test('server MYT boundaries',()=>{assert.deepEqual(clock(new Date('2026-12-20T21:00:00Z')),{date:'2026-12-21',time:'05:00:00',minute:300});assert.equal(validatePunch('MAIN IN',row,300),'check_in');assert.throws(()=>validatePunch('MAIN IN',row,780));assert.throws(()=>validatePunch('MAIN OUT',{...row,check_in:'09:00'},839));assert.equal(validatePunch('MAIN OUT',{...row,check_in:'09:00'},840),'check_out');});
test('scope fails closed',()=>{assert.throws(()=>requireScope(req,{}));assert.throws(()=>requireScope({...req,user:{...req.user,employeeId:'HED2074'}},env));assert.throws(()=>requireScope({...req,user:{...req.user,mustChangePassword:true}},env));assert.equal(requireScope(req,env).asymmetricKeyType,'ec');});
test('break order, duplicate, submitted, missing row',()=>{const active={...row,check_in:'08:00:00'};assert.throws(()=>validatePunch('MORNING IN',row,600));assert.throws(()=>validatePunch('MORNING OUT',active,600));assert.equal(validatePunch('MORNING IN',active,600),'morning_in');assert.throws(()=>validatePunch('MORNING IN',{...active,morning_in:'10:00'},600));assert.throws(()=>validatePunch('EVENING IN',{...active,morning_in:'10:00'},600));assert.equal(validatePunch('EVENING OUT',{...active,overtime_in:'10:00'},600),'overtime_out');assert.throws(()=>validatePunch('MORNING IN',{...active,is_submitted:true},600));assert.throws(()=>validatePunch('MORNING IN',null,600));});
test('challenge integrity and expiry',()=>{const c=makeChallenge('secret','MORNING IN',clock(),1000);assert.equal(readChallenge('secret',c,2000).action,'MORNING IN');assert.throws(()=>readChallenge('wrong',c,2000));assert.throws(()=>readChallenge('secret',c,92000));});
test('mock transaction writes exact field once; forged proof rejected',async()=>{let saved={...row,check_in:'08:00:00'},updates=0;const routes={};const app={get:(path,...handlers)=>routes[path]=handlers.at(-1),post:(path,...handlers)=>routes[path]=handlers.at(-1)};const query=async(sql,params)=>{if(sql.startsWith('SELECT'))return {rows:[{row:saved}]};if(sql.startsWith('UPDATE')){assert.match(sql,/SET morning_in=\$1/);assert.equal(params[1],'HED2073');assert.equal(params[3],'B');saved={...saved,morning_in:params[0]};updates++;return {rowCount:1,rows:[{saved_time:params[0]}]};}return {rows:[]};};const pool={query,connect:async()=>({query,release(){}})};installAttendancePilot(app,{authenticate(){},pool,challengeSecret:'secret',env});async function call(path,body){let status=200,payload;await routes['/api/attendance-pilot/'+path]({...req,body},{set(){},status(s){status=s;return this;},json(p){payload=p;return this;}});return {status,payload};}
const c=await call('challenge',{action:'MORNING IN'});assert.equal(c.status,200);const challenge=c.payload.challenge;assert.equal((await call('punch',{challenge,signature:'AA=='})).status,403);const proof=sign('sha256',Buffer.from(challenge),privateKey).toString('base64');const good=await call('punch',{challenge,signature:proof});assert.equal(good.status,200);assert.equal(good.payload.action,'MORNING IN');assert.equal((await call('punch',{challenge,signature:proof})).status,409);assert.equal(updates,1);});

test('first MAIN IN creates one unsubmitted record only after signed proof; server date/time and branch',async()=>{
 const fixed=new Date('2026-12-21T02:15:30Z');let saved=null,inserts=0,updates=0,commits=0,rollbacks=0,allowBranch=true,conflict=false;
 const routes={};const app={get:(path,...handlers)=>routes[path]=handlers.at(-1),post:(path,...handlers)=>routes[path]=handlers.at(-1)};
 const query=async(sql,params)=>{
  if(sql.startsWith('SELECT to_jsonb'))return {rows:saved?[{row:saved}]:[]};
  if(sql.startsWith('SELECT e.branch_id')){assert.deepEqual(params,['HED2073','2026-12-21']);return {rows:allowBranch&&!saved?[{branch_id:'B'}]:[]};}
  if(sql.startsWith('INSERT')){assert.match(sql,/ON CONFLICT \(employee_id,attendance_date\) DO NOTHING/);assert.deepEqual(params,['HED2073','B','2026-12-21','10:15:30']);assert.match(sql,/'Present',false/);if(conflict)return {rowCount:0,rows:[]};inserts++;saved={...row,check_in:params[3]};return {rowCount:1,rows:[{saved_time:params[3]}]};}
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
 conflict=false;let done=await call('punch',{challenge,signature});assert.equal(done.status,200);assert.equal(done.payload.created,true);assert.equal(done.payload.time,'10:15:30');assert.equal(commits,1);
 st=await call('status');assert.equal(st.payload.hasRow,true);assert.equal(st.payload.canCreateRow,false);
 assert.equal((await call('punch',{challenge,signature})).status,409);assert.equal(inserts,1);assert.equal(updates,0);
});
test('empty day can be created only during MAIN IN window',()=>{
 assert.equal(validatePunch('MAIN IN',null,300),'check_in');
 assert.equal(validatePunch('MAIN IN',null,779),'check_in');
 for(const m of [0,299,780,900,1439])assert.throws(()=>validatePunch('MAIN IN',null,m));
 for(const a of ['MAIN OUT','MORNING IN','AFTERNOON IN','EVENING IN'])assert.throws(()=>validatePunch(a,null,600));
});
