import {openRegistry} from './attendance-v93-registry.js';
// Local trusted rehearsal only. No HTTP routes, real employees or payroll.
export function openControlCentre(journal,clock=Date.now){
 const registry=openRegistry(journal,clock),health=new Map();
 return Object.freeze({
 register:(...args)=>registry.register(...args),
 enroll:(...args)=>registry.bind(...args),
 revoke:id=>registry.revoke(id),
 renew:(...args)=>registry.renew(...args),
 accept:(...args)=>registry.accept(...args),
 // Health is a local simulator observation, not authenticated remote telemetry.
 observe(id,scanner,pending,acknowledged,failed){
  if(!registry.dashboard().some(d=>d.id===id&&d.state==='REGISTERED')||!['VERIFIED','UNVERIFIED','DISCONNECTED'].includes(scanner)||![pending,acknowledged,failed].every(n=>Number.isInteger(n)&&n>=0&&n<=128)||pending+acknowledged>128||failed>pending)throw Error('Invalid synthetic observation');
  health.set(id,{scanner,pending,acknowledged,failed,at:clock()});
 },
 snapshot(){
  return registry.dashboard().map(d=>{
   const h=d.state==='REGISTERED'?health.get(d.id):null,age=h?clock()-h.at:null;
   const online=age!==null&&age>=0&&age<=60000;
   const alerts=d.state!=='REGISTERED'?[]:[...(!online?['OFFLINE_OR_UNKNOWN']:[]),...(h?.scanner==='DISCONNECTED'?['SCANNER_DISCONNECTED']:[]),...(h?.pending?['PENDING_EVENTS']:[]),...(h?.failed?['FAILED_EVENTS']:[])];
   return {...d,online,health:h?{...h}:null,alerts};
  });
 },
 audit(query=''){
  if(typeof query!=='string'||query.length>128)throw Error('Invalid search');
  return journal.load().map((r,i)=>({sequence:i+1,operation:r.op,device:r.id})).filter(r=>[r.operation,r.device].some(v=>typeof v==='string'&&v.toLowerCase().includes(query.toLowerCase())));
 }
 });
}
