import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';

export const ACTION_FIELDS = Object.freeze({
  'MAIN IN':'check_in','MAIN OUT':'check_out',
  'MORNING IN':'morning_in','MORNING OUT':'morning_out',
  'AFTERNOON IN':'afternoon_in','AFTERNOON OUT':'afternoon_out',
  'EVENING IN':'overtime_in','EVENING OUT':'overtime_out',
});
const EMPLOYEE='HED2073';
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
 if(!env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY)throw fail(503,'Pilot device key not configured.');
 try{
  const key=createPublicKey({key:Buffer.from(env.ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY,'base64'),format:'der',type:'spki'});
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('key');
  return key;
 }catch{throw fail(503,'Pilot device key configuration invalid.');}
}
const present=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&String(v).trim()!=='-';
export function validatePunch(action,row,minute){
 if(!Object.hasOwn(ACTION_FIELDS,action))throw fail(400,'Invalid punch action.');
 if(!row)throw fail(409,'No attendance row exists for today; ask payroll admin to prepare an unsubmitted row.');
 if(row.is_submitted!==false)throw fail(409,'Attendance is submitted or lock state is unknown.');
 const status=String(row.status??'').trim().toUpperCase();
 if(status&&!['PRESENT','LATE','EARLY OUT','LATE + EARLY OUT'].includes(status))throw fail(409,'Attendance status requires admin review.');
 if(row.is_unpaid===true||row.is_public_holiday===true)throw fail(409,'Special attendance day requires admin review.');
 const field=ACTION_FIELDS[action];
 if(present(row[field]))throw fail(409,'This punch already exists; no overwrite allowed.');
 if(action==='MAIN IN'){
  if(minute<300||minute>=780||present(row.check_out))throw fail(409,'MAIN IN window is 05:00–13:00 MYT.');
 }else if(action==='MAIN OUT'){
  if(minute<840||!present(row.check_in))throw fail(409,'MAIN OUT requires MAIN IN and 14:00–midnight MYT.');
 }else{
  if(!present(row.check_in)||present(row.check_out))throw fail(409,'Live breaks require active MAIN attendance.');
  const [period,direction]=action.split(' ');
  if(direction==='OUT'&&!present(row[ACTION_FIELDS[period+' IN']]))throw fail(409,'Record break IN first.');
  if(direction==='IN'&&['MORNING','AFTERNOON','EVENING'].some(p=>present(row[ACTION_FIELDS[p+' IN']])&&!present(row[ACTION_FIELDS[p+' OUT']])))throw fail(409,'Finish the open break first.');
 }
 return field;
}
const mac=(secret,body)=>createHmac('sha256',secret).update('hasani-pilot-v1:').update(body).digest();
export function makeChallenge(secret,action,stamp,now=Date.now()){
 const payload={v:1,employee:EMPLOYEE,action,date:stamp.date,exp:now+90000,nonce:randomBytes(24).toString('base64url')};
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
export function installAttendancePilot(app,{authenticate,pool,challengeSecret,env=process.env}){
 const run=handler=>async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{const key=requireScope(req,env);if(!challengeSecret)throw fail(503,'Pilot challenge unavailable.');return res.json({ok:true,...await handler(req,key)});}
  catch(e){return res.status(e.status??503).json({ok:false,message:e.status?e.message:'Pilot unavailable; check payroll before retrying.'});}
 };
 async function rowFor(client,date,lock=false){
  const q=await client.query('SELECT to_jsonb(a) AS row FROM public.attendance a JOIN public.employees e ON e.employee_id=a.employee_id AND e.branch_id=a.branch_id WHERE a.employee_id=$1 AND a.attendance_date=$2::date AND e.is_active=true'+(lock?' FOR UPDATE OF a,e':''),[EMPLOYEE,date]);
  return q.rows[0]?.row??null;
 }
 app.get('/api/attendance-pilot/status',authenticate,run(async(req,key)=>{
  const s=clock(),row=await rowFor(pool,s.date);
  return {date:s.date,time:s.time,hasRow:!!row,publicKey:key.export({format:'der',type:'spki'}).toString('base64')};
 }));
 app.post('/api/attendance-pilot/challenge',authenticate,run(async(req)=>{
  const action=req.body?.action,s=clock();
  const row=await rowFor(pool,s.date);validatePunch(action,row,s.minute);
  return {challenge:makeChallenge(challengeSecret,action,s),date:s.date};
 }));
 app.post('/api/attendance-pilot/punch',authenticate,run(async(req,key)=>{
  const p=readChallenge(challengeSecret,req.body?.challenge),signature=req.body?.signature;
  if(typeof signature!=='string'||signature.length>512||!verify('sha256',Buffer.from(req.body.challenge,'utf8'),key,Buffer.from(signature,'base64')))throw fail(403,'Device signature rejected.');
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const row=await rowFor(client,p.date,true),s=clock();
   if(p.date!==s.date||p.exp<Date.now())throw fail(409,'Challenge expired; try again.');
   const field=validatePunch(p.action,row,s.minute); // field is from fixed allowlist only.
   const result=await client.query('UPDATE public.attendance SET '+field+'=$1 WHERE employee_id=$2 AND attendance_date=$3::date AND branch_id=$4 AND is_submitted=false RETURNING '+field+' AS saved_time',[s.time,EMPLOYEE,s.date,row.branch_id]);
   if(result.rowCount!==1)throw fail(409,'Attendance changed; no punch saved.');
   await client.query('COMMIT');
   return {employeeId:EMPLOYEE,date:s.date,action:p.action,time:String(result.rows[0].saved_time),rawTimeOnly:true};
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
 }));
}
