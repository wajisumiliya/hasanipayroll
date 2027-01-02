import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import {request as httpsRequest,Agent} from 'node:https';
import {once} from 'node:events';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {eventEnvelope} from '../src/attendance-v90-event-envelope.js';
import {createV100HQ} from '../src/attendance-v100-hq.js';
import {reconcileSynthetic} from '../src/attendance-v100-reconciliation.js';
import {openControlCentre} from '../src/attendance-v94-control.js';
import {assessFleet} from '../src/attendance-v101-fleet-readiness.js';

test('V10.1: twelve independent HTTPS terminals, 24 synthetic volunteers, 192 events and restart/replay recovery',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'v101-fleet-'));let lab,agent;
 try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem')],{stdio:'ignore'});
  const tls={key:readFileSync(join(dir,'key.pem')),cert:readFileSync(join(dir,'cert.pem'))},journal=openLabJournal(dir);journal.initialize();
  let now=Date.now();const clock=()=>now;
  lab=createV100HQ(journal,tls,{adminPort:19138,syncPort:19499,clock});
  const ready=Promise.all([once(lab.admin,'listening'),once(lab.sync,'listening')]);lab.listen();await ready;
  agent=new Agent({keepAlive:true,ca:tls.cert,maxSockets:12});
  const devices=[];
  for(let n=1;n<=12;n++){
   const id='LAB-'+String(n).padStart(2,'0'),{publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
   if(n===1){
    const cred=lab.control.register(id,n,publicKey);devices.push({id,n,token:cred.token,privateKey});
    assert.throws(()=>lab.control.register('LAB-02',2,publicKey),/Signing key already assigned/);
   }else {const cred=lab.control.register(id,n,publicKey);devices.push({id,n,token:cred.token,privateKey});}
   for(const employee of ['TEST-001','TEST-002'])lab.control.enrollPair(id,200,employee);
  }
  const post=(d,body,token=d.token)=>new Promise((resolve,reject)=>{
   const req=httpsRequest(lab.endpoint,{method:'POST',agent,headers:{'Content-Type':'application/json','X-Lab-Terminal':d.id,'Authorization':'Bearer '+token}},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>resolve({status:res.statusCode,value:JSON.parse(data)}));});
   req.on('error',reject);req.end(JSON.stringify(body));
  });
  const capture=(d,event,slot)=>({operation:'capture',event,slot,signature:sign('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',d.id,slot,eventEnvelope(event).digest])),d.privateKey).toString('base64')});
  const times=['00:00:00','02:00:00','02:30:00','05:00:00','05:30:00','09:00:00','09:30:00','12:00:00'];
  const actions=['MAIN IN','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT','MAIN OUT'];
  const batches=devices.map(d=>Array.from({length:2},(_,i)=>actions.map((action,k)=>{
    const right=k===0||k===7,employee='TEST-00'+(i+1),slot=196+2*i+(right?0:1);
    return capture(d,{eventId:employee+'-'+k,readerId:d.id,branchId:'TEST-BRANCH-'+d.id.slice(4),employeeId:employee,thumb:right?'RIGHT_THUMB':'LEFT_THUMB',action,capturedAt:'2026-12-28T'+times[k]+'.000Z'},slot);
   })).flat());
  // Two employees per terminal may punch at the same instant. Send across
  // twelve terminals concurrently and out of chronological order.
  await Promise.all(devices.map(async(d,i)=>{
   for(const body of [...batches[i]].reverse()){const r=await post(d,body);assert.equal(r.status,200);assert.equal(r.value.payrollCommitted,false);}
   const duplicate=await post(d,batches[i][0]);assert.equal(duplicate.status,200);
   const heartbeat=await post(d,{operation:'heartbeat',scanner:'VERIFIED',pending:0,acknowledged:16,failed:0});assert.equal(heartbeat.status,200);
  }));
  assert.equal(journal.load().filter(r=>r.op==='receipt').length,192);
  assert.equal((await post(devices[1],batches[0][0])).status,400); // cross-device proof
  const d=devices[0],bad={...batches[0][0].event,action:'MAIN OUT'};
  assert.equal((await post(d,capture(d,bad,196))).status,400); // conflicting replay
  let snapshot=await (await fetch(lab.origin+'/snapshot')).json(),f=snapshot.readiness;
  assert.equal(f.registered,12);assert.equal(f.online,12);assert.equal(f.fullyMapped,12);assert.equal(f.reportedReady,12);
  assert.equal(f.acceptedEvents,192);assert.equal(f.completeDays,24);assert.equal(f.reviewDays,0);
  assert.equal(f.acknowledgedReported,192);assert.equal(f.physicalAcceptanceVerified,false);assert.equal(f.payrollCommitted,false);
  assert.equal(snapshot.report.rows.length,24);
  for(const row of snapshot.report.rows){assert.equal(row.netMinutes,630);assert.equal(row.breakMinutes,90);assert.equal(row.remainingBreakMinutes,0);}
  // A full retained queue is not ready, even if all events are acknowledged.
  await post(d,{operation:'heartbeat',scanner:'VERIFIED',pending:0,acknowledged:128,failed:0});
  snapshot=await (await fetch(lab.origin+'/snapshot')).json();
  assert.equal(snapshot.readiness.reportedReady,11);
  assert.ok(snapshot.readiness.observations[0].alerts.includes('MOBILE_JOURNAL_FULL'));
  // Missing heartbeat is unknown, never falsely reported as online/zero queue.
  now+=600001;
  snapshot=await (await fetch(lab.origin+'/snapshot')).json();
  assert.equal(snapshot.readiness.online,0);assert.equal(snapshot.readiness.telemetryCoverage,0);assert.equal(snapshot.readiness.unknownOrOffline,12);
  assert.equal(snapshot.readiness.observations[0].remainingSlots,null);
  assert.equal((await post(d,batches[0][0])).status,400);
  const next=randomBytes(32).toString('hex'),old=d.token;
  const recovery={operation:'resume',nextToken:next,signature:sign('sha256',Buffer.from(JSON.stringify(['HASANI-V100-RESUME',d.id,old,next])),d.privateKey).toString('base64')};
  const renewed=await post(d,recovery);assert.equal(renewed.status,200);
  assert.deepEqual((await post(d,recovery)).value,renewed.value);d.token=next;
  assert.equal((await post(d,batches[0][0])).status,200);
  const restored=openControlCentre(journal,clock);
  assert.equal(restored.snapshot().filter(x=>x.state==='REGISTERED').length,12);
  assert.equal(restored.snapshot().filter(x=>x.online).length,0);
  assert.equal(reconcileSynthetic(journal).rows.length,24);
  const first=batches[0][0];assert.equal(restored.accept(d.id,d.token,first.event,first.slot,first.signature).status,'SYNTHETIC_ACK');
  lab.control.revoke(d.id);assert.equal((await post(d,first)).status,400);
  snapshot=await (await fetch(lab.origin+'/snapshot')).json();
  assert.equal(snapshot.readiness.revoked,1);assert.equal(snapshot.readiness.registered,11);
  assert.equal(snapshot.readiness.acceptedEvents,192);
 }finally{
  if(agent)agent.destroy();
  if(lab)await Promise.all([new Promise(r=>lab.admin.close(r)),new Promise(r=>lab.sync.close(r))]);
  rmSync(dir,{recursive:true,force:true});
 }
});

