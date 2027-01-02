// Rehearsal state machine only. Caller must authenticate administrator and reader.
// Match evidence is simulated here; never expose this as a production authorization API.
export function createEnrollmentSession(plan){
 if(!Array.isArray(plan)||plan.length!==2)throw new Error('Two thumbs required');
 const [right,left]=plan.map(r=>Object.freeze({...r}));
 if(right.thumb!=='RIGHT_THUMB'||left.thumb!=='LEFT_THUMB'||right.active!==false||left.active!==false||!right.employeeId||!right.readerId||!right.branchId||right.employeeId!==left.employeeId||right.readerId!==left.readerId||right.branchId!==left.branchId||!Number.isSafeInteger(right.slot)||!Number.isSafeInteger(left.slot)||right.slot<0||left.slot<0||right.slot===left.slot)throw new Error('Invalid enrollment plan');
 let stage=0, cancelled=false;
 const steps=['STORE_RIGHT','VERIFY_RIGHT','STORE_LEFT','VERIFY_LEFT'];
 return Object.freeze({
  status(){return cancelled?'CANCELLED':steps[stage]??'READY_FOR_REVIEW';},
  advance(evidence){
   if(cancelled||stage>=steps.length)return false;
   const expected=stage<2?right:left;
   if(!evidence||evidence.operation!==steps[stage]||evidence.readerId!==expected.readerId||evidence.slot!==expected.slot||evidence.success!==true)return false;
   stage++;return true;
  },
  cancel(){cancelled=true;},
  review(){return !cancelled&&stage===4?[right,left]:null;}
 });
}
