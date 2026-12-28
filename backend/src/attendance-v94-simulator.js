import {generateKeyPairSync,sign,randomUUID,createPrivateKey} from 'node:crypto';
import {eventEnvelope} from './attendance-v90-event-envelope.js';
import {createLabClient} from './attendance-v92-client-rehearsal.js';
// Synthetic terminal only; optional encrypted restart checkpoint.
export function createSimulator(control,terminal,clock=Date.now,vault=null,restore=false){
 if(!Number.isInteger(terminal)||terminal<1||terminal>12)throw Error('Invalid terminal');
 const suffix=String(terminal).padStart(2,'0'),id='LAB-'+suffix;
 const saved=restore?vault.load():null;
 if(saved&&(saved.id!==id||!control.snapshot().some(d=>d.id===id&&d.state==='REGISTERED')))throw Error('Invalid recovery');
 const pair=saved?null:generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const privateKey=saved?createPrivateKey(saved.privateKey):pair.privateKey;
 const credential=saved?saved.client.credential:control.register(id,terminal,pair.publicKey);
 const saveCheckpoint=checkpoint=>vault.save({id,privateKey:privateKey.export({type:'pkcs8',format:'pem'}),client:checkpoint});
 const client=createLabClient(control,id,credential,clock,saved?.client,vault?saveCheckpoint:null);
 const persist=()=>vault&&saveCheckpoint(client.checkpoint());
 if(!restore)persist();
 let failed=0;
 const report=()=>{const s=client.status();control.observe(id,'UNVERIFIED',s.pending,s.acknowledged,failed);return {...s,failed};};
 return Object.freeze({
 enroll(slot,employee,thumb){control.enroll(id,slot,employee,thumb);},
 capture(slot,employee,thumb,action){
  const {event,digest}=eventEnvelope({eventId:randomUUID(),readerId:id,branchId:'TEST-BRANCH-'+suffix,employeeId:employee,thumb,action,capturedAt:new Date(clock()).toISOString()});
  const signature=sign('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',id,slot,digest])),privateKey).toString('base64');
  client.enqueue(event,slot,signature);persist();return report();
 },
 synchronize(){try{client.flush();failed=0;}catch(e){failed=client.status().pending;persist();report();throw e;}persist();return report();},
 status:report
 });
}
