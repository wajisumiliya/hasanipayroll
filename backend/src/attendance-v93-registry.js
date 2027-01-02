import {createPublicKey,createHash,randomBytes,verify} from 'node:crypto';
import {eventEnvelope} from './attendance-v90-event-envelope.js';
// Single writer, trusted local administrator, synthetic identities only.
export function openRegistry(journal,clock=Date.now){
 const devices=new Map(),receipts=new Map();
 const hash=x=>createHash('sha256').update(x).digest('hex');
 function apply(r){
  if(r.op==='register')devices.set(r.id,{...r,bindings:new Map(),active:true});
  else if(r.op==='bind')devices.get(r.id).bindings.set(r.slot,{employee:r.employee,thumb:r.thumb});
  else if(r.op==='bindPair'){const d=devices.get(r.id);d.capacity=r.capacity;for(const b of r.bindings)d.bindings.set(b.slot,{employee:b.employee,thumb:b.thumb});}
  else if(r.op==='renew')Object.assign(devices.get(r.id),{tokenHash:r.tokenHash,expires:r.expires,priorHash:r.priorHash,priorExpires:r.priorExpires});
  else if(r.op==='revoke')devices.get(r.id).active=false;
  else if(r.op==='receipt')receipts.set(r.id+':'+r.receipt.eventId,r.receipt);
  else throw Error('Unknown journal operation');
 }
 for(const r of journal.load())apply(r);
 const commit=r=>{journal.append(r);apply(r);};
 const credential=()=>{const token=randomBytes(32).toString('hex');return {token,tokenHash:hash(token),expires:clock()+300000};};
 const auth=(id,token)=>{const d=devices.get(id);if(!d?.active||typeof token!=='string'||hash(token)!==d.tokenHash||clock()>=d.expires)throw Error('Unauthorized');return d;};
 return Object.freeze({
 register(id,terminal,key){
  if(!/^LAB-(0[1-9]|1[0-2])$/.test(id)||id!=='LAB-'+String(terminal).padStart(2,'0')||!Number.isInteger(terminal)||terminal<1||terminal>12||devices.has(id)||[...devices.values()].some(d=>d.terminal===terminal)||key?.type!=='public'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Invalid registration');
  const publicKey=key.export({type:'spki',format:'pem'});
  if([...devices.values()].some(d=>d.key===publicKey))throw Error('Signing key already assigned');
  const {token,tokenHash,expires}=credential();commit({op:'register',id,terminal,key:publicKey,tokenHash,expires});return {token,expires};
 },
 bind(id,slot,employee,thumb){
  const d=devices.get(id);if(!d?.active||!Number.isInteger(slot)||slot<0||slot>1023||!/^TEST-00[12]$/.test(employee)||!['RIGHT_THUMB','LEFT_THUMB'].includes(thumb)||d.bindings.has(slot)||[...d.bindings.values()].some(b=>b.employee===employee&&b.thumb===thumb))throw Error('Invalid binding');
  commit({op:'bind',id,slot,employee,thumb});
 },
 // Atomic dual-thumb mapping; only the final four slots are reserved by Android.
 bindPair(id,capacity,employee){
  const d=devices.get(id);
  if(!d?.active||!Number.isInteger(capacity)||capacity<4||capacity>1024||!/^TEST-00[12]$/.test(employee))throw Error('Invalid pair');
  const right=capacity-4+(Number(employee.at(-1))-1)*2;
  const bindings=[{slot:right,employee,thumb:'RIGHT_THUMB'},{slot:right+1,employee,thumb:'LEFT_THUMB'}];
  if(d.capacity!==undefined&&d.capacity!==capacity)throw Error('Reader capacity changed');
  if(bindings.every(b=>d.bindings.get(b.slot)?.employee===employee&&d.bindings.get(b.slot)?.thumb===b.thumb))return bindings;
  if(bindings.some(b=>d.bindings.has(b.slot)||[...d.bindings.values()].some(x=>x.employee===employee&&x.thumb===b.thumb)))throw Error('Conflicting pair');
  commit({op:'bindPair',id,capacity,bindings});return bindings;
 },
 // Key-bound offline recovery: possession of an expired token alone is insufficient.
 resume(id,token,nextToken,signature){
  const d=devices.get(id),now=clock();
  if(!d?.active||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||typeof nextToken!=='string'||!/^[a-f0-9]{64}$/.test(nextToken)||token===nextToken||typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(JSON.stringify(['HASANI-V100-RESUME',id,token,nextToken])),createPublicKey(d.key),Buffer.from(signature,'base64')))throw Error('Invalid recovery proof');
  const limit=30*86400000;
  if(hash(token)===d.priorHash&&hash(nextToken)===d.tokenHash&&now<d.priorExpires+limit)return {token:nextToken,expires:d.expires};
  if(hash(token)!==d.tokenHash||now>=d.expires+limit)throw Error('Recovery credential expired');
  const expires=now+300000;
  commit({op:'renew',id,tokenHash:hash(nextToken),expires,priorHash:d.tokenHash,priorExpires:d.expires});
  return {token:nextToken,expires};
 },
 authenticate(id,token){auth(id,token);return true;},
 renew(id,token,nextToken){
  if(nextToken!==undefined&&(typeof nextToken!=='string'||!/^[a-f0-9]{64}$/.test(nextToken)||nextToken===token))throw Error('Invalid renewal intent');
  const d=devices.get(id);
  if(nextToken!==undefined&&d?.active&&typeof token==='string'&&hash(token)===d.priorHash&&hash(nextToken)===d.tokenHash&&clock()<d.priorExpires&&clock()<d.expires)return {token:nextToken,expires:d.expires};
  const current=auth(id,token);
  const c=nextToken===undefined?credential():{token:nextToken,tokenHash:hash(nextToken),expires:clock()+300000};
  commit({op:'renew',id,tokenHash:c.tokenHash,expires:c.expires,...(nextToken===undefined?{}:{priorHash:current.tokenHash,priorExpires:current.expires})});
  return {token:c.token,expires:c.expires};
 },
 revoke(id){if(!devices.get(id)?.active)throw Error('Unknown device');commit({op:'revoke',id});},
 accept(id,token,input,slot,signature){
  const d=auth(id,token),{event,digest}=eventEnvelope(input),b=d.bindings.get(slot);
  if(!b||event.readerId!==id||event.branchId!=='TEST-BRANCH-'+String(d.terminal).padStart(2,'0')||event.employeeId!==b.employee||event.thumb!==b.thumb||typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',id,slot,digest])),createPublicKey(d.key),Buffer.from(signature,'base64')))throw Error('Invalid proof');
  const prior=receipts.get(id+':'+event.eventId);if(prior){if(prior.digest!==digest)throw Error('Conflicting replay');return {...prior};}
  const receipt={eventId:event.eventId,digest,status:'SYNTHETIC_ACK',payrollCommitted:false};commit({op:'receipt',id,receipt,event});return {...receipt};
 },
 dashboard(){return Array.from({length:12},(_,i)=>{const d=[...devices.values()].find(d=>d.terminal===i+1);return {terminal:i+1,id:d?.id??null,state:d?(d.active?'REGISTERED':'REVOKED'):'UNASSIGNED',bindings:d?.bindings.size??0};});}
 });
}
