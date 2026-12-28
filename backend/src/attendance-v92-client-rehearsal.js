import {eventEnvelope} from './attendance-v90-event-envelope.js';
// Direct trusted in-process lab interface only. Not a network client.
export function createLabClient(lab,id,initial,clock=Date.now,checkpoint=null){
 let credential={...initial};const pending=new Map(),acknowledged=new Map();
 if(checkpoint){
 for(const [target,rows] of [[pending,checkpoint.pending],[acknowledged,checkpoint.acknowledged]]){
 if(!Array.isArray(rows))throw Error('Invalid checkpoint');
 for(const p of rows){const {event,digest}=eventEnvelope(p.event);if(event.readerId!==id||digest!==p.digest||pending.has(event.eventId)||acknowledged.has(event.eventId)||pending.size+acknowledged.size>=128)throw Error('Invalid checkpoint event');target.set(event.eventId,{...p,event});}
 }
 }
 function renewIfNeeded(){
  const now=clock();
  if(now>=credential.expires)throw Error('Expired; supervised reauthorization required');
  if(credential.expires-now<=60000)credential=lab.renew(id,credential.token);
 }
 return Object.freeze({
  enqueue(input,slot,signature){
   const {event,digest}=eventEnvelope(input);
   const prior=pending.get(event.eventId)||acknowledged.get(event.eventId);
   if(prior){if(prior.digest!==digest)throw Error('Conflicting event');return;}
   if(pending.size+acknowledged.size>=128)throw Error('Rehearsal history full');
   pending.set(event.eventId,{event,digest,slot,signature});
  },
  flush(){
   renewIfNeeded();
   for(const [key,p] of pending){
    const ack=lab.accept(id,credential.token,p.event,p.slot,p.signature);
    if(ack.eventId!==key||ack.digest!==p.digest||ack.status!=='SYNTHETIC_ACK'||ack.payrollCommitted!==false)throw Error('Invalid acknowledgement');
    acknowledged.set(key,p);pending.delete(key);
   }
  },
  checkpoint(){return {credential:{...credential},pending:[...pending.values()],acknowledged:[...acknowledged.values()]};},
  status(){return {pending:pending.size,acknowledged:acknowledged.size,expires:credential.expires};}
 });
}
