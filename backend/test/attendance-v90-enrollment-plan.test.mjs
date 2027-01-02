import test from 'node:test';
import assert from 'node:assert/strict';
import {planDualThumbEnrollment} from '../src/attendance-v90-enrollment-plan.js';
const scope={readerId:'R',branchId:'B',capacity:4};
test('plan avoids occupied slots and remains inactive',()=>{
 const p=planDualThumbEnrollment([],scope,'A',[0,2]);
 assert.deepEqual(p.map(x=>x.slot),[1,3]);
 assert.deepEqual(p.map(x=>x.thumb),['RIGHT_THUMB','LEFT_THUMB']);
 assert.ok(p.every(x=>x.active===false));
});
test('reject capacity and invalid inventory',()=>{
 assert.throws(()=>planDualThumbEnrollment([],scope,'A',[0,1,2]));
 assert.throws(()=>planDualThumbEnrollment([],scope,'A',[4]));
 const r={readerId:'R',branchId:'B',employeeId:'A',slot:0,thumb:'RIGHT_THUMB',active:true};
 assert.throws(()=>planDualThumbEnrollment([r],scope,'A',[]));
});
