import {generateKeyPairSync,sign,randomUUID} from 'node:crypto';
import {eventEnvelope} from './attendance-v90-event-envelope.js';
import {createLabClient} from './attendance-v92-client-rehearsal.js';
// In-memory test terminal only. Restart requires a new supervised simulator session.
export function createSimulator(control,terminal,clock=Date.now){
 if(!Number.isInteger(terminal)||terminal<1||terminal>12)throw Error('Invalid terminal');
 const suffix=String(terminal).padStart(2,'0'),id='LAB-'+suffix;
 const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const credential=control.register(id,terminal,publicKey);
 const client=createLabClient(control,id,credential,clock);
 let failed=0;
 const report=()=>{const s=client.status();control.observe(id,'UNVERIFIED',s.pending,s.acknowledged,failed);return {...s,failed};};
 return Object.freeze({
 enroll(slot,employee,thumb){control.enroll(id,slot,employee,thumb);},
 capture(slot,employee,thumb,action){
  const {event,digest}=eventEnvelope({eventId:randomUUID(),readerId:id,branchId:'TEST-BRANCH-'+suffix,employeeId:employee,thumb,action,capturedAt:new Date(clock()).toISOString()});
  const signature=sign('sha256',Buffer.from(JSON.stringify(['HASANI-V92-LAB',id,slot,digest])),privateKey).toString('base64');
  client.enqueue(event,slot,signature);return report();
 },
 synchronize(){try{client.flush();failed=0;}catch(e){failed=client.status().pending;report();throw e;}return report();},
 status:report
 });
}
