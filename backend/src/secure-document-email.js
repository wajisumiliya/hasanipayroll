import { randomUUID, createHmac } from 'node:crypto';
import { emailConfig, normalizeEmail } from './cloudflare-email.js';
import { employeeEligibility, schemaReady, withTransaction } from './corporate-email-queue.js';
import { addressHash, getAdminConfirmations, isAdminConfirmed } from './smtp2go-email.js';
import { sendBrevoEmail } from './brevo-email.js';
import { renderSecureDocumentEmail } from './corporate-email-templates.js';
import { documentPassword, renderEaPdf, renderPayslipPdf } from './secure-document-pdf.js';

const queue='app_private.secure_document_email_queue';
const audit='app_private.secure_document_email_audit';
const settings='app_private.secure_document_email_settings';
const base='/api/admin/secure-document-email';
const validEmployee=value=>typeof value==='string'&&/^[a-z0-9_.-]{1,100}$/i.test(value);
const validUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const reject=(message,status=400)=>{throw Object.assign(new Error(message),{status});};

export function secureDocumentConfig(env=process.env) {
  const email=emailConfig(env);
  const start=String(env.DOCUMENT_EMAIL_START_AT||'');
  const startAt=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(start)&&Number.isFinite(Date.parse(start))
    ? new Date(start).toISOString():null;
  const bulk=env.DOCUMENT_EMAIL_BULK_ENABLED==='true';
  const pilotId=validEmployee(env.DOCUMENT_EMAIL_PILOT_EMPLOYEE_ID)?env.DOCUMENT_EMAIL_PILOT_EMPLOYEE_ID:null;
  const pilotRecipient=normalizeEmail(env.DOCUMENT_EMAIL_PILOT_RECIPIENT);
  const rawLimit=Number(env.DOCUMENT_EMAIL_DAILY_LIMIT||200);
  const dailyLimit=Number.isInteger(rawLimit)&&rawLimit>=1&&rawLimit<=300?rawLimit:200;
  const enabled=env.DOCUMENT_EMAIL_ENABLED==='true'&&email.provider==='brevo'&&email.enabled&&email.configured&&
    !email.testMode&&Boolean(startAt)&&Boolean(bulk||(pilotId&&pilotRecipient));
  return {email,enabled,startAt,bulk,pilotId,pilotRecipient,dailyLimit};
}
export async function documentSchemaReady(pool) {
  const {rows}=await pool.query("SELECT to_regclass('app_private.secure_document_email_settings') IS NOT NULL AND to_regclass('app_private.secure_document_email_queue') IS NOT NULL AND to_regclass('app_private.secure_document_email_audit') IS NOT NULL AS ready");
  return rows[0]?.ready===true&&await schemaReady(pool);
}
const scoped=(config,employeeId,recipient)=>config.enabled&&(config.bulk||
  (employeeId===config.pilotId&&normalizeEmail(recipient)===config.pilotRecipient));

/** A source is the published DB row, never bytes or a recipient from a browser.
 * Notice creation is authoritative for scheduled payslips; EA updated_at is set
 * by the existing explicit publication transaction and drafts are a separate table.
 */
