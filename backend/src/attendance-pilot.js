import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';
import { absentRoster, pilotBranchFallback, classifyFallback } from './attendance-fallback.js';

export const ACTION_FIELDS = Object.freeze({
  'MAIN IN':'check_in','MAIN OUT':'check_out',
  'MORNING IN':'morning_in','MORNING OUT':'morning_out',
  'AFTERNOON IN':'afternoon_in','AFTERNOON OUT':'afternoon_out',
  'EVENING IN':'overtime_in','EVENING OUT':'overtime_out',
});
const EMPLOYEE='HED2073';
const REVIEW_ACTION='PENDING REVIEW';
const OUTSIDE_WINDOW='Outside configured branch break or departure window; ask administrator to review.';
const queueAction=action=>action===REVIEW_ACTION||Object.hasOwn(ACTION_FIELDS,action);
// One-day real-record acceptance test, device-authenticated HED2073 only.
const TEST_DATE='2026-12-20';
export function testWindow(device,date){return !!device&&device.employee===EMPLOYEE&&date===TEST_DATE;}
const fail=(status,message)=>Object.assign(new Error(message),{status});
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function clock(now=new Date()){
 const p=Object.fromEntries(fmt.formatToParts(now).map(({type,value})=>[type,value]));
 return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute+':'+p.second,minute:Number(p.hour)*60+Number(p.minute)};
}
export function requireScope(req,env){
 if(env.ATTENDANCE_PILOT_ENABLED!=='1')throw fail(503,'Live pilot is disabled.');
 const u=req.user??{};
 if(String(u.role).toUpperCase()!=='EMPLOYEE'||String(u.employeeId??u.employee_id??'').trim().toUpperCase()!==EMPLOYEE||u.isActive!==true||u.mustChangePassword===true||u.must_change_password===true||req.auth?.app_metadata?.is_reviewer||['attendance','requests'].includes(req.auth?.app_metadata?.staff_scope))throw fail(403,'Pilot employee access required.');
 return pinnedKey(env);
}
function pinnedKey(env){
 if(env.ATTENDANCE_PILOT_ENABLED!=='1')throw fail(503,'Live pilot is disabled.');
 if(!env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY)throw fail(503,'Pilot device key not configured.');
 try{
  const key=createPublicKey({key:Buffer.from(env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY,'base64'),format:'der',type:'spki'});
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('key');
  return key;
 }catch{throw fail(503,'Pilot device key configuration invalid.');}
}
const present=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&String(v).trim()!=='-';
export function validatePunch(action,row,minute,testing=false){
 if(!Object.hasOwn(ACTION_FIELDS,action))throw fail(400,'Invalid punch action.');
 if(!row){
  if(action==='MAIN IN'&&(testing||minute>=300&&minute<1440))return ACTION_FIELDS[action];
  throw fail(409,'No attendance row exists. First MAIN IN requires 05:00–midnight MYT.');
 }
 if(row.is_submitted!==false)throw fail(409,'Attendance is submitted or lock state is unknown.');
 const status=String(row.status??'').trim().toUpperCase();
 if(status&&!['PRESENT','LATE','EARLY OUT','LATE + EARLY OUT'].includes(status))throw fail(409,'Attendance status requires admin review.');
 if(row.is_unpaid===true||row.is_public_holiday===true)throw fail(409,'Special attendance day requires admin review.');
 const field=ACTION_FIELDS[action];
 if(present(row[field]))throw fail(409,'This punch already exists; no overwrite allowed.');
 if(action==='MAIN IN'){
  if((!testing&&(minute<300||minute>=1440))||present(row.check_out))throw fail(409,'MAIN IN window is 05:00–midnight MYT.');
 }else if(action==='MAIN OUT'){
  if((!testing&&minute<840)||!present(row.check_in))throw fail(409,'MAIN OUT requires MAIN IN and 14:00–midnight MYT.');
  if(testing&&!Object.values(ACTION_FIELDS).slice(2).every(f=>present(row[f])))throw fail(409,'Test all three IN/OUT break pairs before MAIN OUT.');
 }else{
  if(!present(row.check_in)||present(row.check_out))throw fail(409,'Live breaks require active MAIN attendance.');
  const [period,direction]=action.split(' ');
  if(direction==='OUT'&&!present(row[ACTION_FIELDS[period+' IN']]))throw fail(409,'Record break IN first.');
  if(direction==='IN'&&['MORNING','AFTERNOON','EVENING'].some(p=>present(row[ACTION_FIELDS[p+' IN']])&&!present(row[ACTION_FIELDS[p+' OUT']])))throw fail(409,'Finish the open break first.');
 }
 return field;
}
// Smart mode never guesses an ambiguous punch. Broad Malaysia clock bands are
// suggestions only, not employee break schedules. All choices remain server validated.
function clockSeconds(value){
 const m=/^([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9])(?:[.][0-9]+)?)?$/.exec(String(value??'').trim());
 return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3]??0):null;
}
// Read-only attendance guidance. All durations use the server's MYT clock;
 // never change submitted/locked records or calculate approved pay.
