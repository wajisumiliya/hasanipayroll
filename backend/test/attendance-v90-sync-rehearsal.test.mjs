import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReaderRegistry} from '../src/attendance-v90-reader-binding.js';
import {validateSyncScope} from '../src/attendance-v90-sync-rehearsal.js';
test('scope guard never claims payroll commitment',()=>{
 const c={readerId:'R',branchId:'B',active:true,slot:0};
 const r=buildReaderRegistry([{...c,employeeId:'A',thumb:'RIGHT_THUMB'}],{readerId:'R',branchId:'B',capacity:4});
 const e={eventId:'E',readerId:'R',branchId:'B',employeeId:'A',thumb:'RIGHT_THUMB',action:'MAIN IN',capturedAt:'2026-12-27T01:00:00.000Z'};
 assert.equal(validateSyncScope(e,c,r).payrollCommitted,false);
 for(const x of [{...c,active:false},{...c,branchId:'X'},{...c,slot:1},{...c,readerId:'X'}])assert.throws(()=>validateSyncScope(e,x,r));
 assert.throws(()=>validateSyncScope({...e,employeeId:'X'},c,r));
 assert.throws(()=>validateSyncScope({...e,thumb:'LEFT_THUMB',action:'MORNING IN'},c,r));
});