test('V10.1 fleet status distinguishes stale telemetry and server journal capacity',()=>{
 const fleet=Array.from({length:12},(_,i)=>({terminal:i+1,state:'REGISTERED',bindings:4,online:true,health:{scanner:'VERIFIED',pending:0,acknowledged:16,failed:0}}));
 fleet[0].online=false;fleet[0].health.pending=7;
 fleet[1].health.acknowledged=103;
 fleet[2].health.pending=2;fleet[2].health.failed=1;
 const report={rows:[]};
 let r=assessFleet(fleet,{load:()=>[]},report);
 assert.equal(r.online,11);assert.equal(r.pendingReported,2);assert.equal(r.failedReported,1);
 assert.equal(r.observations[0].remainingSlots,null);assert.ok(r.observations[1].alerts.includes('MOBILE_JOURNAL_NEAR_LIMIT'));
 assert.ok(r.observations[2].alerts.includes('FAILED_UPLOADS'));
 assert.equal(r.reportedReady,9);
 r=assessFleet(fleet,{load:()=>Array.from({length:3400},()=>({op:'test'}))},report);
 assert.equal(r.journal.status,'NEAR_LIMIT');assert.equal(r.reportedReady,0);
 r=assessFleet(fleet,{load:()=>Array.from({length:4096},()=>({op:'test'}))},report);
 assert.equal(r.journal.status,'FULL');
 assert.equal(r.physicalAcceptanceVerified,false);
 fleet[3].id='LAB-04';fleet[4].id='LAB-05';
 r=assessFleet(fleet,{load:()=>[{op:'register',id:'LAB-04',key:'legacy-same'},{op:'register',id:'LAB-05',key:'legacy-same'}]},report);
 assert.ok(r.observations[3].alerts.includes('DUPLICATE_SIGNING_KEY_REVIEW'));assert.equal(r.observations[4].reportedReady,false);
});
