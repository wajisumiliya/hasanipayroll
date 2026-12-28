import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLabClient} from '../src/attendance-v92-client-rehearsal.js';
import {createAuditFile} from '../src/attendance-v92-audit-file.js';
import {eventEnvelope} from '../src/attendance-v90-event-envelope.js';
test('renew and retain until matching acknowledgement',()=>{
 let now=250000,renewed=0,valid=false;
 const e={eventId:'e1',readerId:'LAB-01',branchId:'TEST-BRANCH-01',employeeId:'TEST-001',thumb:'RIGHT_THUMB',action:'MAIN IN',capturedAt:'2026-12-28T00:00:00.000Z'};
 const lab={renew(){renewed++;return {token:'new',expires:now+300000};},accept(id,token,input){assert.equal(token,'new');return {eventId:input.eventId,digest:valid?eventEnvelope(input).digest:'bad',status:'SYNTHETIC_ACK',payrollCommitted:false};}};
 const c=createLabClient(lab,'LAB-01',{token:'old',expires:300000},()=>now);
 c.enqueue(e,0,'fixture');assert.throws(()=>c.flush());assert.equal(c.status().pending,1);
 valid=true;c.flush();assert.equal(renewed,1);assert.equal(c.status().acknowledged,1);assert.equal(c.status().pending,0);
 c.enqueue(e,0,'fixture');assert.equal(c.status().pending,0);
});
test('audit snapshot survives reopening',()=>{
 const dir=mkdtempSync(join(tmpdir(),'hasani-v92-'));
 try{const rows=[{type:'REGISTER',id:'LAB-01',at:1000,detail:1}];createAuditFile(dir).save(rows);assert.deepEqual(createAuditFile(dir).load(),rows);assert.throws(()=>createAuditFile(dir).save([{type:'REGISTER',id:'REAL',at:1}]));assert.deepEqual(createAuditFile(dir).load(),rows);}finally{rmSync(dir,{recursive:true,force:true});}
});