export async function stageSecureDocuments(pool,config,{limit=100}={}) {
  if(!config.enabled) return 0;
  const {rows}=await pool.query(
    "WITH candidates AS ("+
    " SELECT 'payslip'::text AS kind,p.employee_id,to_char(n.payroll_month,'YYYY-MM') AS period,p.id::text AS source_id,md5(to_jsonb(p)::text) AS source_revision,n.created_at AS event_at"+
    " FROM app_private.payslip_notice_delivery n JOIN public.payroll p ON p.employee_id=n.employee_id AND date_trunc('month',p.period::timestamp)::date=n.payroll_month"+
    " WHERE n.notice_kind='payslip' AND p.is_published AND (p.release_at IS NULL OR p.release_at<=now())"+
    " UNION ALL SELECT 'ea',f.employee_id,f.tax_year::text,f.employee_id||':'||f.tax_year::text,md5(to_jsonb(f)::text),f.updated_at"+
    " FROM public.employee_ea_forms f"+
    ") SELECT c.*,e.email FROM candidates c JOIN public.employees e ON e.employee_id=c.employee_id"+
    " CROSS JOIN "+settings+" s WHERE c.event_at>=GREATEST(s.installed_at,$1::timestamptz)"+
    " AND ($2::boolean OR c.employee_id=$3)"+
    " AND NOT EXISTS(SELECT 1 FROM "+queue+" q WHERE q.kind=c.kind AND q.employee_id=c.employee_id AND q.period=c.period)"+
    " ORDER BY c.event_at,c.kind,c.employee_id LIMIT $4",
    [config.startAt,config.bulk,config.pilotId,limit]);
  let count=0;
  for(const row of rows){
    // In pilot mode a mismatch is recorded as blocked rather than redirected.
    const hashed=normalizeEmail(row.email)?addressHash(row.employee_id,row.email):null;
    const result=await pool.query("WITH inserted AS (INSERT INTO "+queue+
      "(kind,employee_id,period,source_id,source_revision,address_hash) VALUES($1,$2,$3,$4,$5,$6)"+
      " ON CONFLICT(kind,employee_id,period) DO NOTHING RETURNING id)"+
      " INSERT INTO "+audit+"(queue_id,actor,action) SELECT id,'document-worker','staged' FROM inserted",
      [row.kind,row.employee_id,row.period,row.source_id,row.source_revision,hashed]);
    count+=result.rowCount;
  }
  return count;
}
async function currentPublishedSource(db,row,config) {
  let result;
  if(row.kind==='payslip'){
    result=await db.query("SELECT to_jsonb(p) AS data,md5(to_jsonb(p)::text) AS revision,p.id::text AS source_id"+
      " FROM public.payroll p JOIN app_private.payslip_notice_delivery n ON n.employee_id=p.employee_id"+
      " AND n.payroll_month=date_trunc('month',p.period::timestamp)::date CROSS JOIN "+settings+" s"+
      " WHERE p.employee_id=$1 AND to_char(p.period::date,'YYYY-MM')=$2 AND n.notice_kind='payslip' AND p.is_published"+
      " AND (p.release_at IS NULL OR p.release_at<=now()) AND n.created_at>=GREATEST(s.installed_at,$3::timestamptz) FOR SHARE OF p,n",
      [row.employee_id,row.period,config.startAt]);
  }else if(row.kind==='ea'){
    result=await db.query("SELECT to_jsonb(f) AS data,md5(to_jsonb(f)::text) AS revision,f.employee_id||':'||f.tax_year::text AS source_id"+
      " FROM public.employee_ea_forms f CROSS JOIN "+settings+" s WHERE f.employee_id=$1 AND f.tax_year::text=$2"+
      " AND f.updated_at>=GREATEST(s.installed_at,$3::timestamptz) FOR SHARE OF f",[row.employee_id,row.period,config.startAt]);
  }else return null;
  return result.rowCount===1?result.rows[0]:null;
}
async function sourceDocument(db,row,config) {
  const selected=await currentPublishedSource(db,row,config);
  return selected&&selected.source_id===row.source_id&&selected.revision===row.source_revision?selected.data:null;
}