export function shiftInsights(row,stamp,roster){
 const warnings=[];
 const now=clockSeconds(stamp.time),start=clockSeconds(roster?.shift_start),end=clockSeconds(roster?.shift_end);
 const nonWorking=(!!roster?.assignment_type&&String(roster.assignment_type).trim().toUpperCase()!=='SHIFT')||['OFF','MC','PL','AL','EL','PH','PH-OFF','PH-SPL','UL','UL-UNPAID','UNPAID','UNPAID LEAVE','MEDICAL LEAVE'].includes(String(row?.status??'').trim().toUpperCase());
 const scheduled=!nonWorking&&start!==null&&end!==null&&end>start;
 const allowance=roster?.break_minutes;
 const allowanceSeconds=scheduled&&allowance!==null&&allowance!==undefined&&String(allowance).trim()!==''&&Number.isFinite(Number(allowance))&&Number(allowance)>=0&&Number(allowance)<=1440?Math.round(Number(allowance)*60):null;
 const inTime=clockSeconds(row?.check_in),outTime=clockSeconds(row?.check_out);
 const shift={source:roster?.source??null,state:nonWorking?'NON_WORKING':scheduled?'ASSIGNED':start!==null&&end!==null&&end<=start?'OVERNIGHT_REVIEW':'UNKNOWN',start:scheduled?String(roster.shift_start).slice(0,5):null,end:scheduled?String(roster.shift_end).slice(0,5):null};
 if(shift.state==='OVERNIGHT_REVIEW')warnings.push('Overnight shift needs administrator review.');
 if(nonWorking)warnings.push('Roster is not a working shift. Check with administrator.');
 if(scheduled&&inTime===null&&now>start)warnings.push('MAIN IN not recorded after shift start.');
 if(scheduled&&inTime!==null&&outTime===null&&now>end)warnings.push('Shift ended; MAIN OUT is not recorded.');
 const lateSeconds=scheduled&&inTime!==null?Math.max(0,inTime-start):null;
 const earlySeconds=scheduled&&outTime!==null?Math.max(0,end-outTime):null;
 const potentialOvertimeSeconds=scheduled&&outTime!==null?Math.max(0,outTime-end):null;
 const intervals=[];let activeBreak=null,breakValid=true;
 for(const period of ['MORNING','AFTERNOON','EVENING']){
  const i=clockSeconds(row?.[ACTION_FIELDS[period+' IN']]),o=clockSeconds(row?.[ACTION_FIELDS[period+' OUT']]);
  if((present(row?.[ACTION_FIELDS[period+' IN']])&&i===null)||(present(row?.[ACTION_FIELDS[period+' OUT']])&&o===null)){breakValid=false;warnings.push(period+' break has invalid times.');continue;}
  if(i===null&&o===null)continue;
  if(i===null||inTime===null||i<inTime||i>now||(o!==null&&(o<i||o>now||outTime!==null&&o>outTime))){
   warnings.push(period+' break has missing or inconsistent times.');breakValid=false;continue;
  }
  if(o===null){
   if(outTime!==null||activeBreak!==null){warnings.push(period+' break OUT missing; administrator review.');breakValid=false;continue;}
   activeBreak=period;intervals.push([i,now]);continue;
  }
  intervals.push([i,o]);
 }
 intervals.sort((a,b)=>a[0]-b[0]);let used=0,lastEnd=-1;
 for(const [i,o] of intervals){if(i<lastEnd){breakValid=false;warnings.push('Overlapping breaks require administrator review.');break;}used+=o-i;lastEnd=o;}
 const usedSeconds=breakValid?used:null;
 const remainingBreakSeconds=allowanceSeconds!==null&&usedSeconds!==null?allowanceSeconds-usedSeconds:null;
 if(remainingBreakSeconds!==null&&remainingBreakSeconds<0)warnings.push('Assigned daily break allowance exceeded.');
 const plannedGrossSeconds=scheduled?end-start:null;
 const plannedNetSeconds=plannedGrossSeconds!==null&&allowanceSeconds!==null&&allowanceSeconds<=plannedGrossSeconds?plannedGrossSeconds-allowanceSeconds:null;
 const actualGrossSeconds=inTime!==null&&now!==null&&inTime<=now&&(outTime===null&&!present(row?.check_out)||outTime!==null&&outTime>=inTime&&outTime<=now)?(outTime??now)-inTime:null;
 const actualNetSeconds=actualGrossSeconds!==null&&usedSeconds!==null&&usedSeconds<=actualGrossSeconds?actualGrossSeconds-usedSeconds:null;
 return {shift,plannedGrossSeconds,plannedNetSeconds,actualGrossSeconds,actualNetSeconds,allowanceSeconds,usedSeconds,remainingBreakSeconds,activeBreak:breakValid?activeBreak:null,lateSeconds,earlySeconds,potentialOvertimeSeconds,warnings};
}
// Read-only, grant-scoped snapshot for an immediate break-return estimate.
// Payroll remains authoritative; the capture worker never waits for a network ACK.
export function breakReturnSnapshot(row,stamp,roster,action,fallback=null){
 if(!['MORNING OUT','AFTERNOON OUT','EVENING OUT'].includes(action))return null;
 const period=action.split(' ')[0],start=clockSeconds(row?.[ACTION_FIELDS[period+' IN']]),at=clockSeconds(stamp.time);
 if(start===null||at===null||start>at||present(row?.check_out)||present(row?.[ACTION_FIELDS[action]]))return null;
 const insights=shiftInsights(row,stamp,roster);
 if(insights.activeBreak!==period||insights.usedSeconds===null)return null;
 const previousUsedSeconds=insights.usedSeconds-(at-start);
 let allowanceSeconds=insights.allowanceSeconds,source='ASSIGNED';
 if(allowanceSeconds===null&&insights.shift.state==='UNKNOWN'&&absentRoster(roster)&&Number.isInteger(fallback?.breakAllowanceMinutes)){
  allowanceSeconds=fallback.breakAllowanceMinutes*60;source='PROVISIONAL';
 }
 if(!Number.isSafeInteger(allowanceSeconds)||allowanceSeconds<0||allowanceSeconds>86400||previousUsedSeconds<0||previousUsedSeconds>86400)return null;
 return {allowanceSeconds,previousUsedSeconds,breakStartSeconds:start,source};
}
// Same-day departure guidance only; the signed punch and payroll stay authoritative.
export function departureSnapshot(row,stamp){
 const start=clockSeconds(row?.check_in),at=clockSeconds(stamp.time);
 if(start===null||at===null||start>at||present(row?.check_out))return null;
 const i=shiftInsights(row,stamp,null);
 if(i.shift.state==='NON_WORKING'||i.activeBreak!==null||i.actualNetSeconds===null||i.usedSeconds===null)return null;
 return {mainInSeconds:start,completedBreakSeconds:i.usedSeconds};
}
export function smartPlan(row,stamp,canCreate,testing=false,shiftEnd=null){
 const choices=Object.keys(ACTION_FIELDS).filter(action=>{try{if(!row&&!canCreate)return false;validatePunch(action,row,stamp.minute,testing);return true;}catch{return false;}});
 const seconds=clockSeconds(stamp.time);
 const previous=Object.values(ACTION_FIELDS).map(f=>clockSeconds(row?.[f])).filter(x=>x!==null&&x<=seconds);
 if(previous.length&&seconds-Math.max(...previous)<30)return {choices:[],auto:null,recommended:null,message:'Recent punch recorded. Wait 30 seconds before scanning again.'};
 if(!choices.length){
  let message='No eligible punch. Check today’s record or contact the payroll administrator.';
  if(!row&&!canCreate)message='No eligible attendance row; ask payroll admin to review employee and branch.';
  else if(row&&row.is_submitted!==false)message='Attendance is submitted or lock state is unknown.';
  else if(row&&(row.is_unpaid===true||row.is_public_holiday===true))message='Special attendance day requires admin review.';
  else if(row&&String(row.status??'').trim()&&!['PRESENT','LATE','EARLY OUT','LATE + EARLY OUT'].includes(String(row.status).trim().toUpperCase()))message='Attendance status requires admin review: '+String(row.status).trim().slice(0,60)+'.';
  else if(present(row?.check_out))message='MAIN OUT already recorded today. Attendance is complete; no duplicate punch allowed.';
  else if(!present(row?.check_in)&&!testing&&stamp.minute<300)message='First MAIN IN opens at 05:00 MYT.';
  return {choices:[],auto:null,recommended:null,message};
 }
 if(choices.length===1)return {choices,auto:choices[0],recommended:choices[0],message:'One valid operation detected.'};
 const open=choices.find(a=>a.endsWith(' OUT')&&a!=='MAIN OUT');
 const band=stamp.minute<720?'MORNING IN':stamp.minute<960?'AFTERNOON IN':'EVENING IN';
 const end=clockSeconds(shiftEnd);
 const finish=end!==null&&seconds>=end&&choices.includes('MAIN OUT');
 const recommended=open??(finish?'MAIN OUT':choices.includes(band)?band:null)??(choices.includes('MAIN OUT')?'MAIN OUT':choices[0]);
 const ordered=[recommended,...choices.filter(a=>a!==recommended)];
 return {choices:ordered,auto:null,recommended,message:open&&choices.includes('MAIN OUT')?'An open break remains. Confirm break OUT or MAIN OUT; an unfinished break needs administrator review.':'Confirm the intended operation. A missed punch must not be guessed.'};
}
// V6.6: explicit intent is never inferred from time or employee nationality.
export function intentPunch(row,stamp,canCreate,testing,roster,intent,fallback=null){
 const reject=message=>({action:null,message});
 if(!['MAIN','BREAK'].includes(intent))return reject('Choose MAIN or BREAK.');
 const plan=smartPlan(row,stamp,canCreate,testing);
 if(!plan.choices.length&&!(intent==="BREAK"&&present(row?.check_in)&&!present(row?.check_out)&&plan.message.startsWith("No eligible punch.")))return reject(plan.message);
 const insights=shiftInsights(row,stamp,roster);
 if(['NON_WORKING','OVERNIGHT_REVIEW'].includes(insights.shift.state)||['ROSTER_DUPLICATE','ROSTER_BRANCH_MISMATCH','ROSTER_UNAVAILABLE'].includes(roster?.source)||(!absentRoster(roster)&&insights.shift.state!=='ASSIGNED'))return reject('Roster requires administrator review.');
 if(insights.shift.state!=='ASSIGNED'&&!fallback)return reject('Shift not assigned and branch fallback hours not configured. Contact payroll administrator.');
 const capture=clockSeconds(stamp.time);
 if(Object.values(ACTION_FIELDS).some(f=>present(row?.[f])&&(clockSeconds(row[f])===null||clockSeconds(row[f])>capture))||insights.usedSeconds===null)return reject('Existing attendance times require administrator review.');
 const choose=action=>plan.choices.includes(action)?{action,message:null}:reject('Selected punch is not permitted by attendance rules.');
 const periods=['MORNING','AFTERNOON','EVENING'];
 let next=null,open=null,lastEnd=clockSeconds(row?.check_in)??0;
 for(const period of periods){
  const i=present(row?.[ACTION_FIELDS[period+' IN']]),o=present(row?.[ACTION_FIELDS[period+' OUT']]);
  if((o&&!i)||((i||o)&&(next||open)))return reject('Existing break sequence requires administrator review.');
  if(!i)next=next??period;
  else{if(clockSeconds(row[ACTION_FIELDS[period+" IN"]])<lastEnd)return reject("Existing break sequence requires administrator review.");
   if(!o)open=period;else lastEnd=clockSeconds(row[ACTION_FIELDS[period+" OUT"]]);}
 }
 if(intent==='MAIN'){
  if(open)return reject('End the active BREAK before MAIN OUT.');
  return choose(present(row?.check_in)?'MAIN OUT':'MAIN IN');
 }
 if(!present(row?.check_in)||present(row?.check_out))return reject('BREAK requires active MAIN attendance.');
 if(open)return choose(open+' OUT');
 if(next)return choose(next+' IN');
 try{validatePunch('MAIN OUT',row,Math.max(stamp.minute,840),testing);}catch{return reject(plan.message);}
 return {action:null,review:true,message:'All three break pairs are used. Additional break requires administrator review.'};
}
// Opt-in terminal mode: use the current shift and clock band, not the next
// unused break. Never silently invent a missed break or an early departure.
export function automaticPunch(row,stamp,canCreate,testing,roster,fallback=null){
 const plan=smartPlan(row,stamp,canCreate,testing);
 const choices=plan.choices;
 const reject=message=>({action:null,message});
 if(!choices.length)return reject(plan.message);
 const shift=shiftInsights(row,stamp,roster).shift;
 if(shift.state==='NON_WORKING'||['ROSTER_DUPLICATE','ROSTER_BRANCH_MISMATCH','ROSTER_UNAVAILABLE'].includes(roster?.source))return reject('Roster unavailable, non-working or inconsistent; ask administrator to review.');
 const choose=action=>choices.includes(action)?{action,message:null}:reject('No eligible automatic punch; ask administrator to review.');
 if(!present(row?.check_in))return choose('MAIN IN');
 const open=choices.filter(a=>a!=='MAIN OUT'&&a.endsWith(' OUT'));
 if(open.length===1)return choose(open[0]);
 if(open.length>1)return reject('Multiple unfinished breaks; administrator review required.');
 if(shift.state!=='ASSIGNED'){
  if(shift.state==='NON_WORKING'||!absentRoster(roster))return reject('Roster unavailable, non-working or incomplete; ask administrator to review.');
  if(!fallback)return {...reject('Shift not assigned and branch fallback hours not configured. Contact payroll administrator.'),requiresFallback:true};
  const action=classifyFallback(fallback,stamp,row);
  return action?choose(action):reject(OUTSIDE_WINDOW);
 }
 if(clockSeconds(stamp.time)>=clockSeconds(shift.end))return choose('MAIN OUT');
 const band=stamp.minute<720?'MORNING IN':stamp.minute<960?'AFTERNOON IN':'EVENING IN';
 return choose(band);
}
const mac=(secret,body)=>createHmac('sha256',secret).update('hasani-pilot-v1:').update(body).digest();
export function makeChallenge(secret,action,stamp,now=Date.now(),smart=false,automatic=false){
 const payload={v:1,employee:EMPLOYEE,action,date:stamp.date,exp:now+90000,nonce:randomBytes(24).toString('base64url'),...(smart?{smart:true}:{}),...(automatic?{automatic:true}:{})};
 const body=Buffer.from(JSON.stringify(payload)).toString('base64url');
 return body+'.'+mac(secret,body).toString('base64url');
}
export function readChallenge(secret,challenge,now=Date.now()){
 if(typeof challenge!=='string'||challenge.length>2048)throw fail(400,'Invalid challenge.');
 const parts=challenge.split('.');if(parts.length!==2)throw fail(400,'Invalid challenge.');
 const expected=mac(secret,parts[0]),actual=Buffer.from(parts[1],'base64url');
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw fail(403,'Challenge authentication failed.');
 let p;try{p=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));}catch{throw fail(400,'Invalid challenge.');}
 if(p.v!==1||p.employee!==EMPLOYEE||!Object.hasOwn(ACTION_FIELDS,p.action)||!Number.isSafeInteger(p.exp)||p.exp<now||p.exp>now+90000)throw fail(409,'Challenge expired or invalid.');
 return p;
}
// Dedicated, non-JWT capability. Cannot be used on ordinary payroll APIs.
const tokenMac=(secret,body)=>createHmac('sha256',secret).update('hasani-device-19:').update(body).digest();
function encodeDevice(secret,p){const b=Buffer.from(JSON.stringify(p)).toString('base64url');return b+'.'+tokenMac(secret,b).toString('base64url');}
function decodeDevice(secret,t,kind,time){
 if(typeof t!=='string'||t.length>4096)throw fail(401,'Device registration required.');
 const a=t.split('.');if(a.length!==2)throw fail(401,'Device registration required.');
 const expected=tokenMac(secret,a[0]),actual=Buffer.from(a[1],'base64url');
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw fail(403,'Invalid device credential.');
 let p;try{p=JSON.parse(Buffer.from(a[0],'base64url'));}catch{throw fail(403,'Invalid device credential.');}
 if(p.kind!==kind||p.employee!==EMPLOYEE||!Number.isSafeInteger(p.exp)||p.exp<time||typeof p.branch!=='string'||!p.branch||typeof p.key!=='string')throw fail(403,'Device registration expired or invalid.');
 return p;
}
const tokenFingerprint=token=>createHash('sha256').update(token).digest('hex');
// V6.3 uses a separate capability from the ordinary live challenge.
const QUEUE_CAPTURE_MS=90000, QUEUE_UPLOAD_MS=600000, QUEUE_GRANT_MS=QUEUE_CAPTURE_MS+QUEUE_UPLOAD_MS;
const QUEUE_LOCK=63530001;
const queuePayload=(grant,captureMs)=>'hasani-pilot-queued-v63:' + grant + ':' + captureMs;
const fingerprintKey=key=>createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex');
function requireAdminSetup(req){
 const u=req.user??{},m=req.auth?.app_metadata??{};
 if(String(u.role).toUpperCase()!=='ADMIN'||u.isActive!==true||u.admin_scope!=null||u.adminScoped===true||u.mustChangePassword===true||u.must_change_password===true||m.is_reviewer||m.staff_scope!=null)throw fail(403,'Unrestricted active payroll administrator required.');
}
export function installAttendancePilot(app,{authenticate,pool,challengeSecret,env=process.env,now=()=>new Date(),devicePolicy=async()=>{}}){
 const run=(handler,kind='employee',transactionChecks=false)=>async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
   if(!challengeSecret)throw fail(503,'Pilot challenge unavailable.');
   const key=kind==='employee'?requireScope(req,env):pinnedKey(env);
   let device=null;
   // Fast ACK performs the same branch and HQ checks in the locked transaction.
   // Do not make redundant pre-transaction database round trips for this route.
   const lockedChecks=transactionChecks==='queue'||(transactionChecks&&req.body?.fastAck===true);
   if(kind==='admin'||kind==='adminReview')requireAdminSetup(req);
   if(kind==='device'){
    const bearer=req.headers?.authorization??'';
    if(!bearer.startsWith('Bearer '))throw fail(401,'Device registration required.');
    device=decodeDevice(challengeSecret,bearer.slice(7),'terminal',now().getTime());
    if(device.key!==fingerprintKey(key))throw fail(403,'Device key changed; register again.');
    if(!lockedChecks)await activeBranch(pool,device.branch);
   }
   if(kind!=='adminReview'&&!lockedChecks)await devicePolicy(pool,{heartbeat:kind==='device'&&req.path==='/api/attendance-pilot/device/status'});
   return res.json({ok:true,...await handler(req,key,device)});
  }
  catch(e){return res.status(e.status??503).json({ok:false,message:e.status?e.message:'Pilot unavailable; check payroll before retrying.'});}
 };
 async function rowFor(client,date,lock=false){
  const q=await client.query('SELECT to_jsonb(a) AS row FROM public.attendance a JOIN public.employees e ON e.employee_id=a.employee_id AND e.branch_id=a.branch_id WHERE a.employee_id=$1 AND a.attendance_date=$2::date AND e.is_active=true'+(lock?' FOR UPDATE OF a,e':''),[EMPLOYEE,date]);
  return q.rows[0]?.row??null;
 }
 // New rows are allowed only for an active employee with an active canonical branch,
 // and only if no row exists at all (even one from a different branch).
 async function creationBranch(client,date,lock=false){
  const q=await client.query("SELECT e.branch_id FROM public.employees e JOIN public.branches b ON b.id=e.branch_id AND b.is_active=true WHERE e.employee_id=$1 AND e.is_active=true AND TRIM(e.branch_id)<>'' AND NOT EXISTS (SELECT 1 FROM public.attendance a WHERE a.employee_id=e.employee_id AND a.attendance_date=$2::date)"+(lock?' FOR UPDATE OF e,b':''),[EMPLOYEE,date]);
  return q.rows[0]?.branch_id??null;
 }
 async function activeBranch(client,branch,lock=false){
  const q=await client.query('SELECT e.branch_id, e.name FROM public.employees e JOIN public.branches b ON b.id=e.branch_id AND b.is_active=true WHERE e.employee_id=$1 AND e.is_active=true AND e.branch_id=$2'+(lock?' FOR UPDATE OF e,b':''),[EMPLOYEE,branch]);
  if(q.rows.length!==1)throw fail(403,'Employee or registered branch is no longer active.');
  return q.rows[0];
 }
 const prefix='/api/attendance-pilot/';
 const header=(_req,res,next)=>{res.set('X-Hasani-Attendance-Pilot','2.2');next();};
 app.post(prefix+'register-challenge',header,authenticate,run(async(req,key)=>{
  const {employeeId,branchId,publicKey}=req.body??{};
  if(employeeId!==EMPLOYEE||typeof branchId!=='string'||!branchId||branchId.length>128)throw fail(403,'Only HED2073 may be registered.');
  if(publicKey!==key.export({format:'der',type:'spki'}).toString('base64'))throw fail(403,'Device key does not match Render. Copy the current key to the Render setting.');
  await activeBranch(pool,branchId);
  return {challenge:encodeDevice(challengeSecret,{kind:'register',employee:EMPLOYEE,branch:branchId,key:fingerprintKey(key),exp:now().getTime()+90000,nonce:randomBytes(24).toString('base64url')})};
 },'admin'));
 app.post(prefix+'register',header,authenticate,run(async(req,key)=>{
  const {challenge,signature}=req.body??{};
  const p=decodeDevice(challengeSecret,challenge,'register',now().getTime());
  if(p.key!==fingerprintKey(key)||typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(challenge),key,Buffer.from(signature,'base64')))throw fail(403,'Device registration proof rejected.');
  await activeBranch(pool,p.branch);
  const expires=now().getTime()+30*86400000;
  return {employeeId:EMPLOYEE,branchId:p.branch,expires,deviceToken:encodeDevice(challengeSecret,{kind:'terminal',employee:EMPLOYEE,branch:p.branch,key:p.key,exp:expires})};
 },'admin'));
 async function scheduledRoster(date,branch,db=pool,strict=false){
  try{
   const q=await db.query("SELECT branch_id,shift_start::text AS shift_start,shift_end::text AS shift_end,break_minutes,assignment_type FROM public.daily_rosters WHERE employee_id=$1 AND roster_date=$2::date",[EMPLOYEE,date]);
   if(q.rows.length===1)return String(q.rows[0].branch_id??'').trim().toUpperCase()===String(branch).trim().toUpperCase()?{...q.rows[0],source:'DAILY'}:{source:'ROSTER_BRANCH_MISMATCH'};
   if(q.rows.length>1)return {source:'ROSTER_DUPLICATE'};
   const [y,m,d]=date.split('-').map(Number);
   const w=await db.query("SELECT branch_id,shift_start::text AS shift_start,shift_end::text AS shift_end,break_minutes FROM public.monthly_rosters WHERE employee_id=$1 AND roster_year=$2 AND roster_month=$3 AND week_number=$4",[EMPLOYEE,y,m,Math.floor((d-1)/7)+1]);
   return w.rows.length===1?(String(w.rows[0].branch_id??'').trim().toUpperCase()===String(branch).trim().toUpperCase()?{...w.rows[0],source:'WEEKLY',assignment_type:'SHIFT'}:{source:'ROSTER_BRANCH_MISMATCH'}):w.rows.length>1?{source:'ROSTER_DUPLICATE'}:null;
  }catch(e){if(strict)throw e;return {source:'ROSTER_UNAVAILABLE'};}
 }
 function automaticForBranch(row,s,canCreate,testing,roster,branch){
  const normal=automaticPunch(row,s,canCreate,testing,roster);
  if(!normal.requiresFallback)return normal;
  return automaticPunch(row,s,canCreate,testing,roster,pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,branch));
 }
 function deferredInsights(row,s,roster,branch){
  const insights=shiftInsights(row,s,roster);
  if(absentRoster(roster)&&insights.shift.state==='UNKNOWN'){
   insights.reconciliation={state:present(row?.check_in)?'PENDING_SHIFT':'UNASSIGNED',source:'ACTUAL_PUNCH_TIMES'};
   try{
    const fallback=pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,branch);
    if(fallback){
     insights.fallback=fallback.durationMinutes!==undefined
      ?{durationMinutes:fallback.durationMinutes,breakAllowanceMinutes:fallback.breakAllowanceMinutes,classificationOnly:true}
      :{start:fallback.startLabel,end:fallback.endLabel,classificationOnly:true};
     if(fallback.durationMinutes!==undefined&&insights.usedSeconds!==null&&insights.usedSeconds>fallback.breakAllowanceMinutes*60)insights.warnings.push('Provisional branch break allowance exceeded; actual times retained for review.');
     insights.warnings.push('Branch fallback classifies punches only. Assign shift later for payroll reconciliation.');
    }else insights.warnings.push('Branch fallback hours not configured.');
   }catch{insights.warnings.push('Branch fallback configuration invalid.');}
  }else if(insights.shift.state==='ASSIGNED'){
   insights.reconciliation={state:'SHIFT_ASSIGNED',source:'ACTUAL_PUNCH_TIMES'};
  }else insights.reconciliation={state:'REVIEW_REQUIRED',source:'ACTUAL_PUNCH_TIMES'};
  return insights;
 }
 const statusHandler=async(req,key,device)=>{
  const s=clock(now()),row=await rowFor(pool,s.date);
  const canCreateRow=!row&&!!await creationBranch(pool,s.date);
  const testing=testWindow(device,s.date);
  const roster=device?await scheduledRoster(s.date,device.branch):null;
  const insights=device?deferredInsights(row,s,roster,device.branch):shiftInsights(row,s,roster);
  const allowedActions=Object.keys(ACTION_FIELDS).filter(action=>{try{if(!row&&!canCreateRow)return false;validatePunch(action,row,s.minute,testing);return true;}catch{return false;}});
  return {date:s.date,time:s.time,hasRow:!!row,canCreateRow,publicKey:key.export({format:'der',type:'spki'}).toString('base64'),...(device?{employeeId:EMPLOYEE,testWindow:testing,allowedActions,smartPlan:smartPlan(row,s,canCreateRow,testing,insights.shift.state==='ASSIGNED'?roster.shift_end:null),insights,row:row?Object.fromEntries(['attendance_date','status',...Object.values(ACTION_FIELDS)].map(f=>[f,row[f]??null])):null}:{})};
 };
 app.get(prefix+'status',header,authenticate,run(statusHandler));
 app.get(prefix+'device/status',header,run(statusHandler,'device'));
 // V8.3 capability discovery; upload remains disabled by default.
 app.get(prefix+'device/telemetry-capabilities',header,run(async()=>({version:'8.3',scope:'HED2073_PILOT',telemetryUploadEnabled:env.ATTENDANCE_PILOT_TELEMETRY_V83_ENABLED==='1',heartbeatSource:'AUTHENTICATED_STATUS',multiDeviceEnabled:false}),'device'));
 // Pilot telemetry is opt-in and never writes attendance or payroll.
 app.post(prefix+'device/telemetry',header,run(async(req,key,device)=>{
  if(env.ATTENDANCE_PILOT_TELEMETRY_V83_ENABLED!=='1')throw fail(403,'Pilot telemetry disabled.');
  const {apkVersion,localPending}=req.body??{};
  if(typeof apkVersion!=='string'||!/^[-a-zA-Z0-9._+]{1,64}$/.test(apkVersion)||!Number.isInteger(localPending)||localPending<0||localPending>1)throw fail(400,'Invalid pilot telemetry.');
  const ready=await pool.query("SELECT to_regclass('app_private.attendance_v83_pilot_telemetry') IS NOT NULL AS ready");
  if(ready.rows[0]?.ready!==true)throw fail(503,'Pilot telemetry storage unavailable.');
  await pool.query("INSERT INTO app_private.attendance_v83_pilot_telemetry (pilot_id,branch_id,received_at,apk_version,local_pending) VALUES ($1,$2,clock_timestamp(),$3,$4) ON CONFLICT (pilot_id) DO UPDATE SET branch_id=EXCLUDED.branch_id,received_at=EXCLUDED.received_at,apk_version=EXCLUDED.apk_version,local_pending=EXCLUDED.local_pending",[EMPLOYEE,device.branch,apkVersion,localPending]);
  return {accepted:true,scope:'HED2073_PILOT'};
 },'device'));
 // Queue issuance is deliberately fail-closed behind a separate switch and
 // a manually installed private receipt ledger. Old clients remain unchanged.
 async function queueTable(db=pool){
  const q=await db.query("SELECT to_regclass('app_private.attendance_pilot_v63_receipts') IS NOT NULL AS ready");
  return q.rows[0]?.ready===true;
 }
 function queueProof(req,key){
  const {grant,captureMs,signature}=req.body??{};
  if(typeof grant!=='string'||grant.length>4096||!Number.isSafeInteger(captureMs)||typeof signature!=='string'||signature.length>512)throw fail(400,'Invalid queued punch proof.');
  // Decode the signed envelope without applying the upload deadline yet:
  // an exact committed receipt must remain recoverable even after a lost ACK.
  const p=decodeDevice(challengeSecret,grant,'queued-punch-v63',0);
  if((p.intent!==undefined&&!['MAIN','BREAK'].includes(p.intent))||p.key!==fingerprintKey(key)||!queueAction(p.action)||!Number.isSafeInteger(p.issuedAt)||
     p.exp!==p.issuedAt+QUEUE_GRANT_MS||!/^[-_a-zA-Z0-9]{32}$/.test(p.nonce??'')||
     !/^[a-f0-9]{64}$/.test(p.tokenHash??'')||captureMs<p.issuedAt||captureMs>p.issuedAt+QUEUE_CAPTURE_MS||
     clock(new Date(captureMs)).date!==p.date)throw fail(403,'Queued punch grant invalid.');
  const payload=queuePayload(grant,captureMs);
  if(!verify('sha256',Buffer.from(payload,'utf8'),key,Buffer.from(signature,'base64')))throw fail(403,'Queued punch signature rejected.');
  return {p,captureMs,stamp:clock(new Date(captureMs)),hash:createHash('sha256').update(payload).digest('hex')};
 }
 async function queueReceipt(client,q){
  const r=(await client.query('SELECT grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date::text AS attendance_date,action,capture_ms::text AS capture_ms,saved_time,outcome FROM app_private.attendance_pilot_v63_receipts WHERE grant_id=$1',[q.p.nonce])).rows[0];
  if(!r)return null;
  if(r.proof_hash!==q.hash||r.employee_id!==EMPLOYEE||r.branch_id!==q.p.branch||r.device_key!==q.p.key||
     r.attendance_date!==q.p.date||r.action!==q.p.action||Number(r.capture_ms)!==q.captureMs||r.saved_time!==q.stamp.time||
     !(q.p.action===REVIEW_ACTION?['PENDING_REVIEW','REVIEWED']:['COMMITTED','REVIEWED']).includes(r.outcome))throw fail(409,'Queued punch receipt conflict; administrator review required.');
  return r.outcome;
 }
 async function putQueueReceipt(client,q,outcome){
  await client.query('INSERT INTO app_private.attendance_pilot_v63_receipts (grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms,saved_time,outcome) VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10)',
   [q.p.nonce,q.hash,EMPLOYEE,q.p.branch,q.p.key,q.p.date,q.p.action,q.captureMs,q.stamp.time,outcome]);
 }
 function queuedAck(q,outcome,employee,device,req){
  const ack={outcome,grantId:q.p.nonce,captureMs:q.captureMs,employeeId:EMPLOYEE,date:q.p.date,action:q.p.action,time:q.stamp.time};
  if(device&&(outcome==='COMMITTED'||outcome==='PENDING_REVIEW')){
   ack.profile={name:typeof employee?.name==='string'&&employee.name.trim()?employee.name.trim().slice(0,200):EMPLOYEE,photo:null};
   if(outcome==='COMMITTED'&&clock(now()).date===q.p.date)ack.profileTicket=encodeDevice(challengeSecret,{kind:'punch-profile-v62',employee:EMPLOYEE,branch:device.branch,key:device.key,
    tokenHash:tokenFingerprint(req.headers.authorization.slice(7)),date:q.p.date,action:q.p.action,time:q.stamp.time,exp:now().getTime()+60000,nonce:randomBytes(24).toString('base64url')});
  }
  return ack;
 }
 // Only the exact out-of-window decision can authorize an unclassified event.
 // This is never an ACTION_FIELDS entry or a normal online challenge.
 const intentEnabled=()=>env.ATTENDANCE_PILOT_INTENT_V66_ENABLED==='1';
 const reviewEnabled=()=>env.ATTENDANCE_PILOT_FLEX_V651_ENABLED==='1';
 async function reviewReady(db=pool){
  if(!reviewEnabled())return false;
  const r=await db.query("SELECT count(*)=2 AS ready FROM pg_constraint WHERE conrelid=to_regclass('app_private.attendance_pilot_v63_receipts') AND convalidated AND conname IN ('v651_action_check','v651_outcome_check')");
  return r.rows[0]?.ready===true;
 }
 async function rejectRecentReview(client,branch,captureMs,all=false){
  const r=await client.query("SELECT 1 FROM app_private.attendance_pilot_v63_receipts WHERE employee_id=$1 AND branch_id=$2 AND capture_ms BETWEEN $3::bigint-29999 AND $3::bigint+29999 AND ($4::boolean OR action='PENDING REVIEW') LIMIT 1",[EMPLOYEE,branch,captureMs,all]);
  if(r.rows.length)throw fail(409,'Recent punch recorded. Wait 30 seconds before scanning again.');
 }
 const challengeHandler=async(req,key,device)=>{
  let action=req.body?.action;const issued=now(),s=clock(issued);
  const row=await rowFor(pool,s.date);
  const canCreate=!row&&!!await creationBranch(pool,s.date);
  if(!row&&!canCreate)throw fail(409,'No eligible attendance row; ask payroll admin to review employee and branch.');
  const automatic=!!device&&req.body?.automatic===true;
  const intent=req.body?.intent;
  if(intent!==undefined){
   if(!['MAIN','BREAK'].includes(intent)||!automatic||req.body?.queuedCapture!==true)throw fail(400,'Explicit intent requires registered automatic queue.');
   if(!intentEnabled()||env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED!=='1'||!await queueTable())throw fail(503,'V6.6 flexible punch is not enabled.');
  }
  if(req.body?.automatic===true&&!device)throw fail(403,'Automatic mode requires registered device.');
  let balanceRoster=null;
  if(automatic){
   if(row&&row.branch_id!==device.branch)throw fail(403,'Registered branch has changed.');
   if(action!==undefined)throw fail(400,'Automatic mode does not accept manual action.');
   const roster=await scheduledRoster(s.date,device.branch);
   balanceRoster=roster;
   const selected=intent===undefined?automaticForBranch(row,s,canCreate,testWindow(device,s.date),roster,device.branch):intentPunch(row,s,canCreate,testWindow(device,s.date),roster,intent,absentRoster(roster)?pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,device.branch):null);
   if(!selected.action){
    if(!(intent===undefined?selected.message===OUTSIDE_WINDOW:selected.review===true)||req.body?.flexibleReview!==true||req.body?.queuedCapture!==true||
       env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED!=='1'||!await queueTable()||!await reviewReady())throw fail(409,selected.message);
    action=REVIEW_ACTION;
   }else action=selected.action;
  }
  if(automatic&&reviewEnabled()&&await reviewReady())await rejectRecentReview(pool,device.branch,issued.getTime(),action===REVIEW_ACTION);
  if(action!==REVIEW_ACTION)validatePunch(action,row,s.minute,testWindow(device,s.date));
  else if(!automatic||req.body?.flexibleReview!==true||req.body?.queuedCapture!==true)throw fail(400,'Review capture requires authorized automatic queue.');
  const smart=!!device&&(req.body?.smart===true||automatic);
  if(action!==REVIEW_ACTION&&smart&&!smartPlan(row,s,canCreate,testWindow(device,s.date)).choices.includes(action))throw fail(409,'Smart punch is not available. Refresh attendance and try again.');
  const response={challenge:action===REVIEW_ACTION||intent!==undefined?null:makeChallenge(challengeSecret,action,s,issued.getTime(),smart,automatic),date:s.date,action,...(intent===undefined?{}:{intent})};
  // Optional display data only; a missing allowance must never block a valid punch.
  if(device&&['MORNING OUT','AFTERNOON OUT','EVENING OUT'].includes(action)&&row?.branch_id===device.branch){
   try{
    if(!automatic)balanceRoster=await scheduledRoster(s.date,device.branch);
    const fallback=absentRoster(balanceRoster)?pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,device.branch):null;
    response.breakReturnSnapshot=breakReturnSnapshot(row,s,balanceRoster,action,fallback);
   }catch{}
  }
  if(device&&action==='MAIN OUT'&&row?.branch_id===device.branch){
   try{response.departureSnapshot=departureSnapshot(row,s);}catch{}
  }
  if(automatic&&req.body?.queuedCapture===true&&env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED==='1'&&await queueTable()){
   // The timestamp is generated after the read-only DB work, immediately
   // before returning the response, to reduce the terminal's clock uncertainty.
   const at=now().getTime();
   if(clock(new Date(at)).date===s.date){
    const p={kind:'queued-punch-v63',employee:EMPLOYEE,branch:device.branch,key:device.key,
     tokenHash:tokenFingerprint(req.headers.authorization.slice(7)),date:s.date,action,...(intent===undefined?{}:{intent}),issuedAt:at,exp:at+QUEUE_GRANT_MS,nonce:randomBytes(24).toString('base64url')};
    response.queueGrant=encodeDevice(challengeSecret,p);
    response.grantId=p.nonce;response.serverTimeMs=at;response.captureWindowMs=QUEUE_CAPTURE_MS;
   }
  }
  if((action===REVIEW_ACTION||intent!==undefined)&&!response.queueGrant)throw fail(409,'Review capture authorization expired; retry.');
  return response;
 };
 app.post(prefix+'challenge',authenticate,run(challengeHandler));
 app.post(prefix+'device/challenge',run(challengeHandler,'device'));
 const punchHandler=async(req,key,device)=>{
  const p=readChallenge(challengeSecret,req.body?.challenge,now().getTime()),signature=req.body?.signature;
  if(typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(req.body.challenge,'utf8'),key,Buffer.from(signature,'base64')))throw fail(403,'Device signature rejected.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await devicePolicy(client,{lock:true});
   if(device&&reviewEnabled()&&await reviewReady(client)){
    await client.query('SELECT pg_advisory_xact_lock($1)',[QUEUE_LOCK]);
    await rejectRecentReview(client,device.branch,now().getTime());
   }
   const employee=device?await activeBranch(client,device.branch,true):null;
   const row=await rowFor(client,p.date,true);
   const branchId=row?row.branch_id:await creationBranch(client,p.date,true);
   const instant=now(),s=clock(instant);
   if(p.date!==s.date||p.exp<instant.getTime())throw fail(409,'Challenge expired; try again.');
   if(p.smart===true&&(!device||!smartPlan(row,s,!!branchId,testWindow(device,s.date)).choices.includes(p.action)))throw fail(409,'Smart punch no longer available. Refresh attendance.');
   if(p.automatic===true&&(!device||automaticForBranch(row,s,!!branchId,testWindow(device,s.date),await scheduledRoster(p.date,device.branch,client,true),device.branch).action!==p.action))throw fail(409,'Automatic operation changed; scan again.');
   const field=validatePunch(p.action,row,s.minute,testWindow(device,s.date)); // field is from fixed allowlist only.
   if(device&&branchId!==device.branch)throw fail(403,'Registered branch has changed.');
   if(!branchId)throw fail(409,'Attendance row or active branch unavailable; ask payroll admin to review.');
   // A verified MAIN IN is the only operation that can insert. Never upsert:
   // a simultaneous admin write or punch wins rather than being overwritten.
   const result=row
    ?await client.query('UPDATE public.attendance SET '+field+'=$1 WHERE employee_id=$2 AND attendance_date=$3::date AND branch_id=$4 AND is_submitted=false RETURNING '+field+' AS saved_time',[s.time,EMPLOYEE,s.date,branchId])
    :await client.query("INSERT INTO public.attendance (employee_id,branch_id,attendance_date,check_in,status,is_submitted) VALUES ($1,$2,$3::date,$4,'Present',false) ON CONFLICT (employee_id,attendance_date) DO NOTHING RETURNING check_in AS saved_time",[EMPLOYEE,branchId,s.date,s.time]);
   if(result.rowCount!==1)throw fail(409,'Attendance changed; no punch saved.');
   await client.query('COMMIT');
   // V6.2 automatic terminals receive a small ACK only after COMMIT.
   // The optional photo is retrieved separately using a short-lived capability
   // bound to this exact authenticated terminal token. No schema change.
   if(device&&p.automatic===true&&req.body?.fastAck===true){
    const name=typeof employee?.name==='string'&&employee.name.trim()?employee.name.trim().slice(0,200):EMPLOYEE;
    const time=String(result.rows[0].saved_time);
    const profileTicket=encodeDevice(challengeSecret,{kind:'punch-profile-v62',employee:EMPLOYEE,branch:device.branch,key:device.key,
     tokenHash:tokenFingerprint(req.headers.authorization.slice(7)),date:s.date,action:p.action,time,exp:now().getTime()+60000,nonce:randomBytes(24).toString('base64url')});
    return {profile:{name,photo:null},profileTicket,employeeId:EMPLOYEE,date:s.date,action:p.action,time,rawTimeOnly:true,created:!row,testWindow:testWindow(device,s.date),insights:null};
   }
   // Only a successful, biometrically signed device punch may return the profile.
   // Photo/name lookup failure must never obscure a committed attendance punch.
   let profile=null;
   if(device){
    profile={name:EMPLOYEE,photo:null};
    try{
     const q=await client.query('SELECT name FROM public.employees WHERE employee_id=$1 AND branch_id=$2',[EMPLOYEE,branchId]);
     if(typeof q.rows[0]?.name==='string'&&q.rows[0].name.trim())profile.name=q.rows[0].name.trim().slice(0,200);
    }catch{}
    try{
     const q=await client.query("SELECT content_type,photo_bytes FROM app_private.employee_photos WHERE employee_id=$1 AND octet_length(photo_bytes)<=524288 AND content_type IN ('image/jpeg','image/png','image/webp')",[EMPLOYEE]);
     const photo=q.rows[0];if(Buffer.isBuffer(photo?.photo_bytes)&&photo.photo_bytes.length>0&&photo.photo_bytes.length<=524288)profile.photo=photo.photo_bytes.toString('base64');
    }catch{}
   }
   let insights=null;
   if(device&&!p.automatic){try{insights=shiftInsights({...row,[field]:String(result.rows[0].saved_time)},s,await scheduledRoster(s.date,branchId,client));}catch{}}
   return {profile,employeeId:EMPLOYEE,date:s.date,action:p.action,time:String(result.rows[0].saved_time),rawTimeOnly:true,created:!row,testWindow:testWindow(device,s.date),insights};
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
 };
 // The queued proof is written exactly once with its receipt in the SAME
 // transaction. A network retry never creates a second attendance operation.
 app.post(prefix+'device/queued-punch',run(async(req,key,device)=>{
  if(env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED!=='1')throw fail(503,'Queued attendance disabled; pending data retained.');
  const q=queueProof(req,key);
  if(q.p.key!==device.key||q.p.branch!==device.branch||q.p.tokenHash!==tokenFingerprint(req.headers.authorization.slice(7)))throw fail(403,'Queued punch belongs to another registration.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await devicePolicy(client,{lock:true});
   await client.query('SELECT pg_advisory_xact_lock($1)',[QUEUE_LOCK]);
   const employee=await activeBranch(client,device.branch,true);
   if(!await queueTable(client))throw fail(503,'Queued attendance ledger unavailable; pending data retained.');
   const prior=await queueReceipt(client,q);
   if(prior){await client.query('COMMIT');return queuedAck(q,prior,employee,device,req);}
   if(q.p.intent!==undefined&&!intentEnabled())throw fail(503,'V6.6 flexible punch disabled; pending data retained.');
   const current=now(),currentStamp=clock(current);
   if(q.captureMs>current.getTime())throw fail(503,'Capture time not yet confirmed; retry shortly.');
   // Only bounded, same-MYT-day captures may post automatically. Late
   // arrivals remain on the terminal for authenticated reconciliation.
   if(q.p.action===REVIEW_ACTION?current.getTime()-q.captureMs>7*86400000:(current.getTime()-q.captureMs>QUEUE_UPLOAD_MS||current.getTime()>q.p.exp||currentStamp.date!==q.p.date))throw fail(409,'Queued punch requires administrator review; capture is too old.');
   const row=await rowFor(client,q.p.date,true);
   const branchId=row?row.branch_id:await creationBranch(client,q.p.date,true);
   if(!branchId||branchId!==device.branch)throw fail(403,'Registered branch has changed.');
   // Existing later entries cannot be retroactively reordered.
   const captureSeconds=clockSeconds(q.stamp.time);
   if(q.p.action!==REVIEW_ACTION&&Object.values(ACTION_FIELDS).some(field=>present(row?.[field])&&(clockSeconds(row[field])===null||clockSeconds(row[field])>captureSeconds)))throw fail(409,'Attendance changed after capture; administrator review required.');
   const roster=await scheduledRoster(q.p.date,device.branch,client,true);
   if(q.p.action===REVIEW_ACTION){
    // Recheck the existing attendance timestamps under the same transaction:
    // a manual/online punch may have landed since issuance.
    if(Object.values(ACTION_FIELDS).some(f=>present(row?.[f])&&clockSeconds(row[f])!==null&&Math.abs(clockSeconds(row[f])-captureSeconds)<30))
     throw fail(409,'Recent punch recorded. Administrator review required.');
    if(!await reviewReady(client))throw fail(503,'Flexible review capture disabled; pending data retained.');
    await rejectRecentReview(client,device.branch,q.captureMs,true);
    // The signed grant was issued exclusively for the out-of-window decision.
    // A later schedule change must never convert this event into payroll.
    await putQueueReceipt(client,q,'PENDING_REVIEW');
    await client.query('COMMIT');
    return queuedAck(q,'PENDING_REVIEW',employee,device,req);
   }
   if(reviewEnabled()&&await reviewReady(client))await rejectRecentReview(client,device.branch,q.captureMs);
   if((q.p.intent===undefined?automaticForBranch(row,q.stamp,!!branchId,testWindow(device,q.p.date),roster,device.branch):intentPunch(row,q.stamp,!!branchId,testWindow(device,q.p.date),roster,q.p.intent,absentRoster(roster)?pilotBranchFallback(env.ATTENDANCE_PILOT_BRANCH_FALLBACKS,device.branch):null)).action!==q.p.action)throw fail(409,'Automatic operation changed; administrator review required.');
   const field=validatePunch(q.p.action,row,q.stamp.minute,testWindow(device,q.p.date));
   const result=row
    ?await client.query('UPDATE public.attendance SET '+field+'=$1 WHERE employee_id=$2 AND attendance_date=$3::date AND branch_id=$4 AND is_submitted=false RETURNING '+field+' AS saved_time',[q.stamp.time,EMPLOYEE,q.p.date,branchId])
    :await client.query("INSERT INTO public.attendance (employee_id,branch_id,attendance_date,check_in,status,is_submitted) VALUES ($1,$2,$3::date,$4,'Present',false) ON CONFLICT (employee_id,attendance_date) DO NOTHING RETURNING check_in AS saved_time",[EMPLOYEE,branchId,q.p.date,q.stamp.time]);
   if(result.rowCount!==1||clockSeconds(result.rows[0]?.saved_time)!==captureSeconds)throw fail(409,'Attendance changed; queued punch not saved.');
   await putQueueReceipt(client,q,'COMMITTED');
   await client.query('COMMIT');
   return queuedAck(q,'COMMITTED',employee,device,req);
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
 },'device','queue'));
 // Admin reconciliation never writes or edits PAYROLL attendance. It records
 // the exact signed pending event as reviewed only after a human explicitly
 // confirms checking payroll. A reviewed grant cannot subsequently auto-post.
 app.post(prefix+'queue-review',authenticate,run(async(req,key)=>{
  if(req.body?.acknowledge!=='REVIEWED_IN_PAYROLL')throw fail(400,'Explicit payroll review acknowledgement required.');
  const q=queueProof(req,key);
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   await client.query('SELECT pg_advisory_xact_lock($1)',[QUEUE_LOCK]);
   if(!await queueTable(client))throw fail(503,'Queued attendance ledger unavailable.');
   let outcome=await queueReceipt(client,q);
   if(q.p.action===REVIEW_ACTION){
    if(!await reviewReady(client))throw fail(503,'Flexible review unavailable.');
    if(outcome==='PENDING_REVIEW'){
     await client.query("UPDATE app_private.attendance_pilot_v63_receipts SET outcome='REVIEWED' WHERE grant_id=$1 AND action='PENDING REVIEW' AND outcome='PENDING_REVIEW'",[q.p.nonce]);outcome='REVIEWED';
    }else if(!outcome){await putQueueReceipt(client,q,'REVIEWED');outcome='REVIEWED';}
   }else if(!outcome){await putQueueReceipt(client,q,'REVIEWED');outcome='REVIEWED';}
   await client.query('COMMIT');
   return queuedAck(q,outcome,null,null,req);
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
 },'adminReview'));
 // Read-only admin inbox and explicit acknowledgement after manual payroll review.
 app.get(prefix+'flex-review/pending',authenticate,run(async()=>{
  if(!await reviewReady())throw fail(503,'Flexible review unavailable.');
  const r=await pool.query("SELECT grant_id,employee_id,branch_id,attendance_date::text AS attendance_date,saved_time,outcome FROM app_private.attendance_pilot_v63_receipts WHERE action='PENDING REVIEW' AND outcome='PENDING_REVIEW' ORDER BY capture_ms ASC LIMIT 200");
  return {pending:r.rows};
 },'adminReview'));
 app.post(prefix+'flex-review',authenticate,run(async(req)=>{
  const {grantId,acknowledge}=req.body??{};
  if(typeof grantId!=='string'||!/^[-_a-zA-Z0-9]{32}$/.test(grantId)||acknowledge!=='REVIEWED_IN_PAYROLL')throw fail(400,'Explicit payroll review acknowledgement required.');
  if(!await reviewReady())throw fail(503,'Flexible review unavailable.');
  const r=await pool.query("UPDATE app_private.attendance_pilot_v63_receipts SET outcome='REVIEWED' WHERE grant_id=$1 AND action='PENDING REVIEW' AND outcome='PENDING_REVIEW' RETURNING grant_id",[grantId]);
  if(r.rowCount!==1)throw fail(409,'Pending review not found or already reviewed.');
  return {outcome:'REVIEWED',grantId};
 },'adminReview'));
 app.post(prefix+'punch',authenticate,run(punchHandler));
 app.post(prefix+'device/punch',run(punchHandler,'device',true));
 // Profile preload is restricted to the same pilot registration, active branch
 // and an unexpired signed queued-capture grant. No arbitrary employee lookup.
 // The returned photo is only a presentation aid, not a punch authorization.
 app.post(prefix+'device/profile-preload',run(async(req,key,device)=>{
  if(env.ATTENDANCE_PILOT_QUEUE_V63_ENABLED!=='1')throw fail(503,'Instant profile preload unavailable.');
  const at=now(),day=clock(at).date;
  const p=decodeDevice(challengeSecret,req.body?.grant,'queued-punch-v63',at.getTime());
  if(p.key!==device.key||p.branch!==device.branch||p.tokenHash!==tokenFingerprint(req.headers.authorization.slice(7))||
     p.date!==day||!Number.isSafeInteger(p.issuedAt)||p.issuedAt>at.getTime()||at.getTime()>p.issuedAt+QUEUE_CAPTURE_MS||p.exp!==p.issuedAt+QUEUE_GRANT_MS||
     !queueAction(p.action)||!/^[-_a-zA-Z0-9]{32}$/.test(p.nonce??''))throw fail(403,'Profile preload authorization invalid.');
  return {profile:await pilotProfile(device.branch),employeeId:EMPLOYEE,date:day};
 },'device'));
 // The ordinary receipt endpoint still requires an exact committed signed punch.
 app.post(prefix+'device/punch-profile',run(async(req,key,device)=>{
  const at=now();
  const ticket=decodeDevice(challengeSecret,req.body?.profileTicket,'punch-profile-v62',at.getTime());
  if(ticket.key!==device.key||ticket.branch!==device.branch||ticket.tokenHash!==tokenFingerprint(req.headers.authorization.slice(7))||
     ticket.date!==clock(at).date||ticket.exp>at.getTime()+60000||!Object.hasOwn(ACTION_FIELDS,ticket.action)||clockSeconds(ticket.time)===null)throw fail(403,'Profile receipt invalid.');
  return {profile:await pilotProfile(device.branch),employeeId:EMPLOYEE,date:ticket.date,action:ticket.action,time:ticket.time};
 },'device'));
 async function pilotProfile(branch){
  const profile={name:EMPLOYEE,photo:null};
  // Only the active employee in the authorized branch can be disclosed.
  const q=await pool.query("SELECT e.name, p.photo_bytes FROM public.employees e JOIN public.branches b ON b.id=e.branch_id AND b.is_active=true LEFT JOIN app_private.employee_photos p ON p.employee_id=e.employee_id AND octet_length(p.photo_bytes)<=524288 AND p.content_type IN ('image/jpeg','image/png','image/webp') WHERE e.employee_id=$1 AND e.branch_id=$2 AND e.is_active=true",[EMPLOYEE,branch]);
  if(q.rows.length!==1)throw fail(403,'Employee or registered branch is no longer active.');
  const employee=q.rows[0];
  if(typeof employee.name==='string'&&employee.name.trim())profile.name=employee.name.trim().slice(0,200);
  if(Buffer.isBuffer(employee.photo_bytes)&&employee.photo_bytes.length>0&&employee.photo_bytes.length<=524288)profile.photo=employee.photo_bytes.toString('base64');
  return profile;
 }
}


