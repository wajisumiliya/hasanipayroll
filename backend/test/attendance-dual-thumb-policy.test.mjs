import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDualThumb as classify } from '../src/attendance-dual-thumb-policy.js';
const R='RIGHT_THUMB',L='LEFT_THUMB';
const roster={assignment_type:'SHIFT',shift_start:'08:00:00',shift_end:'20:00:00',break_minutes:90,source:'DAILY'};
const row={is_submitted:false,status:'PRESENT',branch_id:'B'};
const active={...row,check_in:'08:00:00'};
const stamp=time=>({date:'2026-12-23',time,minute:Number(time.slice(0,2))*60+Number(time.slice(3,5))});
const choose=(thumb,r,time,shift=roster,rule=null)=>classify(thumb,r,stamp(time),true,shift,rule);
test('right thumb first MAIN IN including late or evening; left cannot start attendance',()=>{
 for(const time of ['08:00:00','13:01:00','19:45:00']){
  assert.equal(choose(R,null,time).action,'MAIN IN');
  assert.equal(choose(L,null,time).action,null);
 }
 assert.equal(choose(R,null,'04:59:59').action,null);
});
test('left thumb selects all break categories; right cannot select a break',()=>{
 for(const [time,action] of [['10:00:00','MORNING IN'],['13:00:00','AFTERNOON IN'],['17:00:00','EVENING IN']]){
  assert.equal(choose(L,active,time).action,action);assert.equal(choose(R,active,time).action,null);
 }
 for(const [field,action] of [['morning_in','MORNING OUT'],['afternoon_in','AFTERNOON OUT'],['overtime_in','EVENING OUT']]){
  assert.equal(choose(L,{...active,[field]:'09:00:00'},'19:00:00').action,action);
  assert.equal(choose(R,{...active,[field]:'09:00:00'},'19:00:00').action,null);
 }
});
test('right thumb final MAIN OUT; left cannot depart or invent skipped break',()=>{
 assert.equal(choose(R,active,'20:00:00').action,'MAIN OUT');
 assert.equal(choose(L,active,'20:00:00').action,null);
 assert.equal(choose(R,{...active,overtime_in:'17:00:00'},'20:00:00').action,null);
 assert.equal(choose(L,{...active,overtime_in:'17:00:00'},'20:00:00').action,'EVENING OUT');
});
test('same employee repeat protection, independent records for next employee',()=>{
 assert.equal(choose(L,{...active,afternoon_in:'13:00:00'},'13:00:15').action,null);
 const another={...row,check_in:'08:05:00'};
 assert.equal(choose(L,another,'13:00:15').action,'AFTERNOON IN');
});
test('locked, holiday, inactive roster, unknown thumb, complete record fail closed',()=>{
 assert.equal(choose(R,{...row,is_submitted:true},'10:00:00').action,null);
 assert.equal(choose(R,{...row,is_public_holiday:true},'10:00:00').action,null);
 assert.equal(choose(R,row,'10:00:00',{assignment_type:'OFF'}).action,null);
 assert.equal(choose('INDEX',row,'10:00:00').action,null);
 assert.equal(choose(R,{...active,check_out:'20:00:00'},'20:05:00').action,null);
});
test('approved duration fallback preserves category, rejects missing configuration',()=>{
 const fallback={durationMinutes:720,breakAllowanceMinutes:90};
 assert.equal(choose(L,active,'13:00:00',null,fallback).action,'AFTERNOON IN');
 assert.equal(choose(R,active,'20:00:00',null,fallback).action,'MAIN OUT');
 assert.equal(choose(L,active,'20:00:00',null,fallback).action,null);
 assert.equal(choose(L,active,'13:00:00',null,null).action,null);
});
