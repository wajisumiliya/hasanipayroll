import {eventEnvelope} from './attendance-v90-event-envelope.js';
// Pure rehearsal guard, NOT authentication or a production endpoint.
// Context must eventually be constructed from independently verified server records.
export function validateSyncScope(input,context,registry){
 const envelope=eventEnvelope(input),e=envelope.event;
 if(!context||context.active!==true||context.readerId!==e.readerId||context.branchId!==e.branchId)throw new Error('Reader scope mismatch');
 const identity=registry.lookup(context.slot);
 if(!identity||identity.employeeId!==e.employeeId||identity.thumb!==e.thumb)throw new Error('Enrollment mismatch');
 return Object.freeze({status:'REHEARSAL_ONLY',eventId:e.eventId,digest:envelope.digest,payrollCommitted:false});
}
