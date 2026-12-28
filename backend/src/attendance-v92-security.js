import {randomBytes,createHash,verify} from 'node:crypto';
import {eventEnvelope} from './attendance-v90-event-envelope.js';
// In-memory synthetic rehearsal only. No routes, real identities, or payroll writes.
export function createSecurityLab(clock=Date.now,auditStore=null){
 const devices=new Map(),slots=new Map(),receipts=new Map(),audit=auditStore?auditStore.load():[];
 const hash=t=>createHash('sha256').update(t).digest('hex');
 const record=(type,id,detail)=>{if(audit.length>=4096)throw Error('Audit full');const entry={type,id,detail,at:clock()};if(auditStore)auditStore.save([...audit,entry]);audit.push(entry);};
 const issue=d=>{const token=randomBytes(32).toString('hex');d.token=hash(token);d.expires=clock()+300000;return {token,expires:d.expires};};
 const auth=(id,token)=>{const d=devices.get(id);if(!d||!d.active||typeof token!=='string'||hash(token)!==d.token||clock()>=d.expires)throw Error('Unauthorized');return d;};
 return Object.freeze({
  register(id,slot,key){
   if(!/^LAB-[0-9]{2}$/.test(id)||!Number.isInteger(slot)||slot<1||slot>12||devices.has(id)||slots.has(slot)||key?.asymmetricKeyType!=='ec'||key.type!=='public'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Invalid device');
   record('REGISTER',id,slot);const d={id,slot,key,active:true,health:null,bindings:new Map()};devices.set(id,d);slots.set(slot,id);return issue(d);
  },
  bind(id,employee,thumb,slot){
   const d=devices.get(id);if(!d?.active||!/^TEST-00[12]$/.test(employee)||!['RIGHT_THUMB','LEFT_THUMB'].includes(thumb)||!Number.isInteger(slot)||slot<0||slot>1023||d.bindings.has(slot)||[...d.bindings.values()].some(b=>b.employee===employee&&b.thumb===thumb))throw Error('Invalid binding');
   record('BIND',id,{employee,thumb,slot});d.bindings.set(slot,{employee,thumb});
  },
  renew(id,token){const d=auth(id,token);record('RENEW',id,null);return issue(d);},
  revoke(id){const d=devices.get(id);if(!d?.active)throw Error('Unknown device');record('REVOKE',id,null);d.active=false;d.token=null;},
  accept(id,token,input,slot,signature){
   const d=auth(id,token),{event,digest}=eventEnvelope(input),b=d.bindings.get(slot);
   if(!b||event.readerId!==id||event.branchId!=='TEST-BRANCH-'+String(d.slot).padStart(2,'0')||event.employeeId!==b.employee||event.thumb!==b.thumb||typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',id,slot,digest])),d.key,Buffer.from(signature,'base64')))throw Error('Invalid event proof');
   const k=id+':'+event.eventId,prior=receipts.get(k);
   if(prior){if(prior.digest!==digest)throw Error('Conflicting replay');return {...prior};}
   if(receipts.size>=1024)throw Error('Receipt ledger full');
   record('ACCEPT',id,event.eventId);const receipt={eventId:event.eventId,digest,status:'SYNTHETIC_ACK',payrollCommitted:false};receipts.set(k,receipt);return {...receipt};
  },
  health(id,token,scanner,queued){const d=auth(id,token);if(!['VERIFIED','UNVERIFIED','DISCONNECTED'].includes(scanner)||!Number.isInteger(queued)||queued<0||queued>128)throw Error('Invalid health');d.health={scanner,queued,at:clock()};},
  dashboard(){return Array.from({length:12},(_,i)=>{const d=devices.get(slots.get(i+1));return d?{slot:i+1,id:d.id,state:!d.active?'REVOKED':d.health&&clock()-d.health.at<=60000?'RECENT_REPORT':'OFFLINE_OR_UNKNOWN',health:d.health&&{...d.health}}:{slot:i+1,state:'UNASSIGNED'};});},
  audit(){return JSON.parse(JSON.stringify(audit));}
 });
}
