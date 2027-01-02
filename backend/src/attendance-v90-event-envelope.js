import {createHash} from 'node:crypto';
// Rehearsal only. Digest is NOT a signature or proof of scanner identity.
const actions=new Set(['MAIN IN','MAIN OUT',...['MORNING','AFTERNOON','EVENING'].flatMap(x=>[x+' IN',x+' OUT'])]);
export function eventEnvelope(input){
 const {eventId,readerId,branchId,employeeId,thumb,action,capturedAt}=input;
 for(const v of [eventId,readerId,branchId,employeeId])if(typeof v!=='string'||!v.trim()||v.length>128)throw new Error('Invalid identity');
 if(!actions.has(action)||!['RIGHT_THUMB','LEFT_THUMB'].includes(thumb)||(thumb==='RIGHT_THUMB')!==action.startsWith('MAIN '))throw new Error('Invalid action');
 if(typeof capturedAt!=='string'||!Number.isFinite(Date.parse(capturedAt))||new Date(capturedAt).toISOString()!==capturedAt)throw new Error('Invalid timestamp');
 const event=Object.freeze({eventId,readerId,branchId,employeeId,thumb,action,capturedAt});
 return Object.freeze({event,digest:createHash('sha256').update(JSON.stringify(event)).digest('hex')});
}
export function compareReplay(previous,next){
 if(!previous)return 'NEW';
 if(previous.event.eventId!==next.event.eventId)return 'NEW';
 return previous.digest===next.digest?'RETRY':'CONFLICT';
}
