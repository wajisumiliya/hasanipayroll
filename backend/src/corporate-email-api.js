import { emailConfig, normalizeEmail, verifiedDestinations, maySend } from './cloudflare-email.js';
import { categoryTemplates, employeeCategories, manualCategories, staffCategories, renderCorporateEmail } from './corporate-email-templates.js';
import { schemaReady, employeeEligibility, eligibleEmployee, addDraft, manualKey, withTransaction, stageCorporateEvents } from './corporate-email-queue.js';

import { addressHash, getAdminConfirmations, isAdminConfirmed } from './smtp2go-email.js';

const base='/api/admin/corporate-email';
const queue='app_private.corporate_email_v1_queue';
const audit='app_private.corporate_email_v1_audit';
const prefs='app_private.corporate_email_v1_preferences';
const validUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const validEmployee=value=>typeof value==='string'&&/^[a-z0-9_.-]{1,100}$/i.test(value);
function reject(message,status=400){throw Object.assign(new Error(message),{status});}
function actor(req) {
  if(String(req.user?.role).toLowerCase()!=='admin'||req.user?.admin_scope!=null||
      req.auth?.app_metadata?.staff_scope!=null||req.auth?.app_metadata?.is_reviewer) reject('Full payroll administrator access required.',403);
  const identity=String(req.user?.username||req.user?.id||req.auth?.sub||'').trim();
  if(!identity||identity.length>200) reject('Administrator identity unavailable.',403);
  return identity;
}
function idList(value,max=100) {
  if(!Array.isArray(value)||!value.length||value.length>max||value.some(id=>!validUuid(id))) reject('Select valid queue items.');
  return [...new Set(value)];
}
function schedule(value) {
  if(value==null||value==='') return new Date();
  const date=new Date(value);
  if(!Number.isFinite(date.valueOf())||date.valueOf()<Date.now()-60000||date.valueOf()>Date.now()+30*86400000) reject('Choose a schedule within the next 30 days.');
  return date;
}
export function installCorporateEmailApi(app,{pool,authenticate,env=process.env,fetcher=fetch}) {
  const run=(handler,{requiresSchema=true}={})=>async(req,res)=>{
    try {
      const user=actor(req);
      res.set('Cache-Control','no-store');
      if(requiresSchema&&!await schemaReady(pool)) reject('Email schema is not installed. Apply the approved migration first.',503);
      res.json({ok:true,...await handler(req,user,emailConfig(env))});
    } catch(error) {
      res.status(error.status||503).json({ok:false,message:error.status?error.message:'Corporate email is unavailable. Payroll is unaffected.'});
    }
  };
  app.get(base+'/status',authenticate,run(async(req,user,config)=>{
    const ready=await schemaReady(pool);
    const result={schema_ready:ready,provider:config.provider,configured:config.configured,
      enabled:config.enabled,test_mode:config.testMode,bulk_enabled:config.bulkEnabled,
      event_staging:config.stageEvents,otp_enabled:config.otpEnabled,test_recipient_set:Boolean(config.testRecipient),
      sender:config.from.address,counts:{},rows:[],templates:Object.entries(categoryTemplates).map(([id,[title]])=>({id,title,
        employee:employeeCategories.includes(id),manual:manualCategories.includes(id),staff:staffCategories.includes(id)}))};
    if(!ready) return result;
    const counts=await pool.query(`SELECT status,count(*)::int AS count FROM ${queue} GROUP BY status`);
    result.counts=Object.fromEntries(counts.rows.map(row=>[row.status,row.count]));
    result.rows=(await pool.query(`SELECT id,category,employee_id,recipient,reference,status,available_at,attempts,
      created_at,created_by,approved_at,approved_by,outcome_code FROM ${queue} ORDER BY created_at DESC,id LIMIT 200`)).rows;
    return result;
  },{requiresSchema:false}));
  app.get(base+'/preview',authenticate,run(async(req)=>{
    let category=String(req.query.category||'');
    let employeeId=String(req.query.employee_id||''), sourceMonth=null, queued=null;
    const queueId=String(req.query.queue_id||'');
    if(queueId){
      if(!validUuid(queueId)||employeeId) reject('Choose a valid queued email.');
      if(!await schemaReady(pool)) reject('Email schema is not installed.',503);
      queued=(await pool.query(`SELECT category,employee_id,recipient,source_notification_id,
        to_char(source_month,'YYYY-MM-DD') AS source_month FROM ${queue} WHERE id=$1`,[queueId])).rows[0];
      if(!queued) reject('Email record not found.',404);
      category=queued.category;employeeId=queued.employee_id||'';
      sourceMonth=queued.source_notification_id?queued.source_month:null;
    }
    if(!Object.hasOwn(categoryTemplates,category)&&category!=='test'||category==='password_reset') reject('Choose a valid email template.');
    let employee=null;
    if(employeeId){
      if(!validEmployee(employeeId)||!employeeCategories.includes(category)) reject('Choose an employee email template.');
      if(!queued&&!await schemaReady(pool)) reject('Email schema is not installed.',503);
      employee=(await employeeEligibility(pool,[employeeId]))[0];
      if(!employee) reject('Employee not found.',404);
      if(queued&&normalizeEmail(employee.email)!==queued.recipient) reject('Employee email has changed. Review the recipient.',409);
    }
    const {subject,text,preview}=renderCorporateEmail(category,{employee,sourceMonth});
    return {subject,text,body:preview.body,show_portal:preview.showPortal,greeting:preview.greeting,details:preview.details};
  },{requiresSchema:false}));
  app.get(base+'/recipients',authenticate,run(async(req,user,config)=>{
    const search=String(req.query.search||'').trim().slice(0,100);
    const branch=String(req.query.branch||'').trim().slice(0,100);
    const rows=(await pool.query(`
      SELECT e.employee_id,e.name,e.email,e.branch_id::text AS branch_id,e.is_active,
        coalesce(p.enabled_types,ARRAY[]::text[]) AS enabled_types,
        NOT EXISTS(SELECT 1 FROM public.employees other WHERE other.employee_id<>e.employee_id
          AND lower(trim(other.email))=lower(trim(e.email))) AS unique_address
      FROM public.employees e LEFT JOIN ${prefs} p ON p.employee_id=e.employee_id
      WHERE ($1='' OR position(lower($1) in lower(e.employee_id||' '||coalesce(e.name,'')||' '||coalesce(e.email,'')))>0)
        AND ($2='' OR e.branch_id::text=$2) ORDER BY e.is_active DESC,e.employee_id LIMIT 500`,[search,branch])).rows;
    let verified=null;
    if(req.query.verify==='true'&&config.provider==='cloudflare'&&config.configured){
      try{verified=await verifiedDestinations(config,fetcher);}catch{/* fail closed */}
    }
    const adminMode=['smtp2go','brevo'].includes(config.provider);
    const confirmations=adminMode?await getAdminConfirmations(pool,rows.map(row=>row.employee_id)):new Map();
    return {verification_available:adminMode||verified!==null,rows:rows.map(row=>({...row,
      verification:!normalizeEmail(row.email)?(row.email?'invalid':'missing'):
        !row.unique_address?'duplicate':adminMode?(isAdminConfirmed(confirmations.get(row.employee_id),row.employee_id,row.email)?'admin_confirmed':'admin_required'):verified===null?'unknown':verified.has(normalizeEmail(row.email))?'verified':'unverified'}))};
  }));
  app.post(base+'/recipient-confirmation',authenticate,run(async(req,user,config)=>{
    if(!['smtp2go','brevo'].includes(config.provider)) reject('Administrator confirmation is not available for this provider.',409);
    const {employee_id:employeeId,expected_email:expectedEmail,confirmed}=req.body||{};
    if(!validEmployee(employeeId)||typeof confirmed!=='boolean'||!normalizeEmail(expectedEmail))
      reject('Select an employee and confirm the current email address.');
    await withTransaction(pool,async(db)=>{
      await db.query('SELECT employee_id FROM public.employees WHERE employee_id=$1 FOR UPDATE',[employeeId]);
      const employee=(await employeeEligibility(db,[employeeId]))[0];
      if(!employee||normalizeEmail(employee.email)!==normalizeEmail(expectedEmail))
        reject('Employee email has changed. Refresh and review the address.',409);
      if(confirmed&&(employee.is_active!==true||employee.unique_address!==true))
        reject('An active employee with a unique email address is required.',409);
      await db.query(`INSERT INTO ${audit}(actor,action,detail) VALUES($1,$2,
        jsonb_build_object('employee_id',$3::text,'address_hash',$4::text))`,
        [user,confirmed?'recipient_confirmed':'recipient_revoked',employeeId,addressHash(employeeId,employee.email)]);
    });
    return {verification:confirmed?'admin_confirmed':'admin_required'};
  }));
  app.post(base+'/preferences',authenticate,run(async(req,user)=>{
    const {employee_id:employeeId,enabled_types:types}=req.body||{};
    if(!validEmployee(employeeId)||!Array.isArray(types)||types.length>employeeCategories.length||
      types.some(type=>!employeeCategories.includes(type))) reject('Invalid employee email preferences.');
    await withTransaction(pool,async(db)=>{
      const existing=await employeeEligibility(db,[employeeId]);
      if(!existing.length) reject('Employee not found.',404);
      await db.query(`INSERT INTO ${prefs}(employee_id,enabled_types,updated_by)
        VALUES($1,$2,$3) ON CONFLICT(employee_id) DO UPDATE SET enabled_types=EXCLUDED.enabled_types,
        updated_at=now(),updated_by=EXCLUDED.updated_by`,[employeeId,[...new Set(types)],user]);
      await db.query(`INSERT INTO ${audit}(actor,action,detail) VALUES($1,'preferences_changed',
        jsonb_build_object('employee_id',$2::text,'enabled_types',$3::text[]))`,[user,employeeId,[...new Set(types)]]);
    });
    return {};
  }));
  app.post(base+'/draft',authenticate,run(async(req,user,config)=>{
    const {category,reference,employee_ids:ids,confirmed}=req.body||{};
    if(category==='test'){
      if(!config.testRecipient) reject('Set EMAIL_TEST_RECIPIENT in Render first.');
      if(!validUuid(reference)) reject('A unique test reference is required.');
      const id=await addDraft(pool,{category,recipient:config.testRecipient,reference:'Connectivity test',actor:user,dedupeKey:manualKey(category,config.testRecipient,reference)});
      return {created:id?1:0,skipped:id?0:1};
    }
    if(confirmed!==true||(!manualCategories.includes(category)&&!staffCategories.includes(category))||
      typeof reference!=='string'||!/^[a-z0-9][a-z0-9_.:/ -]{0,79}$/i.test(reference)) reject('Confirm the source event and enter a valid reference. Payslips are staged from released payroll only.');
    if(staffCategories.includes(category)){
      if(!config.testRecipient) reject('Set EMAIL_TEST_RECIPIENT to the authorized management recipient.');
      const id=await addDraft(pool,{category,recipient:config.testRecipient,reference,actor:user,dedupeKey:manualKey(category,config.testRecipient,reference)});
      return {created:id?1:0,skipped:id?0:1};
    }
    if(!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>!validEmployee(id))) reject('Select up to 100 employees.');
    const distinct=[...new Set(ids)];
    return withTransaction(pool,async(db)=>{
      const employees=await employeeEligibility(db,distinct);
      let created=0;
      for(const row of employees){
        if(!eligibleEmployee(row,category)) continue;
        const id=await addDraft(db,{category,employeeId:row.employee_id,recipient:normalizeEmail(row.email),
          reference,actor:user,dedupeKey:manualKey(category,row.employee_id,reference)});
        if(id)created++;
      }
      return {created,skipped:distinct.length-created};
    });
  }));
  app.post(base+'/stage',authenticate,run(async(req,user,config)=>{
    if(!['cloudflare','smtp2go','brevo'].includes(config.provider)||!config.stageEvents) reject('Event staging is disabled in Render.',409);
    return {created:await stageCorporateEvents(pool,config)};
  }));
  app.post(base+'/approve',authenticate,run(async(req,user,config)=>{
    const ids=idList(req.body?.ids);
    if(req.body?.confirmed!==true) reject('Review and confirm the selected recipients and templates.');
    if(!config.enabled||!['cloudflare','smtp2go','brevo'].includes(config.provider)||!config.configured) reject('Sending is disabled or not configured.',409);
    if(ids.length>1&&!config.bulkEnabled) reject('Bulk approval is disabled.',409);
    const when=schedule(req.body?.scheduled_at);
    const verified=config.provider==='cloudflare'?await verifiedDestinations(config,fetcher):null;
    return withTransaction(pool,async(db)=>{
      const rows=(await db.query(`SELECT id,recipient,category,employee_id,status FROM ${queue} WHERE id=ANY($1::uuid[]) FOR UPDATE`,[ids])).rows;
      if(rows.length!==ids.length||rows.some(row=>row.status!=='draft'||!maySend(config,row.category,row.recipient)||(verified!==null&&!verified.has(normalizeEmail(row.recipient))))) reject('One or more items are not eligible for approval. Check verified recipients and test mode.',409);
      const employees=await employeeEligibility(db,rows.filter(r=>r.employee_id).map(r=>r.employee_id));
      const confirmations=['smtp2go','brevo'].includes(config.provider)?await getAdminConfirmations(db,employees.map(e=>e.employee_id)):new Map();
      for(const row of rows){
        if(row.employee_id){
          const employee=employees.find(e=>e.employee_id===row.employee_id);
          if(!eligibleEmployee(employee,row.category)||normalizeEmail(employee.email)!==row.recipient) reject('Employee email or preference has changed.',409);
          if(['smtp2go','brevo'].includes(config.provider)&&!isAdminConfirmed(confirmations.get(row.employee_id),row.employee_id,row.recipient))
            reject('Administrator confirmation required for this employee email.',409);
        } else if(row.recipient!==config.testRecipient) reject('Configured management or test recipient has changed.',409);
      }
      await db.query(`WITH changed AS (UPDATE ${queue} SET status='approved',approved_by=$2,approved_at=now(),
        available_at=$3,updated_at=now() WHERE id=ANY($1::uuid[]) RETURNING id)
        INSERT INTO ${audit}(queue_id,actor,action,detail) SELECT id,$2,'approved',jsonb_build_object('provider',$4::text) FROM changed`,[ids,user,when,config.provider]);
      return {approved:rows.length};
    });
  }));
  app.post(base+'/cancel',authenticate,run(async(req,user)=>{
    const ids=idList(req.body?.ids);
    const result=await pool.query(`WITH changed AS (UPDATE ${queue} SET status='cancelled',updated_at=now()
      WHERE id=ANY($1::uuid[]) AND status IN ('draft','approved','retry') RETURNING id),
      logged AS (INSERT INTO ${audit}(queue_id,actor,action) SELECT id,$2,'cancelled' FROM changed)
      SELECT id FROM changed`,[ids,user]);
    return {cancelled:result.rows.length};
  }));
  app.get(base+'/audit',authenticate,run(async(req)=>{
    const id=String(req.query.id||'');
    if(id&&!validUuid(id)) reject('Invalid email record.');
    return {rows:(await pool.query(`SELECT queue_id,actor,action,occurred_at,detail FROM ${audit}
      WHERE ($1::uuid IS NULL OR queue_id=$1) ORDER BY occurred_at DESC,id DESC LIMIT 200`,[id||null])).rows};
  }));
}
