import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {openControlCentre} from '../src/attendance-v94-control.js';
test('control centre synthetic fleet and audit',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v94-test-'));
 try{
 const j=openLabJournal(dir);j.initialize();let now=1000;
 let c=openControlCentre(j,()=>now);
 assert.equal(c.snapshot().length,12);
 const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 c.register('LAB-01',1,publicKey);
 assert.throws(()=>c.register('LAB-02',1,publicKey));
 c.enroll('LAB-01',0,'TEST-001','RIGHT_THUMB');
 c.enroll('LAB-01',1,'TEST-001','LEFT_THUMB');
 assert.throws(()=>c.enroll('LAB-01',2,'HED2073','LEFT_THUMB'));
 c.observe('LAB-01','DISCONNECTED',2,1,1);
 assert.deepEqual(c.snapshot()[0].alerts,['SCANNER_DISCONNECTED','PENDING_EVENTS','FAILED_EVENTS']);
 now+=60001;assert.equal(c.snapshot()[0].online,false);
 assert.equal(c.audit('bind').length,2);
 c.revoke('LAB-01');c=openControlCentre(j,()=>now);
 assert.equal(c.snapshot()[0].state,'REVOKED');
 assert.equal(c.audit('revoke').length,1);
 assert.throws(()=>c.observe('LAB-01','VERIFIED',0,0,0));
 assert.ok(!JSON.stringify(c.audit()).includes('tokenHash'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
