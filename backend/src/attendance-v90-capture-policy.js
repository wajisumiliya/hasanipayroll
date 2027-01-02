import {classifyVerifiedDualThumbV7} from './attendance-dual-thumb-policy.js';
// Rehearsal only. No HTTP route or payroll writes. Not an authentication mechanism.
// A production caller must independently authenticate device, match and enrollment.
export function createCapturePolicy(registry){
 const last=new Map();
 return Object.freeze({
  preview({slot,now,row,stamp,canCreate,roster,fallback=null}){
   const identity=registry.lookup(slot);
   if(!identity||!Number.isSafeInteger(now)||now<0)return {action:null,message:'Invalid capture'};
   const prior=last.get(identity.employeeId);
   if(prior!==undefined&&(now<prior||now-prior<30000))return {action:null,message:'Repeat capture'};
   const plan=classifyVerifiedDualThumbV7(identity.thumb,row,stamp,canCreate,roster,fallback);
   if(!plan.action)return plan;
   return {...plan,employeeId:identity.employeeId};
  },
  // Invoke only after durable acceptance, never on a failed preview.
  accepted(slot,now){
   const identity=registry.lookup(slot);
   if(!identity||!Number.isSafeInteger(now)||now<0)return false;
   const prior=last.get(identity.employeeId);
   if(prior!==undefined&&(now<prior||now-prior<30000))return false;
   last.set(identity.employeeId,now);return true;
  }
 });
}
