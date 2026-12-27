/**
 * V4.4 isolated classification foundation. NOT a matcher, credential or HTTP route.
 * Invoke only after server-authorized enrollment, trusted SDK match and branch-scoped
 * identity verification; never accept a caller-supplied thumb/employee as identity.
 * Keep the existing pilot and production attendance paths untouched.
 */
import { automaticPunch, intentPunch } from './attendance-pilot.js';

const fail=message=>({action:null,message});
export function classifyDualThumb(verifiedThumb,row,stamp,canCreate,roster,fallback=null){
 if(verifiedThumb!=='RIGHT_THUMB'&&verifiedThumb!=='LEFT_THUMB')return fail('Unknown thumb. No punch recorded.');
 // Use identical server-authoritative times, shift rules, ordering, locks,
 // same-employee repeat guard and explicit branch fallback as V4.3.
 const plan=automaticPunch(row,stamp,canCreate,false,roster,fallback);
 if(!plan.action)return plan;
 const main=plan.action==='MAIN IN'||plan.action==='MAIN OUT';
 if(verifiedThumb==='RIGHT_THUMB'&&!main)return fail('MAIN not eligible now. Use the registered left thumb for an eligible break.');
 if(verifiedThumb==='LEFT_THUMB'&&main)return fail('BREAK not eligible now. Use the registered right thumb for eligible MAIN attendance.');
 return plan;
}


// V7 rehearsal-only classifier. Production must verify a reader-bound enrollment
// and authenticated match before using this pure function. No public route.
export function classifyVerifiedDualThumbV7(verifiedThumb,row,stamp,canCreate,roster,fallback=null){
 if(verifiedThumb!=='RIGHT_THUMB'&&verifiedThumb!=='LEFT_THUMB')return fail('Unknown thumb. No punch recorded.');
 return intentPunch(row,stamp,canCreate,false,roster,verifiedThumb==='RIGHT_THUMB'?'MAIN':'BREAK',fallback);
}
