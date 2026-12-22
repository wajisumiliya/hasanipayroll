// Read-only operational audit. This deliberately does not reproduce payroll salary rules.
const fail=(status,message)=>Object.assign(new Error(message),{status});
const norm=v=>String(v??'').trim().toUpperCase();
const present=v=>v!=null&&String(v).trim()!==''&&String(v).trim()!=='-';
const sec=v=>{const m=/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/.exec(String(v??'').trim());return m?+m[1]*3600 + +m[2]*60 + +(m[3]??0):null;};
const mins=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=1440?Number(v):null;
const pairs=[['check_in','check_out'],['morning_in','morning_out'],['afternoon_in','afternoon_out'],['overtime_in','overtime_out']];
const allFields=[...pairs.flat(),'evening_in','evening_out'];
const off=new Set(['OFF','MC','PL','AL','EL','PH-OFF','UL','UL-UNPAID','UNPAID','UNPAID LEAVE']);
const special=new Set(['PH','PH-SPL','PH-GUNTI','PH-GANTI']);
const working=new Set(['PRESENT','LATE','EARLY OUT','LATE + EARLY OUT']);
const key=(...v)=>JSON.stringify(v.map(String));
function groups(rows,fn){const out=new Map();for(const r of rows){const k=fn(r);if(!out.has(k))out.set(k,[]);out.get(k).push(r);}return out;}
export function reconciliationPeriod(period,today){
 if(typeof period!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)||period>today.slice(0,7))throw fail(400,'Choose a current or previous month.');
 const [year,month]=period.split('-').map(Number),last=new Date(Date.UTC(year,month,0)).getUTCDate(),start=period+'-01',end=period+'-'+last;
 const dates=Array.from({length:last},(_,i)=>period+'-'+String(i+1).padStart(2,'0')).filter(d=>d<today);
 return {period,start,end,year,month,dates,complete:end<today};
}
const payrollEligible=r=>r.is_submitted===true||r.ot_authorized===true||r.approved_ot_minutes!=null||r.is_public_holiday===true||r.is_unpaid===true||['UL-UNPAID','UL','UNPAID','UNPAID LEAVE'].includes(norm(r.status));
export function auditDay(records,rosters,date,branch){
 const result={date,status:null,submitted:false,payrollEligible:false,punches:null,plannedMinutes:null,rawNetMinutes:null,savedNetMinutes:null,varianceMinutes:null,lateMinutes:null,earlyMinutes:null,breakMinutes:null,overbreakMinutes:null,flags:[]};
 const flags=result.flags;
 if(records.length!==1){flags.push(records.length?'DUPLICATE_ATTENDANCE':'MISSING_RECORD');return result;}
 const r=records[0],status=norm(r.status),any=allFields.some(f=>present(r[f]));
 result.status=r.status;result.submitted=r.is_submitted===true;result.payrollEligible=payrollEligible(r);
 result.punches=Object.fromEntries(allFields.map(f=>[f,r[f]??null]));result.savedNetMinutes=mins(r.net_working_minutes);
 if(String(r.branch_id)!==String(branch))flags.push('BRANCH_MISMATCH');
 if(!result.submitted)flags.push('UNSUBMITTED');
 if(rosters.length>1)flags.push('DUPLICATE_ROSTER');
 const roster=rosters.length===1?rosters[0]:null;
 const s=sec(roster?.shift_start),e=sec(roster?.shift_end),allowance=mins(roster?.break_minutes);
 const nonworking=off.has(status)||r.is_unpaid===true;
 const specialDay=special.has(status)||r.is_public_holiday===true;
 const rosterOff=roster?.assignment_type&&norm(roster.assignment_type)!=='SHIFT';
 if(specialDay)flags.push('SPECIAL_DAY_REVIEW');
 if(nonworking||status==='ABSENT'||rosterOff){
  if(any||result.savedNetMinutes>0)flags.push('STATUS_PUNCH_CONFLICT');
  if(working.has(status)&&rosterOff)flags.push('STATUS_ROSTER_CONFLICT');
  return result;
 }
 if(!working.has(status)&&!specialDay)flags.push('UNKNOWN_STATUS');
 if(roster&&s!==null&&e!==null&&e>s&&allowance!==null&&allowance*60<=e-s){result.plannedMinutes=(e-s)/60-allowance;}
 else flags.push('SHIFT_REVIEW');
 if(present(r.evening_in)||present(r.evening_out))flags.push('LEGACY_BREAK_REVIEW');
 const invalid=allFields.some(f=>present(r[f])&&sec(r[f])===null);
 if(invalid)flags.push('INVALID_PUNCH');
 const a=sec(r.check_in),z=sec(r.check_out);let broken=invalid||flags.includes('LEGACY_BREAK_REVIEW');
 if(a===null||z===null){flags.push('MISSING_MAIN');broken=true;}else if(z<=a){flags.push('MAIN_ORDER_REVIEW');broken=true;}
 const intervals=[];
 for(const [f,g] of pairs.slice(1)){
  const x=sec(r[f]),y=sec(r[g]);
  if(x===null&&y===null)continue;
  if(x===null||y===null){flags.push('INCOMPLETE_BREAK');broken=true;continue;}
  if(a===null||z===null||x<a||y>z||y<x){flags.push('BREAK_ORDER_REVIEW');broken=true;continue;}
  intervals.push([x,y]);
 }
 intervals.sort((a,b)=>a[0]-b[0]);if(intervals.some((x,i)=>i>0&&x[0]<intervals[i-1][1])){flags.push('OVERLAPPING_BREAKS');broken=true;}
 if(!broken){
  result.breakMinutes=intervals.reduce((sum,[x,y])=>sum+(y-x),0)/60;
  result.rawNetMinutes=(z-a)/60-result.breakMinutes;
  if(result.plannedMinutes!==null){
   result.lateMinutes=Math.max(0,(a-s)/60);result.earlyMinutes=Math.max(0,(e-z)/60);result.overbreakMinutes=Math.max(0,result.breakMinutes-allowance);
   if(result.lateMinutes>0)flags.push('LATE_ARRIVAL');if(result.earlyMinutes>0)flags.push('EARLY_DEPARTURE');if(result.overbreakMinutes>0)flags.push('OVERBREAK');if(result.rawNetMinutes<result.plannedMinutes)flags.push('NET_SHORT');
  }
  if(result.submitted&&result.savedNetMinutes!==null){
   result.varianceMinutes=Math.round((result.rawNetMinutes-result.savedNetMinutes)*100)/100;
   if(Math.abs(result.varianceMinutes)>1)flags.push('NET_VARIANCE');
  }else if(result.submitted)flags.push('SAVED_NET_UNKNOWN');
 }
 result.flags=[...new Set(flags)];return result;
}
const blockers=new Set(['MISSING_RECORD','DUPLICATE_ATTENDANCE','BRANCH_MISMATCH','UNSUBMITTED','DUPLICATE_ROSTER','STATUS_PUNCH_CONFLICT','STATUS_ROSTER_CONFLICT','UNKNOWN_STATUS','SHIFT_REVIEW','LEGACY_BREAK_REVIEW','INVALID_PUNCH','MISSING_MAIN','MAIN_ORDER_REVIEW','INCOMPLETE_BREAK','BREAK_ORDER_REVIEW','OVERLAPPING_BREAKS','NET_VARIANCE','SAVED_NET_UNKNOWN','SPECIAL_DAY_REVIEW']);
const numberOrNull=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
export const RECON_METRICS=['all','review','missing','unsubmitted','variance','payrollMissing','payrollChanged','ready'];
export function matchesReconciliation(p,metric){switch(metric){case 'all':return true;case 'review':return p.reviewDays>0||p.payrollChanged||p.payrollStatus==='DUPLICATE'||p.joiningUnknown;case 'missing':return p.missingDays>0;case 'unsubmitted':return p.unsubmittedDays>0;case 'variance':return p.varianceDays>0;case 'payrollMissing':return p.payrollStatus==='NOT_CREATED';case 'payrollChanged':return p.payrollChanged;case 'ready':return p.closing==='REVIEW_CLEAR';default:return false;}}
export function buildReconciliation({period,branches,employees,attendance,daily,weekly,payroll}){
 const bm=new Map(branches.map(b=>[String(b.id),b.name]));
 const aa=groups(attendance,r=>key(r.employee_id,r.date)),dd=groups(daily,r=>key(r.employee_id,r.date)),ww=groups(weekly,r=>key(r.employee_id,r.week_number)),pp=groups(payroll,r=>key(r.employee_id));
 const people=[];
 for(const e of employees){
  const branch=String(e.branch_id);if(!bm.has(branch))continue;
  const joining=typeof e.joining_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.joining_date)?e.joining_date:null;
  const dates=period.dates.filter(d=>!joining||d>=joining);if(!dates.length)continue;
  const pr=pp.get(key(e.employee_id))||[],saved=pr.length===1?pr[0]:null;
  const days=dates.map(date=>{
   const records=aa.get(key(e.employee_id,date))||[],d=dd.get(key(e.employee_id,date))||[],w=ww.get(key(e.employee_id,Math.floor((Number(date.slice(8))-1)/7)+1))||[];
   const rosters=(d.length?d:w).filter(r=>String(r.branch_id)===branch);
   const row=auditDay(records,rosters,date,branch);
   if((d.length?d:w).length!==rosters.length&&!row.flags.includes('BRANCH_MISMATCH'))row.flags.push('BRANCH_MISMATCH');
   return row;
  });
  const count=flag=>days.filter(d=>d.flags.includes(flag)).length;
  const payrollChanged=!!saved&&dates.some(date=>(aa.get(key(e.employee_id,date))||[]).some(r=>Number.isFinite(Date.parse(r.updated_at))&&Number.isFinite(Date.parse(saved.updated_at))&&Date.parse(r.updated_at)>Date.parse(saved.updated_at)));
  const reviewDays=days.filter(d=>d.flags.some(f=>blockers.has(f))).length;
  const closing=!period.complete?'MONTH_OPEN':reviewDays||!joining||payrollChanged||pr.length>1?'NEEDS_REVIEW':'REVIEW_CLEAR';
  people.push({employeeId:e.employee_id,name:e.name,branchId:branch,branchName:bm.get(branch),joiningUnknown:!joining,expectedDays:days.length,submittedDays:days.filter(d=>d.submitted).length,payrollEligibleDays:days.filter(d=>d.payrollEligible).length,reviewDays,missingDays:count('MISSING_RECORD')+count('DUPLICATE_ATTENDANCE'),unsubmittedDays:count('UNSUBMITTED'),varianceDays:count('NET_VARIANCE'),lateDays:count('LATE_ARRIVAL'),earlyDays:count('EARLY_DEPARTURE'),overbreakDays:count('OVERBREAK'),shortDays:count('NET_SHORT'),payrollStatus:pr.length>1?'DUPLICATE':saved?saved.is_published?'PUBLISHED':'SAVED':'NOT_CREATED',payrollChanged,closing,savedPayroll:saved?{lateDeduction:numberOrNull(saved.late_deduction),unpaidDeduction:numberOrNull(saved.unpaid_deduction),overtime:numberOrNull(saved.overtime),publicHoliday:numberOrNull(saved.cuti_umum)}:null,days});
 }
 return {period:period.period,through:period.dates.at(-1)??null,complete:period.complete,people,branches};
}
export function filterReconciliation(report,query={}){
 const branch=query.branch??'',search=query.search??'',metric=query.metric??'all';
 if(typeof branch!=='string'||branch.length>100||typeof search!=='string'||search.length>150||!RECON_METRICS.includes(metric))throw fail(400,'Invalid reconciliation filter.');
 const cohort=report.people.filter(p=>(!branch||p.branchId===branch)&&(!search.trim()||(p.name+' '+p.employeeId).toLowerCase().includes(search.trim().toLowerCase())));
 const counts=list=>Object.fromEntries(RECON_METRICS.map(m=>[m,list.filter(p=>matchesReconciliation(p,m)).length]));
 return {...report,branch,search,metric,people:cohort.filter(p=>matchesReconciliation(p,metric)),totals:counts(cohort),branches:report.branches.filter(b=>!branch||String(b.id)===branch).map(b=>({id:String(b.id),name:b.name,...counts(cohort.filter(p=>p.branchId===String(b.id)))}))};
}
export async function readReconciliation(pool,query,stamp){
 const period=reconciliationPeriod(query?.period,stamp.date);
 // Fetch only necessary data; payroll identifiers and protected bank/salary fields are not selected.
 const [branches,employees,attendance,daily,weekly,payroll]=await Promise.all([
  pool.query('SELECT id,name FROM public.branches WHERE is_active=true ORDER BY name'),
  pool.query('SELECT employee_id,name,branch_id,joining_date::text AS joining_date FROM public.employees WHERE is_active=true ORDER BY name'),
  pool.query('SELECT attendance_date::text AS date,employee_id,branch_id,status,is_submitted,is_public_holiday,is_unpaid,check_in,check_out,morning_in,morning_out,afternoon_in,afternoon_out,overtime_in,overtime_out,evening_in,evening_out,net_working_minutes,ot_authorized,approved_ot_minutes,updated_at FROM public.attendance WHERE attendance_date >= $1::date AND attendance_date <= $2::date AND attendance_date < $3::date',[period.start,period.end,stamp.date]),
  pool.query('SELECT roster_date::text AS date,employee_id,branch_id,shift_start,shift_end,break_minutes,assignment_type FROM public.daily_rosters WHERE roster_date >= $1::date AND roster_date <= $2::date AND roster_date < $3::date',[period.start,period.end,stamp.date]),
  pool.query('SELECT employee_id,branch_id,week_number,shift_start,shift_end,break_minutes FROM public.monthly_rosters WHERE roster_year=$1 AND roster_month=$2',[period.year,period.month]),
  pool.query('SELECT employee_id,is_published,updated_at,late_deduction,unpaid_deduction,overtime,cuti_umum FROM public.payroll WHERE period=$1::date',[period.start])
 ]);
 return filterReconciliation(buildReconciliation({period,branches:branches.rows,employees:employees.rows,attendance:attendance.rows,daily:daily.rows,weekly:weekly.rows,payroll:payroll.rows}),query);
}
export function writeReconciliationWorkbook(book,report){
 const add=(name,headers,rows)=>{const ws=book.addWorksheet(name);ws.addRow(headers);ws.addRows(rows);ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173756'}};ws.views=[{state:'frozen',ySplit:1}];headers.forEach((h,i)=>{ws.getColumn(i+1).width=Math.min(42,Math.max(16,h.length+4));});};
 add('Notes',['Field','Value'],[['Period',report.period],['Through (MYT)',report.through??'No completed dates'],['Branch',report.branch||'All'],['Search',report.search||'All'],['Metric',report.metric],['Scope','Current active employees/current active branches; historical transfers and inactive staff not fully represented.'],['Review clear','Operational checks only; not approval, lock, payroll calculation or payment authorization.'],['Variance','Raw completed punch net minus stored submitted attendance net; >1 min flagged, legitimate payroll adjustments possible.'],['Payroll changed','Attendance updated after saved payroll timestamp; investigate, not proof of incorrect pay.'],['Amounts','Saved payroll values (MYR), not recalculated. Payroll missing can be normal before generation.']]);
 add('Branches',['Branch',...RECON_METRICS],report.branches.map(b=>[String(b.name),...RECON_METRICS.map(k=>b[k])]));
 add('Employees',['ID','Name','Branch','Expected days','Submitted days','Payroll input candidates','Review days','Missing or duplicate days','Unsubmitted days','Variance days','Late days','Early days','Overbreak days','Short days','Payroll status','Attendance newer','Closing readiness','Saved late deduction RM','Saved unpaid deduction RM','Saved OT RM','Saved PH RM'],report.people.map(p=>[String(p.employeeId),String(p.name),String(p.branchName),p.expectedDays,p.submittedDays,p.payrollEligibleDays,p.reviewDays,p.missingDays,p.unsubmittedDays,p.varianceDays,p.lateDays,p.earlyDays,p.overbreakDays,p.shortDays,p.payrollStatus,p.payrollChanged,p.closing,p.savedPayroll?.lateDeduction??null,p.savedPayroll?.unpaidDeduction??null,p.savedPayroll?.overtime??null,p.savedPayroll?.publicHoliday??null]));
 add('Daily details',['ID','Name','Branch','Date','Status','Submitted','Payroll input candidate','Assigned net min','Raw net min','Saved net min','Variance min','Late min','Early min','Break min','Overbreak min',...allFields,'Flags'],report.people.flatMap(p=>p.days.map(d=>[String(p.employeeId),String(p.name),String(p.branchName),d.date,d.status,d.submitted,d.payrollEligible,d.plannedMinutes,d.rawNetMinutes,d.savedNetMinutes,d.varianceMinutes,d.lateMinutes,d.earlyMinutes,d.breakMinutes,d.overbreakMinutes,...allFields.map(f=>d.punches?.[f]==null?null:String(d.punches[f])),d.flags.join(' | ')])));
 return book;
}
