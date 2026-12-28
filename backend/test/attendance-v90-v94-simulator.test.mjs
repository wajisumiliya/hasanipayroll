import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {openControlCentre} from '../src/attendance-v94-control.js';
import {createSimulator} from '../src/attendance-v94-simulator.js';
test('simulated sync renews before expiry and persists receipts',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v94-sync-'));
 try{
 let now=1000;const j=openLabJournal(dir);j.initialize();
 const c=openControlCentre(j,()=>now),s=createSimulator(c,1,()=>now);
 s.enroll(0,'TEST-001','RIGHT_THUMB');
 assert.equal(s.capture(0,'TEST-001','RIGHT_THUMB','MAIN IN').pending,1);
 now+=250000;const result=s.synchronize();
 assert.equal(result.pending,0);assert.equal(result.acknowledged,1);
 assert.equal(c.audit('renew').length,1);
 const reopened=openControlCentre(j,()=>now);
 assert.equal(reopened.audit('receipt').length,1);
 assert.equal(reopened.snapshot()[0].bindings,1);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
