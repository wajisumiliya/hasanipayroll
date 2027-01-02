import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {openControlCentre} from '../src/attendance-v94-control.js';
import {createSimulator} from '../src/attendance-v94-simulator.js';
import {openVault} from '../src/attendance-v94-vault.js';
test('encrypted recovery of pending event and revocation',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v94-recovery-'));
 try{
 const j=openLabJournal(dir);j.initialize();
 const clock=()=>1000,pass='synthetic-test-passphrase-only';
 const v=openVault(dir,'LAB-01',pass);
 let c=openControlCentre(j,clock),s=createSimulator(c,1,clock,v);
 s.enroll(0,'TEST-001','RIGHT_THUMB');
 s.capture(0,'TEST-001','RIGHT_THUMB','MAIN IN');
 assert.throws(()=>openVault(dir,'LAB-01','incorrect-test-passphrase').load());
 c=openControlCentre(j,clock);s=createSimulator(c,1,clock,v,true);
 assert.equal(s.status().pending,1);
 assert.equal(s.synchronize().acknowledged,1);
 assert.equal(c.audit('receipt').length,1);
 c.revoke('LAB-01');
 assert.throws(()=>createSimulator(c,1,clock,v,true));
 const path=join(dir,'LAB-01.vault'),bytes=readFileSync(path);bytes[bytes.length-1]^=1;writeFileSync(path,bytes);
 assert.throws(()=>v.load());
 }finally{rmSync(dir,{recursive:true,force:true});}
});
