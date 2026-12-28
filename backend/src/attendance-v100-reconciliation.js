import {eventEnvelope} from './attendance-v90-event-envelope.js';
// No wage calculation or payroll writes. Review accepted synthetic attendance only.
const dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'});
export function reconcileSynthetic(journal){
 const groups=new Map(),seen=new Set();let legacyReceipts=0;
 for(const row of journal.load()){
  if(row.op!=='receipt')continue;
  if(!row.event){legacyReceipts++;continue;}
  const {event:e,digest}=eventEnvelope(row.event);
  if(row.receipt?.status!=='SYNTHETIC_ACK'||row.receipt.payrollCommitted!==false||digest!==row.receipt.digest||e.eventId!==row.receipt.eventId||row.id!==e.readerId||!/^LAB-(0[1-9]|1[0-2])$/.test(e.readerId)||e.branchId!=='TEST-BRANCH-'+e.readerId.slice(4)||!/^TEST-00[12]$/.test(e.employeeId))throw Error('Invalid synthetic receipt history');
  const id=e.readerId+':'+e.eventId;if(seen.has(id))throw Error('Duplicate stored receipt');seen.add(id);
  const day=dayFmt.format(new Date(e.capturedAt)),k=[e.branchId,e.employeeId,day].join('|');
  if(!groups.has(k))groups.set(k,{branch:e.branchId,employee:e.employeeId,day,events:[]});
  groups.get(k).events.push(e);
 }
 const rows=[...groups.values()].map(g=>{
  const flags=new Set();let start=null,end=null,open=null,breakMs=0,completed=0,prior=-Infinity;
  const events=g.events.sort((a,b)=>Date.parse(a.capturedAt)-Date.parse(b.capturedAt)||a.eventId.localeCompare(b.eventId));
  for(const e of events){
   const t=Date.parse(e.capturedAt);
   if(t-prior<30000)flags.add('REPEAT_REVIEW');prior=t;
   if(e.action==='MAIN IN'){if(start!==null||end!==null)flags.add('MAIN_SEQUENCE');else start=t;}
   else if(e.action==='MAIN OUT'){if(start===null||end!==null||open!==null)flags.add('MAIN_SEQUENCE');else end=t;}
   else{
    const [kind,direction]=e.action.split(' ');
    if(start===null||end!==null){flags.add('BREAK_OUTSIDE_MAIN');continue;}
    if(direction==='IN'){
     if(open!==null||kind!==['MORNING','AFTERNOON','EVENING'][completed])flags.add('BREAK_SEQUENCE');else open={kind,t};
    }else if(open?.kind!==kind){flags.add('BREAK_SEQUENCE');}
    else {breakMs+=t-open.t;completed++;open=null;}
   }
  }
  if(start===null||end===null)flags.add('INCOMPLETE_MAIN');
  if(open)flags.add('OPEN_BREAK');
  if(breakMs>5400000)flags.add('BREAK_OVER_ENTITLEMENT');
  return {branch:g.branch,employee:g.employee,day:g.day,eventCount:events.length,mainIn:start===null?null:new Date(start).toISOString(),mainOut:end===null?null:new Date(end).toISOString(),completedBreaks:completed,breakMinutes:Math.floor(breakMs/60000),remainingBreakMinutes:Math.max(0,90-Math.ceil(breakMs/60000)),netMinutes:flags.size||start===null||end===null?null:Math.max(0,Math.floor((end-start-breakMs)/60000)),flags:[...flags],payrollCommitted:false};
 });
 return {syntheticOnly:true,payrollCommitted:false,legacyReceipts,rows};
}
