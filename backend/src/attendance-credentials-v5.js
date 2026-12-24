import { installAttendancePayrollV53 } from './attendance-payroll-v53.js';
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
const scrypt=promisify(scryptCb);
const error=(status,message)=>Object.assign(new Error(message),{status});
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_. -]{1,128}$/.test(v)&&v.trim()===v;
export function validPin(pin){return typeof pin==='string'&&/^\d{6,8}$/.test(pin)&&!(/^(\d)\1+$/.test(pin))&&!['123456','1234567','12345678','654321','7654321','87654321','012345','123123','111222'].includes(pin);}
export function validCard(card){return typeof card==='string'&&/^(?:[0-9a-fA-F]{2}){4,10}$/.test(card);}
export function unrestrictedAdmin(req){
 const u=req.user??{},m=req.auth?.app_metadata??{};
 return String(u.role).toUpperCase()==='ADMIN'&&u.isActive===true&&u.admin_scope==null&&u.adminScoped!==true&&u.mustChangePassword!==true&&u.must_change_password!==true&&!m.is_reviewer&&m.staff_scope==null;
}
export function cardDigest(key,card){
 if(!Buffer.isBuffer(key)||key.length<32||!validCard(card))throw error(400,'Invalid card or configuration.');
 return createHmac('sha256',key).update('hasani-nfc-v5:').update(card.toUpperCase()).digest('hex');
}
async function derive(pin,salt,key){
 const peppered=createHmac('sha256',key).update('hasani-pin-v5:').update(pin).digest();
 return Buffer.from(await scrypt(peppered,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024}));
}
export async function createPin(pin,key){
 if(!validPin(pin)||!Buffer.isBuffer(key)||key.length<32)throw error(400,'Use a non-obvious 6–8 digit PIN.');
 const salt=randomBytes(16);return {salt:salt.toString('hex'),hash:(await derive(pin,salt,key)).toString('hex')};
}
export async function verifyPin(pin,record,key){
 if(typeof pin!=='string'||!/^\d{6,8}$/.test(pin)||!record||!/^([0-9a-f]{32})$/.test(record.salt)||!/^([0-9a-f]{64})$/.test(record.hash)||!Buffer.isBuffer(key)||key.length<32)return false;
 return timingSafeEqual(await derive(pin,Buffer.from(record.salt,'hex'),key),Buffer.from(record.hash,'hex'));
}
// Administrative acceptance only. No device tokens, biometric identity assertions or payroll writes.
export function installAttendanceCredentialsV5(app,{authenticate,pool,env=process.env,now=()=>Date.now(),isScopedAdmin=()=>false}){
 installAttendancePayrollV53(app,{authenticate,pool,env,now,admin:req=>unrestrictedAdmin(req)&&!isScopedAdmin(req.user),verifyPin,validCard,cardDigest});
 const prefix='/api/attendance-credentials-v5/';
 for(const [url,file] of [['/attendance-enrollment-v5','index.html'],['/attendance-enrollment-v5/style.css','style.css'],['/attendance-enrollment-v5/app.js','app.js']]){
  app.get(url,(_req,res)=>{
   res.set('Cache-Control','no-store');
   if(env.ATTENDANCE_CREDENTIALS_V5_ENABLED!=='1')return res.status(404).send('Enrollment acceptance disabled.');
   return res.sendFile(fileURLToPath(new URL('./attendance-v5-ui/'+file,import.meta.url)));
  });
 }

 const run=fn=>async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
   if(env.ATTENDANCE_CREDENTIALS_V5_ENABLED!=='1')throw error(503,'V5 enrollment acceptance is disabled.');
   if(!unrestrictedAdmin(req)||isScopedAdmin(req.user))throw error(403,'Unrestricted active payroll administrator required.');
   const raw=env.ATTENDANCE_CREDENTIALS_V5_SECRET??'';
   if(!/^[0-9a-fA-F]{64}$/.test(raw))throw error(503,'Credential key is not configured.');
   const key=Buffer.from(raw,'hex'),b=req.body??{};
   if(!id(b.employeeId)||!id(b.branchId))throw error(400,'Employee and branch required.');
   const c=await pool.connect();
   try{
    await c.query('BEGIN');
    const eligible=await c.query('SELECT e.employee_id FROM public.employees e JOIN public.branches b ON b.id=e.branch_id AND b.is_active=true WHERE e.employee_id=$1 AND e.branch_id=$2 AND e.is_active=true FOR UPDATE OF e,b',[b.employeeId,b.branchId]);
    if(eligible.rows.length!==1)throw error(403,'Active employee and assigned branch required.');
    const result=await fn(c,b,key);
    await c.query('COMMIT');return res.status(result.status??200).json(result.body);
   }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
  }catch(e){return res.status(e.status??(e.code==='23505'?409:503)).json({ok:false,message:e.status?e.message:e.code==='23505'?'Card already assigned.':'Enrollment acceptance unavailable.'});}
 };
 const args=b=>[b.employeeId,b.branchId];
 const read=(c,b)=>c.query('SELECT pin_salt AS salt,pin_hash AS hash,card_digest,failures,locked_until FROM app_private.attendance_credentials_v5 WHERE employee_id=$1 AND branch_id=$2 FOR UPDATE',args(b));
 app.post(prefix+'status',authenticate,run(async(c,b)=>{
  const row=(await read(c,b)).rows[0];
  return {body:{ok:true,pinEnrolled:!!row,nfcEnrolled:!!row?.card_digest,faceEnrolled:false,fingerprintEnrolled:false,acceptanceOnly:true}};
 }));
 app.post(prefix+'enroll',authenticate,run(async(c,b,key)=>{
  if(b.card!==undefined&&!validCard(b.card))throw error(400,'Invalid NFC card identifier.');
  const p=await createPin(b.pin,key),card=b.card===undefined?null:cardDigest(key,b.card);
  await c.query('INSERT INTO app_private.attendance_credentials_v5(employee_id,branch_id,pin_salt,pin_hash,card_digest) VALUES($1,$2,$3,$4,$5) ON CONFLICT(employee_id) DO UPDATE SET branch_id=EXCLUDED.branch_id,pin_salt=EXCLUDED.pin_salt,pin_hash=EXCLUDED.pin_hash,card_digest=EXCLUDED.card_digest,failures=0,locked_until=NULL,updated_at=now()',[...args(b),p.salt,p.hash,card]);
  return {body:{ok:true,pinEnrolled:true,nfcEnrolled:!!card,acceptanceOnly:true}};
 }));
 app.post(prefix+'revoke',authenticate,run(async(c,b)=>{
  await c.query('DELETE FROM app_private.attendance_credentials_v5 WHERE employee_id=$1 AND branch_id=$2',args(b));
  return {body:{ok:true,acceptanceOnly:true}};
 }));
 app.post(prefix+'verify',authenticate,run(async(c,b,key)=>{
  if(!['PIN','NFC_PIN'].includes(b.method))throw error(400,'Unsupported method.');
  const row=(await read(c,b)).rows[0],t=now();
  if(!row)return {status:403,body:{ok:false,message:'Credential not accepted.'}};
  if(row.locked_until&&new Date(row.locked_until).getTime()>t)return {status:429,body:{ok:false,message:'Credential temporarily locked.'}};
  const pin=await verifyPin(b.pin,row,key);
  const card=b.method==='PIN'||(!!row.card_digest&&validCard(b.card)&&timingSafeEqual(Buffer.from(row.card_digest,'hex'),Buffer.from(cardDigest(key,b.card),'hex')));
  const verified=pin&&card;
  const count=verified?0:(row.locked_until?0:Number(row.failures))+1;
  await c.query('UPDATE app_private.attendance_credentials_v5 SET failures=$3,locked_until=$4 WHERE employee_id=$1 AND branch_id=$2',[...args(b),count,count>=5?new Date(t+300000):null]);
  return {status:verified?200:403,body:verified?{ok:true,verified:true,acceptanceOnly:true,payrollSaved:false}:{ok:false,message:'Credential not accepted.'}};
 }));
}
