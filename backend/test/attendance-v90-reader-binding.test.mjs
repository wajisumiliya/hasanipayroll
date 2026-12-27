import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReaderRegistry} from '../src/attendance-v90-reader-binding.js';
const scope={readerId:'R1',branchId:'B1',capacity:4};
const a={readerId:'R1',branchId:'B1',active:true,slot:0,employeeId:'TEST-1',thumb:'RIGHT_THUMB'};
test('reader-bound independent thumb mapping',()=>{
 const r=buildReaderRegistry([a,{...a,slot:1,thumb:'LEFT_THUMB'},{...a,slot:2,employeeId:'TEST-2'}],scope);
 assert.deepEqual(r.lookup(0),{employeeId:'TEST-1',thumb:'RIGHT_THUMB'});
 assert.equal(r.lookup(1).thumb,'LEFT_THUMB');assert.equal(r.lookup(2).employeeId,'TEST-2');assert.equal(r.lookup(3),null);
});
test('reject invalid and conflicting enrollment',()=>{
 for(const b of [{...a,branchId:'B2'},{...a,readerId:'R2'},{...a,active:false},{...a,slot:4},{...a,thumb:'UNKNOWN'}])assert.throws(()=>buildReaderRegistry([b],scope));
 assert.throws(()=>buildReaderRegistry([a,{...a,slot:1}],scope));
 assert.throws(()=>buildReaderRegistry([a,{...a,employeeId:'TEST-2'}],scope));
});
