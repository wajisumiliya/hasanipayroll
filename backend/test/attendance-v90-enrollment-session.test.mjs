import test from 'node:test';
import assert from 'node:assert/strict';
import {planDualThumbEnrollment} from '../src/attendance-v90-enrollment-plan.js';
import {createEnrollmentSession} from '../src/attendance-v90-enrollment-session.js';
const plan=()=>planDualThumbEnrollment([],{readerId:'R',branchId:'B',capacity:4},'A',[]);
test('ordered verification remains inactive',()=>{
 const s=createEnrollmentSession(plan());
 const e=(operation,slot)=>({operation,slot,readerId:'R',success:true});
 assert.equal(s.advance(e('VERIFY_RIGHT',0)),false);
 assert.equal(s.advance(e('STORE_RIGHT',0)),true);
 assert.equal(s.advance(e('VERIFY_RIGHT',1)),false);
 assert.equal(s.advance(e('VERIFY_RIGHT',0)),true);
 assert.equal(s.advance(e('STORE_LEFT',1)),true);
 assert.equal(s.review(),null);
 assert.equal(s.advance(e('VERIFY_LEFT',1)),true);
 assert.equal(s.status(),'READY_FOR_REVIEW');
 assert.ok(s.review().every(r=>r.active===false));
 s.cancel();assert.equal(s.review(),null);
});
