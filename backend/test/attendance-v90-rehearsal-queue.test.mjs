import test from 'node:test';
import assert from 'node:assert/strict';
import {createRehearsalQueue} from '../src/attendance-v90-rehearsal-queue.js';
import {eventEnvelope} from '../src/attendance-v90-event-envelope.js';
const a={eventId:'E1',readerId:'R',branchId:'B',employeeId:'A',thumb:'RIGHT_THUMB',action:'MAIN IN',capturedAt:'2026-12-27T01:00:00.000Z'};
test('queue preserves independent employees and rejects conflicts',()=>{
 const q=createRehearsalQueue([],2);
 assert.equal(q.add(a),'NEW');assert.equal(q.add(a),'RETRY');
 assert.throws(()=>q.add({...a,employeeId:'B'}));
 q.add({...a,eventId:'E2',employeeId:'B'});
 assert.throws(()=>q.add({...a,eventId:'E3'}));
 assert.equal(q.simulateAcknowledgement('E1','bad'),false);
 assert.equal(q.simulateAcknowledgement('E1',eventEnvelope(a).digest),true);
 assert.equal(q.size(),1);
 assert.equal(createRehearsalQueue(q.snapshot()).size(),1);
});
