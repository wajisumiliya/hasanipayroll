import {verify} from 'node:crypto';
import {eventEnvelope} from './attendance-v90-event-envelope.js';
import {validateSyncScope} from './attendance-v90-sync-rehearsal.js';
// Isolated fixtures only; no network or payroll.
export function createSignedRehearsal(device,registry){
 const receipts=new Map();
 return Object.freeze({accept(input,slot,signature,now){
 const e=eventEnvelope(input);
 if(!/^TEST-00[12]$/.test(e.event.employeeId)||device.active!==true||!Number.isFinite(now)||!Number.isFinite(device.expires)||now>=device.expires)throw new Error('Authorization rejected');
 if(!Number.isSafeInteger(slot)||typeof signature!=='string'||signature.length>512)throw new Error('Invalid proof');
 if(!verify('sha256',Buffer.from(JSON.stringify(['HASANI-V90-SYNTHETIC',slot,e.digest])),device.publicKey,Buffer.from(signature,'base64')))throw new Error('Signature rejected');
 const receipt=validateSyncScope(input,{...device,slot},registry);
 const prior=receipts.get(receipt.eventId);
 if(prior){if(prior.digest!==receipt.digest)throw new Error('Conflicting replay');return prior;}
 if(receipts.size>=1024)throw new Error('Ledger full');
 receipts.set(receipt.eventId,receipt);return receipt;
 }});
}
