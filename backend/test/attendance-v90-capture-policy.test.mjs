import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReaderRegistry} from '../src/attendance-v90-reader-binding.js';
import {createCapturePolicy} from '../src/attendance-v90-capture-policy.js';
test('repeat protection applies across thumbs but not across employees',()=>{
 const base={readerId:'R',branchId:'B',active:true,employeeId:'A',thumb:'RIGHT_THUMB',slot:0};
 const p=createCapturePolicy(buildReaderRegistry([base,{...base,slot:1,thumb:'LEFT_THUMB'},{...base,slot:2,employeeId:'B'}],{readerId:'R',branchId:'B',capacity:4}));
 assert.equal(p.accepted(0,1000),true);
 assert.equal(p.accepted(1,1001),false);
 assert.equal(p.accepted(2,1001),true);
 assert.equal(p.accepted(0,30999),false);
 assert.equal(p.accepted(1,31000),true);
 assert.equal(p.accepted(3,32000),false);
 assert.equal(p.accepted(1,0),false);
 assert.equal(p.preview({slot:3,now:32000}).action,null);
});
