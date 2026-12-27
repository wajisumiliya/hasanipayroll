import { readReconciliation, writeReconciliationWorkbook } from './attendance-reconciliation.js';
import { clock, shiftInsights, ACTION_FIELDS } from './attendance-pilot.js';
import { HQ_HTML, HQ_CSS, HQ_JS } from './attendance-hq-ui.js';
import {readEnterpriseStatus} from './attendance-enterprise-v7.js';
import {enterpriseHtml,V7_CSS,V7_JS} from './attendance-enterprise-ui-v7.js';
const BASE='/api/attendance-hq';
const CONTROL='app_private.attendance_hq_device_v22', AUDIT='app_private.attendance_hq_audit_v22';
const EMPLOYEE='HED2073', LOCK=2202073;
const fail=(status,message)=>Object.assign(new Error(message),{status});
const norm=x=>String(x??'').trim().toUpperCase();
const present=x=>x!=null&&String(x).trim()!==''&&String(x).trim()!=='-';
const fields=Object.values(ACTION_FIELDS);
const nonwork=new Set(['OFF','MC','PL','AL','EL','PH','PH-OFF','PH-SPL','UL','UL-UNPAID','UNPAID','UNPAID LEAVE','MEDICAL LEAVE']);
export function assertHqAdmin(req){
 const u=req.user??{},m=req.auth?.app_metadata??{};
 if(norm(u.role)!=='ADMIN'||u.isActive!==true||u.admin_scope!=null||u.adminScoped===true||u.mustChangePassword===true||u.must_change_password===true||m.is_reviewer||m.staff_scope!=null||!u.username)throw fail(403,'Unrestricted active payroll administrator required.');
 return String(u.username);
}
async function tableExists(db,name){const r=await db.query('SELECT to_regclass($1) IS NOT NULL AS exists',[name]);return r.rows[0]?.exists===true;}
async function initialize(db){
 await db.query('SELECT pg_advisory_xact_lock($1)',[LOCK]);
 if(await tableExists(db,CONTROL)&&await tableExists(db,AUDIT))return;
 await db.query(`CREATE TABLE IF NOT EXISTS ${CONTROL} (id text PRIMARY KEY CHECK(id='HED2073'),enabled boolean NOT NULL DEFAULT true,updated_at timestamptz NOT NULL DEFAULT now(),updated_by text,last_seen_at timestamptz)`);
 await db.query(`CREATE TABLE IF NOT EXISTS ${AUDIT} (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now(),actor text NOT NULL,event_type text NOT NULL,employee_id text NOT NULL,attendance_date date,field text,old_value text,new_value text,reason text NOT NULL)`);
 await db.query(`INSERT INTO ${CONTROL}(id) VALUES($1) ON CONFLICT DO NOTHING`,[EMPLOYEE]);
}
async function tx(pool,fn){const db=await pool.connect();try{await db.query('BEGIN');const result=await fn(db);await db.query('COMMIT');return result;}catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}}
export async function enforcePilotDevice(db,{lock=false,heartbeat=false}={}){
 if(lock)await db.query('SELECT pg_advisory_xact_lock($1)',[LOCK]);
 if(!await tableExists(db,CONTROL))return;
 const q=await db.query(`SELECT enabled FROM ${CONTROL} WHERE id=$1`,[EMPLOYEE]);
 if(q.rows[0]?.enabled!==true)throw fail(503,'Pilot device is paused by HQ.');
 if(heartbeat)await db.query(`UPDATE ${CONTROL} SET last_seen_at=now() WHERE id=$1 AND enabled=true`,[EMPLOYEE]);
}
function rosterIndex(list,key){const m=new Map();for(const r of list){const k=key(r);m.set(k,m.has(k)?null:r);}return m;}
const ek=r=>norm(r.employee_id)+'|'+norm(r.branch_id);
function seconds(v){const m=/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/.exec(String(v??'').trim());return m?+m[1]*3600 + +m[2]*60 + +(m[3]??0):null;}
// Executive indicators are operational observations, never payroll calculations.
export function executiveShift(row,stamp,insights,state,duplicate=false,roster=null){
 const x={plannedSeconds:null,actualSeconds:null,breakSeconds:null,allowanceSeconds:null,remainingSeconds:null,earlySeconds:null,compliance:'NOT_APPLICABLE',review:false,overbreak:false,activeBreak:null,activeBreakSeconds:null,exceptions:[]};
 if(state==='NON_WORKING')return x;
 const now=seconds(stamp.time),start=seconds(roster?.shift_start),end=seconds(roster?.shift_end),a=seconds(row?.check_in),z=seconds(row?.check_out);
 const assigned=insights.shift.state==='ASSIGNED',allowance=insights.allowanceSeconds;
 const legacy=['evening_in','evening_out'].some(f=>present(row?.[f]));
 const invalid=fields.some(f=>present(row?.[f])&&seconds(row[f])===null);
 const mainInvalid=(a!==null&&a>now)||(z!==null&&(a===null||z<a||z>now));
 const broken=insights.usedSeconds===null||invalid||legacy||mainInvalid||duplicate;
 if(assigned&&allowance!==null&&allowance<=end-start){x.plannedSeconds=end-start-allowance;x.allowanceSeconds=allowance;}
 if(!broken&&a!==null){x.breakSeconds=insights.usedSeconds;x.remainingSeconds=x.allowanceSeconds===null?null:x.allowanceSeconds-x.breakSeconds;x.overbreak=x.remainingSeconds!==null&&x.remainingSeconds<0;x.activeBreak=insights.activeBreak;
 if(x.activeBreak){const f=ACTION_FIELDS[x.activeBreak+' IN'];x.activeBreakSeconds=now-seconds(row[f]);}}
 if(broken)x.exceptions.push('Invalid, duplicate, legacy or inconsistent punch data');
 if(!assigned)x.exceptions.push('Shift assignment requires review');
 if(assigned&&x.plannedSeconds===null)x.exceptions.push('Break allowance requires review');
 if(assigned&&!broken&&z!==null)x.earlySeconds=Math.max(0,end-z);
 if(x.overbreak)x.exceptions.push('Break allowance exceeded');
 if(x.earlySeconds>0)x.exceptions.push('Early departure');
 if(assigned&&a===null&&now>start)x.exceptions.push('MAIN IN overdue');
 if(assigned&&a!==null&&z===null&&now>end)x.exceptions.push('MAIN OUT overdue');
 if(broken||!assigned||x.plannedSeconds===null){x.compliance='REVIEW';x.review=true;}
 else if(a!==null&&z!==null&&!insights.activeBreak){
  x.actualSeconds=z-a-x.breakSeconds;
  // Net duration compliance is distinct from punctuality and break compliance.
  x.compliance=x.actualSeconds>=x.plannedSeconds?'MET':'SHORT';
  if(x.compliance==='SHORT')x.exceptions.push('Recorded net duration below assigned net duration');
 }else{x.compliance='PENDING';}
 return x;
}
export const EXECUTIVE_METRICS=['all','met','short','pending','review','onBreak','overbreak','early','exceptions'];
export function executiveMatch(p,key){
 const x=p.executive;
 switch(key){case 'all':return true;case 'met':return x.compliance==='MET';case 'short':return x.compliance==='SHORT';case 'pending':return x.compliance==='PENDING';case 'review':return x.review;case 'onBreak':return !!x.activeBreak;case 'overbreak':return x.overbreak;case 'early':return x.earlySeconds>0;case 'exceptions':return x.exceptions.length>0||p.alerts.length>0;default:return false;}
}
export function executiveReport(snapshot,query={}){
 const branch=query.branch??'',search=query.search??'',metric=query.metric??'all';
 if(typeof branch!=='string'||branch.length>100||typeof search!=='string'||search.length>150||!EXECUTIVE_METRICS.includes(metric))throw fail(400,'Invalid executive filter.');
 const people=snapshot.people.filter(p=>(!branch||String(p.branchId)===branch)&&(!search.trim()||(p.name+' '+p.employeeId).toLowerCase().includes(search.trim().toLowerCase()))&&executiveMatch(p,metric));
 const counts=list=>Object.fromEntries(EXECUTIVE_METRICS.map(k=>[k,list.filter(p=>executiveMatch(p,k)).length]));
 return {date:snapshot.date,time:snapshot.time,metric,branch,search,people,totals:counts(people),branches:snapshot.branches.filter(b=>!branch||String(b.id)===branch).map(b=>({id:b.id,name:b.name,...counts(people.filter(p=>String(p.branchId)===String(b.id)))}))};
}
export function summarize(branches,employees,attendance,daily,weekly,stamp){
 const rows=rosterIndex(attendance,ek), day=rosterIndex(daily,ek), week=rosterIndex(weekly,ek);
 const result=branches.map(b=>({id:b.id,name:b.name,total:0,present:0,absent:0,late:0,onBreak:0,missing:0,unconfirmed:0,nonWorking:0,alerts:0}));
 const bm=new Map(result.map(b=>[norm(b.id),b])),people=[];
 for(const e of employees){
  const b=bm.get(norm(e.branch_id));if(!b)continue;
  const k=ek(e),r=rows.get(k)??null;
  const roster=day.has(k)?day.get(k):week.has(k)?week.get(k):null;
  const assigned=roster?{...roster,source:day.has(k)?'DAILY':'WEEKLY',assignment_type:day.has(k)?roster.assignment_type:'SHIFT'}:null;
  const i=shiftInsights(r,stamp,assigned);const isNonwork=nonwork.has(norm(r?.status))||r?.is_public_holiday===true||r?.is_unpaid===true||i.shift.state==='NON_WORKING';
  const actualIn=seconds(r?.check_in)!==null;
  const state=isNonwork?'NON_WORKING':actualIn?(seconds(r?.check_out)!==null?'CLOCKED_OUT':i.activeBreak?'ON_BREAK':'CLOCKED_IN'):norm(r?.status)==='ABSENT'?'ABSENT':'NO_PUNCH';
  const alerts=isNonwork?[]:[...i.warnings];
  if(!isNonwork&&i.lateSeconds>0)alerts.push('Late arrival: '+Math.floor(i.lateSeconds/60)+' min');
  if(!isNonwork&&i.earlySeconds>0)alerts.push('Early departure: '+Math.floor(i.earlySeconds/60)+' min');
  if(!isNonwork&&r&&(present(r.evening_in)||present(r.evening_out)))alerts.push('Legacy evening break fields present; review in payroll editor.');
  if(rows.has(k)&&!r)alerts.push('Duplicate attendance records; review required.');
  const missing=!isNonwork&&alerts.some(x=>/not recorded|missing|inconsistent|overlapping/i.test(x));
  b.total++;if(state==='NON_WORKING')b.nonWorking++;else if(actualIn)b.present++;else if(state==='ABSENT')b.absent++;else b.unconfirmed++;
  if(!isNonwork&&i.lateSeconds>0)b.late++;if(state==='ON_BREAK')b.onBreak++;if(missing)b.missing++;if(alerts.length)b.alerts++;
  people.push({employeeId:e.employee_id,name:e.name,branchId:b.id,branchName:b.name,state,shift:i.shift,alerts,missing,lateSeconds:isNonwork?null:i.lateSeconds,breakRemaining:isNonwork?null:i.remainingBreakSeconds,executive:executiveShift(r,stamp,i,state,rows.has(k)&&!r,assigned),locked:r?.is_submitted!==false,punches:r?Object.fromEntries(fields.map(f=>[f,r[f]??null])):null});
 }
 const totals=Object.fromEntries(['total','present','absent','late','onBreak','missing','unconfirmed','nonWorking','alerts'].map(k=>[k,result.reduce((sum,b)=>sum+b[k],0)]));
 return {branches:result,people,totals};
}
// Analytics are read-only and deliberately limited to completed dates. Historical roster
// membership is not guaranteed, so the cohort is current active employees/current branch.
export function analyticsDates(from,to,today){
 const valid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 if(!valid(from)||!valid(to)||from>to||to>=today)throw fail(400,'Select completed dates before today, in order.');
 const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
 if((end-start)/86400000>=31)throw fail(400,'Select a maximum of 31 days.');
 const dates=[];for(let t=start;t<=end;t+=86400000)dates.push(new Date(t).toISOString().slice(0,10));return dates;
}
const monthKey=d=>Number(d.slice(0,4))*100+Number(d.slice(5,7));
const weeklyKey=d=>monthKey(d)+'|'+Math.floor((Number(d.slice(8,10))-1)/7+1);
const group=(rows,key)=>{const out=new Map();for(const r of rows){const k=key(r);if(!out.has(k))out.set(k,[]);out.get(k).push(r);}return out;};
const newStats=()=>({scheduled:0,arrivals:0,onTime:0,late:0,absent:0,unconfirmed:0,nonWorking:0,unknownShift:0,missing:0,early:0,overbreak:0,breakReview:0});
const ratio=(n,d)=>d?Math.round(n/d*1000)/10:null;
function finishStats(r){return {...r,attendancePct:ratio(r.arrivals,r.scheduled),punctualityPct:ratio(r.onTime,r.arrivals)};}
export function summarizeAnalytics(branches,employees,attendance,daily,weekly,dates){
 const byDate=group(attendance,r=>r.date),byDay=group(daily,r=>r.date),byWeek=group(weekly,r=>(Number(r.roster_year)*100+Number(r.roster_month))+'|'+Number(r.week_number));
 const totals=newStats(),branchMap=new Map(branches.map(b=>[String(b.id),{id:b.id,name:b.name,...newStats()}])),employeeMap=new Map(),trend=[];
 for(const date of dates){
  const a=byDate.get(date)||[],d=byDay.get(date)||[],w=byWeek.get(weeklyKey(date))||[];
  const hasData=new Set([...a,...d,...w].map(ek)),relevant=employees.filter(e=>hasData.has(ek(e)));
  const snapshot=summarize(branches,relevant,a,d,w,{date,time:'23:59:59'});
  const day=newStats();
  for(const p of snapshot.people){
   const b=branchMap.get(String(p.branchId));if(!b)continue;
   const key=String(p.branchId)+'|'+String(p.employeeId);
   if(!employeeMap.has(key))employeeMap.set(key,{employeeId:p.employeeId,name:p.name,branchId:p.branchId,branchName:p.branchName,...newStats(),history:[]});
   const e=employeeMap.get(key),assigned=p.shift.state==='ASSIGNED'&&p.state!=='NON_WORKING',arrived=['CLOCKED_IN','CLOCKED_OUT','ON_BREAK'].includes(p.state),late=assigned&&arrived&&p.lateSeconds>0;
   // Never extrapolate an unmatched historical break to midnight.
   const open=[['morning_in','morning_out'],['afternoon_in','afternoon_out'],['overtime_in','overtime_out']].some(([i,o])=>present(p.punches?.[i])&&!present(p.punches?.[o]));
   const legacy=p.alerts.some(x=>x.startsWith('Legacy evening break'));
   const validAllowance=!open&&!legacy&&Number.isFinite(p.breakRemaining)&&p.state!=='NON_WORKING';
   const over=validAllowance&&p.breakRemaining<0;
   const flags={scheduled:+assigned,arrivals:+(assigned&&arrived),onTime:+(assigned&&arrived&&p.lateSeconds===0),late:+late,absent:+(p.state==='ABSENT'),unconfirmed:+(assigned&&p.state==='NO_PUNCH'),nonWorking:+(p.state==='NON_WORKING'),unknownShift:+(p.shift.state!=='ASSIGNED'&&p.state!=='NON_WORKING'),missing:+p.missing,early:+p.alerts.some(x=>x.startsWith('Early departure:')),overbreak:+over,breakReview:+(p.state!=='NON_WORKING'&&(open||legacy||p.alerts.some(x=>/break.*(missing|inconsistent|overlap)|overlapping breaks/i.test(x))))};
   for(const target of [totals,day,b,e])for(const k of Object.keys(flags))target[k]+=flags[k];
   e.history.push({date,state:p.state,shift:p.shift.start?p.shift.start+' – '+p.shift.end:null,in:p.punches?.check_in??null,out:p.punches?.check_out??null,lateMinutes:assigned&&arrived?Math.floor(p.lateSeconds/60):null,overbreakMinutes:over?Math.ceil(-p.breakRemaining/60):null,breakReview:!!flags.breakReview,missing:p.missing});
  }
  trend.push({date,...finishStats(day)});
 }
 const ranked=[...branchMap.values()].map(finishStats).sort((a,b)=>(b.attendancePct??-1)-(a.attendancePct??-1)||b.scheduled-a.scheduled||a.name.localeCompare(b.name));
 let rank=0,prev=null;for(let j=0;j<ranked.length;j++){const b=ranked[j];if(b.attendancePct===null)b.rank=null;else{if(b.attendancePct!==prev)rank=j+1;b.rank=rank;prev=b.attendancePct;}}
 return {from:dates[0],to:dates.at(-1),totals:finishStats(totals),branches:ranked,trend,employees:[...employeeMap.values()].map(finishStats).sort((a,b)=>b.late-a.late||b.overbreak-a.overbreak||a.name.localeCompare(b.name))};
}
async function readAnalytics(pool,query,stamp){
 const dates=analyticsDates(query?.from,query?.to,stamp.date),from=dates[0],to=dates.at(-1);
 const [branches,employees,attendance,daily,weekly]=await Promise.all([
  pool.query('SELECT id,name FROM public.branches WHERE is_active=true ORDER BY name'),
  pool.query('SELECT employee_id,name,branch_id FROM public.employees WHERE is_active=true ORDER BY name'),
  pool.query('SELECT attendance_date::text AS date,employee_id,branch_id,status,is_submitted,is_public_holiday,is_unpaid,check_in,check_out,morning_in,morning_out,afternoon_in,afternoon_out,overtime_in,overtime_out,evening_in,evening_out FROM public.attendance WHERE attendance_date BETWEEN $1::date AND $2::date',[from,to]),
  pool.query('SELECT roster_date::text AS date,employee_id,branch_id,shift_start,shift_end,break_minutes,assignment_type FROM public.daily_rosters WHERE roster_date BETWEEN $1::date AND $2::date',[from,to]),
  pool.query('SELECT roster_year,roster_month,week_number,employee_id,branch_id,shift_start,shift_end,break_minutes FROM public.monthly_rosters WHERE roster_year*100+roster_month BETWEEN $1 AND $2',[monthKey(from),monthKey(to)])
 ]);
 return summarizeAnalytics(branches.rows,employees.rows,attendance.rows,daily.rows,weekly.rows,dates);
}
export function writeAnalyticsWorkbook(book,report){
 const add=(name,headers,rows)=>{const ws=book.addWorksheet(name);ws.addRow(headers);ws.addRows(rows);ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173756'}};ws.views=[{state:'frozen',ySplit:1}];headers.forEach((h,i)=>{ws.getColumn(i+1).width=Math.max(14,Math.min(38,h.length+4));});return ws;};
 const keys=['scheduled','arrivals','onTime','late','absent','unconfirmed','nonWorking','unknownShift','missing','early','overbreak','breakReview','attendancePct','punctualityPct'];
 const values=r=>keys.map(k=>r[k]??null);
 const headers=['Scheduled days','Assigned arrivals','On time','Late days','Explicit absence','Unconfirmed assigned','Non-working','Unknown shift','Missing punch','Early departure','Overbreak','Break review','Attendance %','Punctuality %'];
 add('Report notes',['Field','Value'],[['From',report.from],['To',report.to],['Population','Current active employees in current active branch; transfers and inactive staff excluded.'],['Dates','Completed MYT dates only; maximum 31 days.'],['Attendance','Assigned arrivals / assigned working days.'],['Punctuality','On-time arrivals / assigned arrivals.'],['Overbreak','Completed valid breaks exceeding assigned daily allowance; open or legacy breaks require review.'],['Export','All branch and employee rows; on-screen filters do not restrict export.']]);
 add('HQ summary',headers,[values(report.totals)]);
 add('Branches',['Rank','Branch',...headers],report.branches.map(b=>[b.rank,String(b.name),...values(b)]));
 add('Daily trend',['Date',...headers],report.trend.map(d=>[d.date,...values(d)]));
 add('Employees',['Employee ID','Name','Branch',...headers],report.employees.map(e=>[String(e.employeeId),String(e.name),String(e.branchName),...values(e)]));
 add('Employee history',['Employee ID','Name','Branch','Date','Recorded state','Assigned shift','MAIN IN','MAIN OUT','Late minutes','Overbreak minutes','Break review','Missing punch'],report.employees.flatMap(e=>e.history.map(h=>[String(e.employeeId),String(e.name),String(e.branchName),h.date,h.state,h.shift,h.in==null?null:String(h.in),h.out==null?null:String(h.out),h.lateMinutes,h.overbreakMinutes,h.breakReview,h.missing])));
 return book;
}
export function validateCorrection(row,field,value,date,stamp){
 if(!fields.includes(field)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw fail(400,'Select a valid missing punch and HH:mm time.');
 if(date!==stamp.date)throw fail(409,'HQ corrections are restricted to today. Use the existing payroll editor for previous dates.');
 if(seconds(value)>seconds(stamp.time))throw fail(400,'Correction cannot be in the future.');
 if(!row||row.is_submitted!==false||row.is_public_holiday===true||row.is_unpaid===true||row.ot_authorized===true||row.ot_manual_override===true||Number(row.approved_ot_minutes)>0||['work_duration','break_duration','net_working_duration','overtime_duration'].some(k=>present(row[k])&&!/^0{1,2}:00(?::00(?:\.0+)?)?$/.test(String(row[k]).trim())&&Number(row[k])!==0)||['work_minutes','break_minutes','net_working_minutes','overtime_minutes'].some(k=>Number(row[k])>0)||!['PRESENT','LATE','EARLY OUT','LATE + EARLY OUT'].includes(norm(row.status)))throw fail(409,'Existing unsubmitted working-day raw record without calculated totals or approved OT required; use the payroll editor otherwise.');
 if(present(row[field]))throw fail(409,'Only a missing punch can be corrected. Existing times cannot be overwritten.');
 const next={...row,[field]:value}, i=seconds(next.check_in),o=seconds(next.check_out);
 if(i===null||o!==null&&o<i)throw fail(409,'MAIN IN must precede MAIN OUT.');
 const intervals=[];
 for(const [a,b] of [['morning_in','morning_out'],['afternoon_in','afternoon_out'],['overtime_in','overtime_out'],['evening_in','evening_out']]){
  const x=seconds(next[a]),y=seconds(next[b]);
  if(present(next[a])&&x===null||present(next[b])&&y===null||y!==null&&x===null||x!==null&&(x<i||x>seconds(stamp.time))||y!==null&&(y<x||y>seconds(stamp.time))||o!==null&&x!==null&&(y===null||y>o))throw fail(409,'Punches must form consistent MAIN and break intervals.');
  if(x!==null)intervals.push([x,y??seconds(stamp.time)]);
 }
 intervals.sort((a,b)=>a[0]-b[0]);for(let j=1;j<intervals.length;j++)if(intervals[j][0]<intervals[j-1][1])throw fail(409,'Break intervals overlap.');
 return field;
}
const reasonFor=x=>{if(typeof x!=='string'||x.trim().length<8||x.trim().length>500)throw fail(400,'Enter an audit reason (8–500 characters).');return x.trim();};
async function readDashboard(pool,stamp){
  const s=stamp, [y,m,d]=s.date.split('-').map(Number);
  const [branches,employees,attendance,daily,weekly]=await Promise.all([
   pool.query('SELECT id,name FROM public.branches WHERE is_active=true ORDER BY name'),
   pool.query('SELECT employee_id,name,branch_id FROM public.employees WHERE is_active=true ORDER BY name'),
   pool.query("SELECT employee_id,branch_id,status,is_submitted,is_public_holiday,is_unpaid,check_in,check_out,morning_in,morning_out,afternoon_in,afternoon_out,overtime_in,overtime_out,evening_in,evening_out FROM public.attendance WHERE attendance_date=$1::date",[s.date]),
   pool.query('SELECT employee_id,branch_id,shift_start,shift_end,break_minutes,assignment_type FROM public.daily_rosters WHERE roster_date=$1::date',[s.date]),
   pool.query('SELECT employee_id,branch_id,shift_start,shift_end,break_minutes FROM public.monthly_rosters WHERE roster_year=$1 AND roster_month=$2 AND week_number=$3',[y,m,Math.floor((d-1)/7)+1])
  ]);
  const data=summarize(branches.rows,employees.rows,attendance.rows,daily.rows,weekly.rows,s);
  return {date:s.date,time:s.time,...data};
 }
export function writeExecutiveWorkbook(book,report){
 const add=(name,headers,rows)=>{const ws=book.addWorksheet(name);ws.addRow(headers);ws.addRows(rows);ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173756'}};ws.views=[{state:'frozen',ySplit:1}];headers.forEach((h,i)=>{ws.getColumn(i+1).width=Math.max(16,Math.min(45,h.length+5));});};
 const mins=v=>Number.isFinite(v)?Math.round(v/60*100)/100:null;
 const keys=EXECUTIVE_METRICS,values=r=>keys.map(k=>r[k]);
 add('Report notes',['Field','Value'],[['Snapshot (MYT)',report.date+' '+report.time],['Branch filter',report.branch||'All'],['Search',report.search||'All'],['Metric',report.metric],['Compliance','Completed valid net duration vs assigned shift minus daily break allowance; not payroll.'],['Review','Unknown, overnight, incomplete or inconsistent records are not treated as duration failures.'],['Breaks','Valid elapsed open breaks as of snapshot; no inferred punches.'],['Scope','Current active employees and active branches, fresh snapshot at export.']]);
 add('HQ summary',keys,[values(report.totals)]);
 add('Branches',['Branch',...keys],report.branches.map(b=>[String(b.name),...values(b)]));
 add('Employees',['Employee ID','Name','Branch','Recorded state','Compliance','Assigned start','Assigned end','Planned net min','Actual net min','Break used min','Allowance min','Remaining min','Open break','Open break min','Early min',...Object.keys(ACTION_FIELDS),'Exceptions'],report.people.map(p=>{const x=p.executive;return [String(p.employeeId),String(p.name),String(p.branchName),p.state,x.compliance,p.shift.start,p.shift.end,mins(x.plannedSeconds),mins(x.actualSeconds),mins(x.breakSeconds),mins(x.allowanceSeconds),mins(x.remainingSeconds),x.activeBreak,mins(x.activeBreakSeconds),mins(x.earlySeconds),...fields.map(f=>p.punches?.[f]==null?null:String(p.punches[f])),[...new Set([...x.exceptions,...p.alerts])].join(' | ')];}));
 return book;
}
export function installAttendanceHq(app,{authenticate,pool,env=process.env,now=()=>new Date()}){
 const run=handler=>async(req,res)=>{res.set('Cache-Control','no-store');try{const actor=assertHqAdmin(req);res.json({ok:true,...await handler(req,actor)});}catch(e){res.status(e.status??503).json({ok:false,message:e.status?e.message:'HQ operation unavailable. No success confirmed; refresh before retrying.'});}};
 for(const [path,type,content] of [['/attendance-hq','html',enterpriseHtml(HQ_HTML)],['/attendance-hq.css','css',HQ_CSS+V7_CSS],['/attendance-hq.js','js',HQ_JS+V7_JS]])app.get(path,(_req,res)=>{res.set('Cache-Control','no-store');res.type(type).send(content);});
 app.get(BASE+'/dashboard',authenticate,run(async()=>readDashboard(pool,clock(now()))));
 app.get(BASE+'/enterprise',authenticate,run(async()=>{const at=now();return readEnterpriseStatus(pool,env,clock(at),at.getTime());}));
 app.get(BASE+'/executive.xlsx',authenticate,async(req,res)=>{
  res.set('Cache-Control','no-store');try{assertHqAdmin(req);const report=executiveReport(await readDashboard(pool,clock(now())),req.query);const {default:ExcelJS}=await import('exceljs');const book=writeExecutiveWorkbook(new ExcelJS.Workbook(),report);const bytes=await book.xlsx.writeBuffer();res.set('Content-Disposition','attachment; filename="Hasani-Executive-'+report.date+'.xlsx"');res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(bytes));}catch(e){res.status(e.status??503).json({ok:false,message:e.status?e.message:'Executive Excel report unavailable.'});}
 });
 app.get(BASE+'/analytics',authenticate,run(async(req)=>readAnalytics(pool,req.query,clock(now()))));
 app.get(BASE+'/analytics.xlsx',authenticate,async(req,res)=>{
  res.set('Cache-Control','no-store');try{assertHqAdmin(req);const report=await readAnalytics(pool,req.query,clock(now()));const {default:ExcelJS}=await import('exceljs');const book=writeAnalyticsWorkbook(new ExcelJS.Workbook(),report);const bytes=await book.xlsx.writeBuffer();res.set('Content-Disposition','attachment; filename="Hasani-Attendance-'+report.from+'-to-'+report.to+'.xlsx"');res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(bytes));}catch(e){res.status(e.status??503).json({ok:false,message:e.status?e.message:'Excel report unavailable.'});}
 });
 app.get(BASE+'/reconciliation',authenticate,run(async(req)=>readReconciliation(pool,req.query,clock(now()))));
 app.get(BASE+'/reconciliation.xlsx',authenticate,async(req,res)=>{
  res.set('Cache-Control','no-store');try{assertHqAdmin(req);const report=await readReconciliation(pool,req.query,clock(now()));const {default:ExcelJS}=await import('exceljs');const book=writeReconciliationWorkbook(new ExcelJS.Workbook(),report);const bytes=await book.xlsx.writeBuffer();res.set('Content-Disposition','attachment; filename="Hasani-Reconciliation-'+report.period+'.xlsx"');res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(bytes));}catch(e){res.status(e.status??503).json({ok:false,message:e.status?e.message:'Reconciliation Excel report unavailable.'});}
 });
 app.get(BASE+'/device',authenticate,run(async()=>{
  const configured=env.ATTENDANCE_PILOT_ENABLED==='1'&&!!env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY;
  const initialized=await tableExists(pool,CONTROL)&&await tableExists(pool,AUDIT);
  const q=initialized?await pool.query(`SELECT enabled,updated_at,updated_by,last_seen_at FROM ${CONTROL} WHERE id=$1`,[EMPLOYEE]):{rows:[]};
  const e=await pool.query('SELECT e.employee_id,e.branch_id,b.name AS branch_name FROM public.employees e JOIN public.branches b ON b.id=e.branch_id WHERE e.employee_id=$1 AND e.is_active=true AND b.is_active=true',[EMPLOYEE]);
  return {configured,initialized,device:{employeeId:EMPLOYEE,branch:e.rows[0]?.branch_name??null,enabled:initialized?q.rows[0]?.enabled===true:true,lastSeen:q.rows[0]?.last_seen_at??null,updatedAt:q.rows[0]?.updated_at??null}};
 }));
 app.post(BASE+'/initialize',authenticate,run(async(req,actor)=>{await tx(pool,async db=>{await initialize(db);});return {initialized:true};}));
 app.post(BASE+'/device',authenticate,run(async(req,actor)=>{
  if(typeof req.body?.enabled!=='boolean')throw fail(400,'Choose pause or resume.');
  const reason=reasonFor(req.body.reason);
  await tx(pool,async db=>{await initialize(db);const q=await db.query(`SELECT enabled FROM ${CONTROL} WHERE id=$1 FOR UPDATE`,[EMPLOYEE]);const old=q.rows[0].enabled;
   if(old===req.body.enabled)return;
   await db.query(`UPDATE ${CONTROL} SET enabled=$2,updated_at=now(),updated_by=$3 WHERE id=$1`,[EMPLOYEE,req.body.enabled,actor]);
   await db.query(`INSERT INTO ${AUDIT}(actor,event_type,employee_id,field,old_value,new_value,reason) VALUES($1,'DEVICE',$2,'enabled',$3,$4,$5)`,[actor,EMPLOYEE,String(old),String(req.body.enabled),reason]);
  });return {enabled:req.body.enabled};
 }));
 app.post(BASE+'/correct',authenticate,run(async(req,actor)=>{
  const {employeeId,date,field,time}=req.body??{}, reason=reasonFor(req.body?.reason);
  if(typeof employeeId!=='string'||!employeeId.trim()||employeeId.length>100||typeof field!=='string'||typeof time!=='string'||typeof date!=='string'||date!==clock(now()).date)throw fail(400,'Invalid employee or punch.');
  if(req.body?.confirm!==true)throw fail(400,'Confirm the correction and payroll review requirement.');
  await tx(pool,async db=>{
   await initialize(db);
   const q=await db.query('SELECT to_jsonb(a) AS row FROM public.attendance a JOIN public.employees e ON e.employee_id=a.employee_id AND e.branch_id=a.branch_id JOIN public.branches b ON b.id=e.branch_id WHERE a.employee_id=$1 AND a.attendance_date=$2::date AND e.is_active=true AND b.is_active=true FOR UPDATE OF a,e,b',[employeeId,date]);
   if(q.rows.length!==1)throw fail(409,'One existing active-branch record required. Use payroll editor for missing rows.');
   const r=q.rows[0].row, f=validateCorrection(r,field,time,date,clock(now()));
   const result=await db.query(`UPDATE public.attendance SET ${f}=$1 WHERE employee_id=$2 AND attendance_date=$3::date AND branch_id=$4 AND is_submitted=false RETURNING employee_id`,[time,employeeId,date,r.branch_id]);
   if(result.rowCount!==1)throw fail(409,'Attendance changed. Refresh and retry.');
   await db.query(`INSERT INTO ${AUDIT}(actor,event_type,employee_id,attendance_date,field,old_value,new_value,reason) VALUES($1,'CORRECTION',$2,$3::date,$4,$5,$6,$7)`,[actor,employeeId,date,f,r[f]==null?null:String(r[f]),time,reason]);
  });return {saved:true,message:'Missing punch saved and audited. Review/recalculate totals in the payroll attendance editor before submission.'};
 }));
 app.get(BASE+'/audit',authenticate,run(async()=>({events:await tableExists(pool,AUDIT)?(await pool.query(`SELECT id,created_at,actor,event_type,employee_id,attendance_date::text,field,old_value,new_value,reason FROM ${AUDIT} ORDER BY id DESC LIMIT 100`)).rows:[]})));
}


