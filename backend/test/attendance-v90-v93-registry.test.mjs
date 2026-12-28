import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync,sign} from 'node:crypto';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {openRegistry} from '../src/attendance-v93-registry.js';
import {createLabClient} from '../src/attendance-v92-client-rehearsal.js';
import {eventEnvelope} from '../src/attendance-v90-event-envelope.js';
test('signed synthetic queue receipt survives registry restart and revocation',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v93-'));
 try{
 let now=1000;const j=openLabJournal(dir);j.initialize();let lab=openRegistry(j,()=>now);
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const id='LAB-01',credential=lab.register(id,1,publicKey);lab.bind(id,0,'TEST-001','RIGHT_THUMB');
 const e={eventId:'e1',readerId:id,branchId:'TEST-BRANCH-01',employeeId:'TEST-001',thumb:'RIGHT_THUMB',action:'MAIN IN',capturedAt:'2026-12-28T00:00:00.000Z'};
 const proof=x=>sign('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',id,0,eventEnvelope(x).digest])),privateKey).toString('base64');
 const c=createLabClient(lab,id,credential,()=>now);c.enqueue(e,0,proof(e));c.flush();assert.equal(c.status().acknowledged,1);
 const receipt=lab.accept(id,credential.token,e,0,proof(e));
 lab=openRegistry(j,()=>now);assert.deepEqual(lab.accept(id,credential.token,e,0,proof(e)),receipt);
 const changed={...e,action:'MAIN OUT'};assert.throws(()=>lab.accept(id,credential.token,changed,0,proof(changed)));
 const next=lab.renew(id,credential.token);lab=openRegistry(j,()=>now);assert.throws(()=>lab.accept(id,credential.token,e,0,proof(e)));assert.deepEqual(lab.accept(id,next.token,e,0,proof(e)),receipt);
 lab.revoke(id);lab=openRegistry(j,()=>now);assert.equal(lab.dashboard()[0].state,'REVOKED');assert.throws(()=>lab.accept(id,next.token,e,0,proof(e)));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
