import {eventEnvelope} from './attendance-v90-event-envelope.js';
// Direct trusted in-process lab interface only. Not a network client.
export function createLabClient(lab,id,initial,clock=Date.now){
 let credential={...initial};const pending=new Map(),acknowledged=new Map();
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
  status(){return {pending:pending.size,acknowledged:acknowledged.size,expires:credential.expires};}
 });
}