// Existing employee email must be an exact, unique registered payroll login.
// Never use a supplied recipient, newly changed address, CC/BCC, or fallback.
export function accountMatches(account,employeeId,recipient) {
  const to=normalizeEmail(recipient);
  if(!to||account?.employee_id!==employeeId||String(account.role).toLowerCase()!=='employee'||account.is_active!==true) return false;
  const login=normalizeEmail(account.username);
  const email=normalizeEmail(account.email);
  return (login===to||email===to)&&(!login||login===to)&&(!String(account.email??'').trim()||email===to);
}
// A person may have additional distinct payroll logins. Only accounts that
// actually claim the intended address participate in destination ownership.
// Count inactive and cross-employee claims too: ambiguity always fails closed.
export function hasUniqueRegisteredAccount(accounts,employeeId,recipient) {
  const to=normalizeEmail(recipient);
  if(!to||!Array.isArray(accounts))return false;
  const claims=accounts.filter(account=>normalizeEmail(account?.username)===to||normalizeEmail(account?.email)===to);
  return claims.length===1&&accountMatches(claims[0],employeeId,to);
}
async function verifiedRecipient(db,row,config,{allowChanged=false}={}){
  const current=(await employeeEligibility(db,[row.employee_id]))[0];
  const email=normalizeEmail(current?.email);
  // Preserve existing preference and administrator confirmation safeguards.
  if(current?.is_active!==true||current.unique_address!==true||!email||
    !current.enabled_types?.includes('payslip')||!scoped(config,row.employee_id,email))
    return {code:'EMPLOYEE_OR_PREFERENCE_INELIGIBLE'};
  if(!allowChanged&&row.address_hash!==addressHash(row.employee_id,email)) return {code:'ADDRESS_CHANGED'};
  const accounts=await db.query(
    "SELECT username,email,employee_id,role,is_active FROM public.app_user"+
    " WHERE UPPER(TRIM(employee_id))=UPPER(TRIM($1)) OR LOWER(TRIM(username))=$2 OR LOWER(TRIM(email))=$2 FOR SHARE",
    [row.employee_id,email]);
  if(!hasUniqueRegisteredAccount(accounts.rows,row.employee_id,email)) return {code:'REGISTERED_LOGIN_MISMATCH'};
  const confirmations=await getAdminConfirmations(db,[row.employee_id]);
  if(!isAdminConfirmed(confirmations.get(row.employee_id),row.employee_id,email))return {code:'ADDRESS_NOT_CONFIRMED'};
  const result=await db.query('SELECT to_jsonb(e) AS employee FROM public.employees e WHERE employee_id=$1',[row.employee_id]);
  const employee=result.rows[0]?.employee;
  if(result.rowCount!==1||normalizeEmail(employee?.email)!==email) return {code:'ADDRESS_CHANGED'};
  const password=documentPassword(employee);
  if(!password) return {code:'IDENTITY_MISSING_OR_AMBIGUOUS'};
  return {email,employee,password};
}
// Only a definitely unsent queue entry may be reviewed. Keep its unique key,
// attempt budget and audit evidence; never create a replacement queue entry.
async function reviewContext(db,id,config) {
  const result=await db.query('SELECT * FROM '+queue+' WHERE id=$1 FOR UPDATE',[id]);
  const row=result.rows[0];
  if(!row||!['blocked','failed'].includes(row.status)||row.provider_message_id!=null||row.claim_token!=null)
    reject('Only blocked or definitively failed unsent documents can be reviewed.',409);
  const history=await db.query("SELECT 1 FROM "+audit+" WHERE queue_id=$1 AND action IN ('queued','unknown') LIMIT 1",[id]);
  if(history.rowCount)reject('A previous provider outcome may have delivered. Review is not allowed.',409);
  await db.query('SELECT employee_id FROM public.employees WHERE employee_id=$1 FOR SHARE',[row.employee_id]);
  const source=await currentPublishedSource(db,row,config);
  if(!source)reject('No unique, currently released and eligible published document exists.',409);
  const recipient=await verifiedRecipient(db,row,config,{allowChanged:true});
  if(recipient.code)reject('Resolve employee eligibility, registered login, confirmation and identity first: '+recipient.code,409);
  // Bind the review to the same queue, old and new sources and current destination.
  // The server-only HMAC key prevents offline guessing of identity details.
  // A changed HR profile or confirmation destination invalidates the review.
  const address=addressHash(row.employee_id,recipient.email);
  const revision=createHmac('sha256',config.email.brevoApiKey).update(JSON.stringify([
    row.id,row.status,row.source_id,row.source_revision,source.source_id,source.revision,address,
    row.updated_at,recipient.employee
  ])).digest('hex');
  return {row,source,recipient,address,revision};
}

