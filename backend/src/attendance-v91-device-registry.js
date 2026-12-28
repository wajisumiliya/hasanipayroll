// In-memory rehearsal only; never mount as a production endpoint.
export function createSyntheticFleet(){
 const devices=new Map(),slots=new Map();
 return Object.freeze({
 register(id,terminal){
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!Number.isInteger(terminal)||terminal<1||terminal>12)throw new Error('Invalid synthetic assignment');
  id=id.toLowerCase();
  if(slots.has(terminal)&&slots.get(terminal)!==id)throw new Error('Terminal occupied');
  if(devices.has(id)&&devices.get(id).terminal!==terminal)throw new Error('Device already assigned');
  if(!devices.has(id)){slots.set(terminal,id);devices.set(id,{id,terminal,branch:'TEST-BRANCH-'+String(terminal).padStart(2,'0'),health:null});}
  return {...devices.get(id),health:devices.get(id).health&&{...devices.get(id).health}};
 },
 report(id,{scanner,queued,at}){
  const d=devices.get(id);
  if(!d||!['UNVERIFIED','VERIFIED','DISCONNECTED'].includes(scanner)||!Number.isInteger(queued)||queued<0||queued>128||!Number.isSafeInteger(at)||at<=0||d.health&&at<=d.health.at)throw new Error('Invalid health report');
  d.health={scanner,queued,at};
 },
 snapshot(now){
  if(!Number.isSafeInteger(now)||now<=0)throw new Error('Invalid clock');
  return Array.from({length:12},(_,i)=>{const d=devices.get(slots.get(i+1));return d?{...d,health:d.health&&{...d.health},state:d.health&&now>=d.health.at&&now-d.health.at<=60000?'RECENT_REPORT':'OFFLINE_OR_UNKNOWN'}:{terminal:i+1,state:'UNASSIGNED'};});
 }
 });
}
