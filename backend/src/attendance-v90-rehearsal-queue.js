import {eventEnvelope,compareReplay} from './attendance-v90-event-envelope.js';
// Pure rehearsal queue. No persistence, network, or payroll acknowledgement authority.
export function createRehearsalQueue(initial=[],limit=128){
 if(!Array.isArray(initial)||!Number.isSafeInteger(limit)||limit<1||limit>1024)throw new Error('Invalid queue');
 const pending=new Map();
 function add(input){
  const next=eventEnvelope(input),id=next.event.eventId;
  const result=compareReplay(pending.get(id),next);
  if(result==='CONFLICT')throw new Error('Conflicting event ID');
  if(result==='RETRY')return result;
  if(pending.size>=limit)throw new Error('Queue full');
  pending.set(id,next);return 'NEW';
 }
 for(const e of initial)add(e);
 return Object.freeze({add,snapshot:()=>Array.from(pending.values(),x=>x.event),size:()=>pending.size,
 // Only a rehearsal transition. Production requires verified server receipt.
 simulateAcknowledgement(id,digest){
  const e=pending.get(id);if(!e||e.digest!==digest)return false;
  pending.delete(id);return true;
 }});
}