async function recoverInterrupted(pool) {
  await pool.query("WITH changed AS (UPDATE "+queue+" SET status='unknown',outcome_code='INTERRUPTED_SEND',claim_token=NULL,claimed_until=NULL,updated_at=now()"+
    " WHERE status='sending' AND claimed_until<=now() RETURNING id) INSERT INTO "+audit+"(queue_id,actor,action) SELECT id,'document-worker','unknown' FROM changed");
}
async function claim(pool,config) {
  return withTransaction(pool,async db=>{
    // Rolling 24-hour document-attempt budget across concurrent workers.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('hasani-secure-document-email-claim'))");
    const {rows}=await db.query("SELECT count(*)::int AS count FROM "+audit+" WHERE action='claimed' AND occurred_at>=now()-interval '24 hours'");
    if(rows[0].count>=config.dailyLimit) return null;
    const token=randomUUID();
    const result=await db.query("WITH candidate AS (SELECT id FROM "+queue+
      " WHERE status IN ('pending','retry') AND available_at<=now() AND ($1::boolean OR employee_id=$2)"+
      " ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 1), changed AS (UPDATE "+queue+
      " q SET status='sending',attempts=attempts+1,claim_token=$3,claimed_until=now()+interval '5 minutes',updated_at=now()"+
      " FROM candidate c WHERE q.id=c.id RETURNING q.*), logged AS (INSERT INTO "+audit+"(queue_id,actor,action) SELECT id,'document-worker','claimed' FROM changed)"+
      " SELECT * FROM changed",[config.bulk,config.pilotId,token]);
    return result.rows[0]??null;
  });
}
async function finish(pool,row,result) {
  let {status,code,messageId}=result;
  if(status==='retry'&&row.attempts>=5){status='failed';code='RATE_LIMIT_RETRY_EXHAUSTED';}
  await pool.query("WITH changed AS (UPDATE "+queue+
    " SET status=$3,outcome_code=$4,provider_message_id=$5,claim_token=NULL,claimed_until=NULL,updated_at=now(),"+
    " available_at=now()+make_interval(secs=>LEAST(3600,60*power(2,LEAST(attempts,5)))::int)"+
    " WHERE id=$1 AND claim_token=$2 AND status='sending' RETURNING id)"+
    " INSERT INTO "+audit+"(queue_id,actor,action) SELECT id,'document-worker',$3 FROM changed",
    [row.id,row.claim_token,status,code,messageId??null]);
}
export async function drainSecureDocuments(pool,config,{fetcher=fetch,limit=10}={}) {
  if(!config.enabled)return 0;
  await recoverInterrupted(pool);
  let handled=0;
  for(let index=0;index<limit;index++){
    const row=await claim(pool,config);
    if(!row)break;
    let result={status:'blocked',code:'SOURCE_CHANGED_OR_UNPUBLISHED'};
    try{
      const source=await sourceDocument(pool,row,config);
      if(source){
        const recipient=await verifiedRecipient(pool,row,config);
        if(recipient.code) result={status:'blocked',code:recipient.code};
        else{
          let bytes=null;
          try{
            bytes=row.kind==='ea'?await renderEaPdf(source,recipient.password.value):
              await renderPayslipPdf(recipient.employee,source,row.period+'-01',recipient.password.value);
          }catch{result={status:'failed',code:'PDF_GENERATION_FAILED'};}
          if(bytes){
            // Recheck exact source, identity, recipient, confirmation immediately
            // before network transmission. A changed source must be reviewed.
            result=await withTransaction(pool,async db=>{
              // Address confirmation and employee editing lock this employee row.
              // Hold read locks on the source and account during provider submission.
              await db.query('SELECT employee_id FROM public.employees WHERE employee_id=$1 FOR SHARE',[row.employee_id]);
              const freshSource=await sourceDocument(db,row,config);
              const fresh=await verifiedRecipient(db,row,config);
              if(!freshSource||fresh.code||fresh.email!==recipient.email||
                fresh.password.value!==recipient.password.value||fresh.password.type!==recipient.password.type)
                return {status:'blocked',code:'SOURCE_OR_RECIPIENT_CHANGED'};
              const message=renderSecureDocumentEmail(row.kind,{employee:fresh.employee,period:row.period,passwordType:fresh.password.type});
              return sendBrevoEmail(config.email,fresh.email,row.kind,{fetcher,authorized:true,message,
                attachment:{name:(row.kind==='ea'?'EA_':'Payslip_')+row.period+'.pdf',bytes}});
            });
          }
        }
      }
    }catch{result={status:'unknown',code:'PROCESSING_INTERRUPTED'};}
    await finish(pool,row,result);
    handled++;
  }
  return handled;
}
export function startSecureDocumentEmailWorker(pool,env=process.env) {
  if(env.DOCUMENT_EMAIL_ENABLED!=='true')return;
  let running=false;
  const tick=async()=>{
    if(running)return;
    const config=secureDocumentConfig(env);
    if(!config.enabled)return;
    running=true;
    try{
      if(!await documentSchemaReady(pool))return;
      await stageSecureDocuments(pool,config);
      await drainSecureDocuments(pool,config);
    }catch{console.warn('Secure document email worker unavailable; payroll is unaffected.');}
    finally{running=false;}
  };
  void tick();
  setInterval(tick,60000).unref();
}
function fullAdmin(req) {
  if(String(req.user?.role).toLowerCase()!=='admin'||req.user?.admin_scope!=null||
    req.auth?.app_metadata?.staff_scope!=null||req.auth?.app_metadata?.is_reviewer)
    reject('Full payroll administrator access required.',403);
  const user=String(req.user?.username||req.user?.id||'').trim();
  if(!user||user.length>200)reject('Administrator identity unavailable.',403);
  return user;
}
export function installSecureDocumentEmailApi(app,{pool,authenticate,env=process.env}){
  const run=handler=>async(req,res)=>{
    try{
      const user=fullAdmin(req);
      res.set('Cache-Control','private, no-store');
      res.json({ok:true,...await handler(req,user,secureDocumentConfig(env))});
    }catch(error){res.status(error.status||503).json({ok:false,message:error.status?error.message:'Document email is unavailable. Payroll is unaffected.'});}
  };
  app.get(base+'/status',authenticate,run(async(req,user,config)=>{
    const ready=await documentSchemaReady(pool);
    const response={schema_ready:ready,enabled:config.enabled,bulk:config.bulk,provider:config.email.provider,
      daily_limit:config.dailyLimit,rows:[],counts:{}};
    if(!ready)return response;
    const [counts,rows]=await Promise.all([
      pool.query('SELECT status,count(*)::int AS count FROM '+queue+' GROUP BY status'),
      pool.query('SELECT id,kind,employee_id,period,status,outcome_code,attempts,created_at,updated_at FROM '+queue+' ORDER BY created_at DESC,id LIMIT 300')
    ]);
    return {...response,counts:Object.fromEntries(counts.rows.map(r=>[r.status,r.count])),rows:rows.rows};
  }));
  app.post(base+'/review',authenticate,run(async(req,user,config)=>{
    const {id}=req.body??{};
    if(!validUuid(id))reject('Select one document.');
    if(!config.enabled||!await documentSchemaReady(pool))reject('Document sending is disabled.',409);
    return withTransaction(pool,async db=>{
      const {row,source,recipient,revision}=await reviewContext(db,id,config);
      // This is a private administrator preview, not an email attachment.
      const bytes=row.kind==='ea'?await renderEaPdf(source.data,recipient.password.value,{adminPreview:true}):
        await renderPayslipPdf(recipient.employee,source.data,row.period+'-01',recipient.password.value,{adminPreview:true});
      return {revision,employee_id:row.employee_id,kind:row.kind,period:row.period,
        recipient:recipient.email,source_changed:row.source_id!==source.source_id||row.source_revision!==source.revision,
        preview_pdf:bytes.toString('base64')};
    });
  }));
  app.post(base+'/review-retry',authenticate,run(async(req,user,config)=>{
    const {id,revision,confirmed}=req.body??{};
    if(!validUuid(id)||typeof revision!=='string'||!/^[0-9a-f]{64}$/.test(revision)||confirmed!==true)
      reject('Review the current published PDF and explicitly confirm one retry.');
    if(!config.enabled||!await documentSchemaReady(pool))reject('Document sending is disabled.',409);
    await withTransaction(pool,async db=>{
      const reviewed=await reviewContext(db,id,config);
      if(revision!==reviewed.revision)reject('The reviewed source or recipient changed. Open a fresh review.',409);
      const {row,source,address}=reviewed;
      // Preserve the earlier source binding even when the payroll row was replaced.
      await db.query("INSERT INTO "+audit+"(queue_id,actor,action) VALUES($1,$2,$3)",
        [id,user,'reviewed_source:'+row.source_id+':'+row.source_revision+'->'+source.source_id+':'+source.revision]);
      await db.query("UPDATE "+queue+" SET source_id=$2,source_revision=$3,address_hash=$4,status='pending',available_at=now(),outcome_code=NULL,updated_at=now() WHERE id=$1",
        [id,source.source_id,source.revision,address]);
      await db.query("INSERT INTO "+audit+"(queue_id,actor,action) VALUES($1,$2,'manual_review_retry')",[id,user]);
    });
    return {status:'pending'};
  }));
  app.post(base+'/retry',authenticate,run(async(req,user,config)=>{
    const {id,confirmed}=req.body??{};
    if(!validUuid(id)||confirmed!==true)reject('Review and confirm one failed document.');
    if(!config.enabled||!await documentSchemaReady(pool))reject('Document sending is disabled.',409);
    await withTransaction(pool,async db=>{
      const result=await db.query('SELECT * FROM '+queue+' WHERE id=$1 FOR UPDATE',[id]);
      const row=result.rows[0];
      // A queued/unknown provider outcome might already have delivered. Never replay.
      if(!row||!['blocked','failed'].includes(row.status))reject('Only blocked or definitively failed documents can be retried.',409);
      if(!await sourceDocument(db,row,config))reject('The source changed or is no longer published. Review through the payroll portal.',409);
      const current=await verifiedRecipient(db,row,config,{allowChanged:true});
      if(current.code)reject('Resolve recipient confirmation, login, identity and preferences before retrying.',409);
      await db.query("UPDATE "+queue+" SET status='pending',address_hash=$2,attempts=0,available_at=now(),outcome_code=NULL,updated_at=now() WHERE id=$1",
        [id,addressHash(row.employee_id,current.email)]);
      await db.query("INSERT INTO "+audit+"(queue_id,actor,action) VALUES($1,$2,'manual_retry')",[id,user]);
    });
    return {status:'pending'};
  }));
}
