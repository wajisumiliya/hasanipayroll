import test from 'node:test';
import assert from 'node:assert/strict';
import {openSyntheticSync} from '../src/attendance-v97-sync.js';
test('V9.7 dispatcher restricts terminal and operation and delegates credentials',()=>{
 const calls=[],control={accept(...args){calls.push(args);return {status:'SYNTHETIC_ACK',payrollCommitted:false};},renew(...args){calls.push(args);return {token:args[2]};}};
 const sync=openSyntheticSync(control),token='a'.repeat(64),next='b'.repeat(64),event={eventId:'test'};
 const request={operation:'capture',slot:0,signature:'test',event};
 for(const id of ['LAB-00','LAB-13','HED2073'])assert.throws(()=>sync.dispatch(id,token,request));
 assert.throws(()=>sync.dispatch('LAB-01','bad',request));
 assert.throws(()=>sync.dispatch('LAB-01',token,{operation:'register'}));
 assert.throws(()=>sync.dispatch('LAB-01',token,{...request,slot:1024}));
 assert.throws(()=>sync.dispatch('LAB-01',token,{operation:'renew',nextToken:'bad'}));
 assert.equal(calls.length,0);
 assert.equal(sync.dispatch('LAB-01',token,request).payrollCommitted,false);
 assert.deepEqual(calls[0],['LAB-01',token,event,0,'test']);
 assert.equal(sync.dispatch('LAB-01',token,{operation:'renew',nextToken:next}).token,next);
 assert.deepEqual(calls[1],['LAB-01',token,next]);
});
