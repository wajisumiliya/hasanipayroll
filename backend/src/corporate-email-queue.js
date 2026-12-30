import { createHash, randomUUID } from 'node:crypto';
import { emailConfig, normalizeEmail, maySend, verifiedDestinations, sendCloudflareEmail } from './cloudflare-email.js';
import { employeeCategories, renderCorporateEmail } from './corporate-email-templates.js';

import { getAdminConfirmations, isAdminConfirmed, sendSmtp2goEmail } from './smtp2go-email.js';
import { sendBrevoEmail } from './brevo-email.js';

const queue='app_private.corporate_email_v1_queue';
const audit='app_private.corporate_email_v1_audit';
const preferences='app_private.corporate_email_v1_preferences';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export async function schemaReady(pool) {
  const result=await pool.query("SELECT to_regclass('app_private.corporate_email_v1_queue') IS NOT NULL AND to_regclass('app_private.corporate_email_v1_preferences') IS NOT NULL AND to_regclass('app_private.corporate_email_v1_settings') IS NOT NULL AND to_regclass('app_private.corporate_email_v1_audit') IS NOT NULL AS ready");
  return result.rows[0]?.ready===true;
}
export async function withTransaction(pool, run) {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const result=await run(client);
    await client.query('COMMIT');
    return result;
  } catch(error) {
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  } finally { client.release(); }
}
export function eligibleEmployee(row, category) {
  return row?.is_active === true && Boolean(normalizeEmail(row.email)) &&
    row.unique_address === true && Array.isArray(row.enabled_types) && row.enabled_types.includes(category);
}
export async function employeeEligibility(db, ids) {
  return (await db.query(`
    SELECT e.employee_id,e.name,e.email,e.branch_id::text AS branch_id,
      coalesce(b.name,e.branch_id::text) AS branch_name,e.is_active,
      coalesce(p.enabled_types,ARRAY[]::text[]) AS enabled_types,
      NOT EXISTS (SELECT 1 FROM public.employees other WHERE other.employee_id<>e.employee_id
        AND lower(trim(other.email))=lower(trim(e.email))) AS unique_address
    FROM public.employees e LEFT JOIN ${preferences} p ON p.employee_id=e.employee_id
      LEFT JOIN public.branches b ON b.id::text=e.branch_id::text
    WHERE e.employee_id=ANY($1::text[]) ORDER BY e.employee_id`,[ids])).rows;
}
export async function addDraft(db,{category,employeeId=null,recipient,reference,sourceId=null,sourceMonth=null,actor,dedupeKey}) {
  const result=await db.query(`
    WITH inserted AS (
      INSERT INTO ${queue}(dedupe_key,category,employee_id,recipient,reference,source_notification_id,source_month,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id
    ), logged AS (
      INSERT INTO ${audit}(queue_id,actor,action) SELECT id,$8,'draft_created' FROM inserted
    ) SELECT id FROM inserted`,[dedupeKey,category,employeeId,recipient,reference,sourceId,sourceMonth,actor]);
  return result.rows[0]?.id ?? null;
}
export function manualKey(category, employeeId, reference) {
  return hash(['manual',category,employeeId,reference.toLowerCase()]);
}
export function sourceKey(category, employeeId, notificationId, month) {
  return hash(category==='payslip'|| category==='payroll_amendment'&&month
    ? ['payroll',category,employeeId,month] : ['source',category,employeeId,notificationId]);
}
export async function stageCorporateEvents(pool,config,{limit=200}={}) {
  if(!['cloudflare','smtp2go','brevo'].includes(config.provider) || !config.stageEvents) return 0;
  // Use the existing durable notification outbox, not a new trigger on payroll.
  // Only events after the explicitly applied migration are eligible. Existing SMTP
  // attempts are not replayed. Payslips must reference an actual released month.
  const result=await pool.query(`
    WITH candidates AS (
      SELECT d.notification_id,d.employee_id,e.email,
        to_char(pd.payroll_month,'YYYY-MM-DD') AS source_month,
        CASE
          WHEN n.notification_type='payslip' AND pd.notice_kind='payslip' THEN 'payslip'
          WHEN n.notification_type='increment' AND pd.notice_kind='increment' THEN 'payroll_amendment'
          WHEN n.notification_type='approval' AND n.title='Leave Approved' THEN 'leave_approved'
          WHEN n.notification_type='rejection' AND n.title='Leave Rejected' THEN 'leave_rejected'
          WHEN n.notification_type='approval' AND n.title='OT Request Approved' THEN 'overtime_approved'
          WHEN n.notification_type=ANY($1::text[]) AND n.notification_type NOT IN ('payslip','payroll_amendment') THEN n.notification_type
          WHEN n.notification_type='information' THEN 'announcement'
          ELSE NULL END AS category,
        n.created_at,p.enabled_types
      FROM app_private.notification_email_delivery d
      JOIN public.app_notifications n ON n.id=d.notification_id
      JOIN public.employees e ON e.employee_id=d.employee_id
      JOIN ${preferences} p ON p.employee_id=e.employee_id
      CROSS JOIN app_private.corporate_email_v1_settings s
      LEFT JOIN app_private.payslip_notice_delivery pd ON pd.notification_id=n.id AND pd.employee_id=e.employee_id
      WHERE d.attempts=0 AND d.completed_at IS NULL AND n.created_at >= s.event_start_at
        AND e.is_active AND e.email IS NOT NULL
        AND (n.audience='employee' AND n.employee_id=e.employee_id OR n.audience='all'
          OR n.audience='branch' AND n.branch_id=e.branch_id::text)
        AND NOT EXISTS(SELECT 1 FROM public.employees other WHERE other.employee_id<>e.employee_id
          AND lower(trim(other.email))=lower(trim(e.email)))
        AND (n.notification_type NOT IN ('payslip','increment') OR EXISTS(
          SELECT 1 FROM public.payroll pr WHERE pr.employee_id=e.employee_id
          AND date_trunc('month',pr.period::timestamp)::date=pd.payroll_month
          AND pr.is_published AND (pr.release_at IS NULL OR pr.release_at<=now())))
    )
    SELECT c.* FROM candidates c
    WHERE c.category=ANY(c.enabled_types)
      AND NOT EXISTS(SELECT 1 FROM ${queue} q WHERE q.employee_id=c.employee_id AND q.category=c.category
        AND (q.source_notification_id=c.notification_id OR (c.source_month IS NOT NULL
          AND q.source_month=c.source_month::date)))
    ORDER BY c.created_at,c.notification_id,c.employee_id LIMIT $2`,[employeeCategories,limit]);
  let staged=0;
  for(const row of result.rows){
    if (!normalizeEmail(row.email) || !row.category) continue;
    const id=await addDraft(pool,{category:row.category,employeeId:row.employee_id,
      recipient:normalizeEmail(row.email),reference:row.source_month||'Existing notification',
      sourceId:row.notification_id,sourceMonth:row.source_month,actor:'event-worker',
      dedupeKey:sourceKey(row.category,row.employee_id,row.notification_id,row.source_month)});
    if(id) staged++;
  }
  return staged;
}
async function sourceStillValid(db,row) {
  if(!row.source_notification_id) return true;
  const result=await db.query(`
    SELECT 1 FROM app_private.notification_email_delivery d
    JOIN public.app_notifications n ON n.id=d.notification_id
    JOIN public.employees e ON e.employee_id=d.employee_id
    WHERE d.notification_id=$1 AND d.employee_id=$2 AND d.attempts=0
      AND (d.completed_at IS NULL OR d.status='corporate_reserved')
      AND (n.audience='employee' AND n.employee_id=e.employee_id OR n.audience='all'
        OR n.audience='branch' AND n.branch_id=e.branch_id::text)
      AND ($3::date IS NULL OR EXISTS(SELECT 1 FROM app_private.payslip_notice_delivery pd
        JOIN public.payroll pr ON pr.employee_id=pd.employee_id
        AND date_trunc('month',pr.period::timestamp)::date=pd.payroll_month
        WHERE pd.notification_id=n.id AND pd.employee_id=e.employee_id AND pd.payroll_month=$3::date
        AND pr.is_published AND (pr.release_at IS NULL OR pr.release_at<=now())))`,
    [row.source_notification_id,row.employee_id,row.source_month]);
  return result.rowCount===1;
}
async function reserveLegacySource(db,row) {
  if(!row.source_notification_id) return true;
  // The legacy SMTP worker updates attempts on claim. Atomically reserve its
  // source before a Cloudflare send so a rollback cannot replay the same email.
  // Retain this reservation even on ambiguous provider outcomes.
  const result=await db.query(`
    UPDATE app_private.notification_email_delivery SET status='corporate_reserved',completed_at=now()
    WHERE notification_id=$1 AND employee_id=$2 AND attempts=0
      AND (completed_at IS NULL OR status='corporate_reserved') RETURNING notification_id`,
      [row.source_notification_id,row.employee_id]);
  return result.rowCount===1;
}
export async function recoverAmbiguous(pool) {
  await pool.query(`
    WITH changed AS (UPDATE ${queue} SET status='unknown',outcome_code='INTERRUPTED_SEND',
      claim_token=NULL,claimed_until=NULL,updated_at=now()
      WHERE status='sending' AND claimed_until<=now() RETURNING id)
    INSERT INTO ${audit}(queue_id,actor,action) SELECT id,'email-worker','unknown' FROM changed`);
}
export async function drainCorporateEmail(pool,config,{fetcher=fetch,limit=20}={}) {
  if(!['cloudflare','smtp2go','brevo'].includes(config.provider)||!config.enabled||!config.configured) return 0;
  // A failure to read verified recipients must not claim or send anything.
  const verified=config.provider==='cloudflare'?await verifiedDestinations(config,fetcher):null;
  await recoverAmbiguous(pool);
  let handled=0;
  for(let i=0;i<limit;i++){
    const token=randomUUID();
    const claim=await pool.query(`
      WITH candidate AS (SELECT id FROM ${queue} WHERE status IN ('approved','retry')
        AND available_at<=now() AND ($1 OR category='test')
        ORDER BY available_at,id FOR UPDATE SKIP LOCKED LIMIT 1),
      changed AS (UPDATE ${queue} q SET status='sending',attempts=attempts+1,claim_token=$2,
        claimed_until=now()+interval '5 minutes',updated_at=now()
        FROM candidate c WHERE q.id=c.id RETURNING q.*),
      logged AS (INSERT INTO ${audit}(queue_id,actor,action) SELECT id,'email-worker','claimed' FROM changed)
      SELECT changed.*,to_char(changed.source_month,'YYYY-MM-DD') AS source_month_iso FROM changed`,[!config.testMode,token]);
    const row=claim.rows[0];
    if(!row) break;
    let result={status:'blocked',code:'NOT_ELIGIBLE'};
    try {
      let current=null;
      let eligible=maySend(config,row.category,row.recipient)&&(['smtp2go','brevo'].includes(config.provider)||verified.has(normalizeEmail(row.recipient)));
      if(row.employee_id){
        current=(await employeeEligibility(pool,[row.employee_id]))[0];
        eligible=eligible&&eligibleEmployee(current,row.category)&&normalizeEmail(current.email)===row.recipient&&
          await sourceStillValid(pool,row);
        if(eligible&&['smtp2go','brevo'].includes(config.provider)) {
          const confirmations=await getAdminConfirmations(pool,[row.employee_id]);
          eligible=isAdminConfirmed(confirmations.get(row.employee_id),row.employee_id,row.recipient);
        }
      } else {
        eligible=eligible&&row.recipient===config.testRecipient&&['test','management_report','device_offline'].includes(row.category);
      }
      if(eligible&&['smtp2go','brevo'].includes(config.provider)) {
        // Do not replay approvals made under the previous provider.
        const approval=await pool.query(`SELECT detail->>'provider' AS provider FROM ${audit}
          WHERE queue_id=$1 AND action='approved' ORDER BY id DESC LIMIT 1`,[row.id]);
        eligible=approval.rows[0]?.provider===config.provider;
      }
      if(eligible && await reserveLegacySource(pool,row)) {
        const message=renderCorporateEmail(row.category,{employee:current,sourceMonth:row.source_notification_id?row.source_month_iso:null});
        result=config.provider==='brevo'
          ?await sendBrevoEmail(config,row.recipient,row.category,{fetcher,authorized:true,message})
          :config.provider==='smtp2go'
            ?await sendSmtp2goEmail(config,row.recipient,row.category,{fetcher,authorized:true,message})
            :await sendCloudflareEmail(config,row.recipient,row.category,{fetcher,verified,message});
      }
    } catch { result={status:'unknown',code:'PROCESSING_INTERRUPTED'}; }
    if(result.status==='retry' && row.attempts>=5) result={status:'failed',code:'RATE_LIMIT_RETRY_EXHAUSTED'};
    await pool.query(`
      WITH changed AS (UPDATE ${queue} SET status=$3,outcome_code=$4,provider_message_id=$5,
        available_at=now()+make_interval(secs=>LEAST(3600,60*power(2,LEAST(attempts,5)))::int),
        claim_token=NULL,claimed_until=NULL,updated_at=now()
        WHERE id=$1 AND claim_token=$2 AND status='sending' RETURNING id)
      INSERT INTO ${audit}(queue_id,actor,action,detail)
        SELECT id,'email-worker',$3,jsonb_build_object('outcome',$4) FROM changed`,
      [row.id,token,result.status,result.code,result.messageId??null]);
    handled++;
  }
  return handled;
}
export function startCorporateEmailWorker(pool,env=process.env) {
  // Off by default. No DDL, provider calls or queue processing in the default configuration.
  if(!['cloudflare','smtp2go','brevo'].includes(env.EMAIL_PROVIDER)) return;
  let running=false;
  const tick=async()=>{
    if(running) return;
    const config=emailConfig(env);
    if(!config.stageEvents&&!config.enabled) return;
    running=true;
    try {
      if(!await schemaReady(pool)) return;
      await stageCorporateEvents(pool,config);
      await drainCorporateEmail(pool,config);
    } catch { console.warn('Corporate email worker unavailable; payroll is unaffected.'); }
    finally { running=false; }
  };
  void tick();
  setInterval(tick,60000).unref();
}
