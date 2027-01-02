import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {generateKeyPairSync,sign} from 'node:crypto';
import {request as httpsRequest} from 'node:https';
import {once} from 'node:events';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {eventEnvelope} from '../src/attendance-v90-event-envelope.js';
import {createV100HQ,privateLabHost} from '../src/attendance-v100-hq.js';
import {reconcileSynthetic} from '../src/attendance-v100-reconciliation.js';
import {openControlCentre} from '../src/attendance-v94-control.js';

test('V10 TLS-only transport, admin provisioning, two volunteers, expiry recovery and payroll-free reconciliation', async()=>{
 const dir=mkdtempSync(join(tmpdir(),'v100-test-'));let lab;
 try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem')],{stdio:'ignore'});
  const tls={key:readFileSync(join(dir,'key.pem')),cert:readFileSync(join(dir,'cert.pem'))},journal=openLabJournal(dir);journal.initialize();
  let now=Date.now();const clock=()=>now;
  assert.equal(privateLabHost('8.8.8.8'),false);assert.equal(privateLabHost('192.168.0.2'),true);
  lab=createV100HQ(journal,tls,{adminPort:19137,syncPort:19498,clock});
  const ready=Promise.all([once(lab.admin,'listening'),once(lab.sync,'listening')]);lab.listen();await ready;
  const home=await fetch(lab.origin);const html=await home.text(),nonce=html.match(/<script nonce="([a-f0-9]+)"/)?.[1];
  assert.ok(nonce);assert.match(html,/V10.1/);
  const admin=async body=>fetch(lab.origin+'/command',{method:'POST',headers:{'Content-Type':'application/json','Origin':lab.origin,'X-Lab-Token':nonce},body:JSON.stringify(body)});
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),key=publicKey.export({format:'der',type:'spki'}).toString('base64');
  assert.equal((await fetch(lab.origin+'/command',{method:'POST',body:'{}'})).status,403);
  const registration=await admin({op:'register',terminal:1,key});assert.equal(registration.status,200);
  const {provision:p}=await registration.json();assert.match(p.pin,/^[a-f0-9]{64}$/);assert.equal(p.terminal,'LAB-01');assert.equal(p.endpoint,lab.endpoint);
  assert.equal((await admin({op:'register',terminal:1,key})).status,400);
  const bind=async employee=>admin({op:'bind',terminal:1,employee,capacity:200});
  assert.deepEqual((await (await bind('TEST-001')).json()).bindings.map(x=>x.slot),[196,197]);
  assert.deepEqual((await (await bind('TEST-002')).json()).bindings.map(x=>x.slot),[198,199]);
  assert.equal((await bind('TEST-001')).status,200);assert.equal((await admin({op:'bind',terminal:1,employee:'TEST-002',capacity:201})).status,400);
  let token=p.token;
  const post=(body,options={})=>new Promise((resolve,reject)=>{
   const req=httpsRequest(lab.endpoint,{method:'POST',ca:options.ca??tls.cert,headers:{'Content-Type':'application/json','X-Lab-Terminal':options.id??'LAB-01','Authorization':'Bearer '+(options.token??token)}},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>resolve({status:res.statusCode,value:JSON.parse(data)}));});
   req.on('error',reject);req.end(JSON.stringify(body));
  });
  const event=(id,employee,thumb,action,time)=>({eventId:id,readerId:'LAB-01',branchId:'TEST-BRANCH-01',employeeId:employee,thumb,action,capturedAt:time});
  const proof=(e,slot)=>sign('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB','LAB-01',slot,eventEnvelope(e).digest])),privateKey).toString('base64');
  const capture=(e,slot)=>({operation:'capture',event:e,slot,signature:proof(e,slot)});
  const e1=event('e1','TEST-001','RIGHT_THUMB','MAIN IN','2026-12-28T00:00:00.000Z');
  const c1=capture(e1,196);
  await assert.rejects(post(c1,{ca:undefined,token:'bad',id:'LAB-01'}).then(r=>{if(r.status!==200)throw Error('rejected');}));
  assert.equal((await post(c1,{id:'LAB-02'})).status,400);
  assert.equal((await post({...c1,signature:'bad'})).status,400);
  assert.equal((await post(capture(e1,198))).status,400);
  const r1=await post(c1);assert.equal(r1.status,200);assert.equal(r1.value.payrollCommitted,false);
  assert.deepEqual((await post(c1)).value,r1.value);
  assert.equal((await post(capture({...e1,action:'MAIN OUT'},196))).status,400);
  const e2=event('e2','TEST-002','RIGHT_THUMB','MAIN IN','2026-12-28T00:00:01.000Z');
  assert.equal((await post(capture(e2,198))).status,200);
  const left= 'LEFT_THUMB',right='RIGHT_THUMB';
  for(const [e,slot] of [
   [event('e3','TEST-001',left,'MORNING IN','2026-12-28T02:00:00.000Z'),197],
   [event('e4','TEST-001',left,'MORNING OUT','2026-12-28T02:30:00.000Z'),197],
   [event('e5','TEST-001',right,'MAIN OUT','2026-12-28T12:00:00.000Z'),196]
  ])assert.equal((await post(capture(e,slot))).status,200);
  assert.equal((await post({operation:'heartbeat',scanner:'VERIFIED',pending:0,acknowledged:5,failed:0})).status,200);
  let snapshot=await (await fetch(lab.origin+'/snapshot')).json();
  assert.equal(snapshot.fleet.length,12);assert.equal(snapshot.fleet[0].online,true);assert.equal(snapshot.fleet[0].bindings,4);
  assert.equal(snapshot.report.rows.find(r=>r.employee==='TEST-001').netMinutes,690);
  assert.equal(snapshot.report.rows.find(r=>r.employee==='TEST-001').remainingBreakMinutes,60);
  assert.equal(snapshot.report.rows.find(r=>r.employee==='TEST-002').netMinutes,null);
  assert.equal(snapshot.report.payrollCommitted,false);
  now+=600000;assert.equal((await post(c1)).status,400);
  const next='b'.repeat(64),recovery={operation:'resume',nextToken:next,signature:sign('sha256',Buffer.from(JSON.stringify(['HASANI-V100-RESUME','LAB-01',token,next])),privateKey).toString('base64')};
  assert.equal((await post({...recovery,signature:'bad'})).status,400);
  const renewed=await post(recovery);assert.equal(renewed.value.token,next);
  assert.deepEqual((await post(recovery)).value,renewed.value);token=next;
  assert.deepEqual((await post(c1)).value,r1.value);
  const restored=openControlCentre(journal,clock);assert.equal(restored.snapshot()[0].bindings,4);assert.equal(restored.snapshot()[0].online,false);
  assert.deepEqual(restored.accept('LAB-01',next,e1,196,proof(e1,196)),r1.value);
  assert.equal(reconcileSynthetic(journal).rows.length,2);
  assert.equal((await admin({op:'revoke',terminal:1})).status,200);
  assert.equal((await post(c1)).status,400);assert.equal((await post(recovery)).status,400);
  assert.equal(journal.load().filter(r=>r.op==='receipt').length,5);
 }finally{
  if(lab)await Promise.all([new Promise(resolve=>lab.admin.close(resolve)),new Promise(resolve=>lab.sync.close(resolve))]);
  rmSync(dir,{recursive:true,force:true});
 }
});
