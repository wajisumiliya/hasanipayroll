import { createHash } from 'node:crypto';
import { normalizeEmail, maySend } from './cloudflare-email.js';
import { renderCorporateEmail } from './corporate-email-templates.js';

// An administrator assertion is bound to one exact employee and current address.
// This is not mailbox ownership verification, and never sends a confirmation link.
export function addressHash(employeeId,email) {
  return createHash('sha256').update(JSON.stringify([employeeId,normalizeEmail(email)])).digest('hex');
}
export function isAdminConfirmed(record,employeeId,email) {
  return Boolean(normalizeEmail(email)) && record?.action==='recipient_confirmed' &&
    record.address_hash===addressHash(employeeId,email);
}
export async function getAdminConfirmations(db,ids) {
  if(!ids.length) return new Map();
  const {rows}=await db.query(`
    SELECT DISTINCT ON (detail->>'employee_id') detail->>'employee_id' AS employee_id,
      action,detail->>'address_hash' AS address_hash
    FROM app_private.corporate_email_v1_audit
    WHERE action IN ('recipient_confirmed','recipient_revoked')
      AND detail->>'employee_id'=ANY($1::text[])
    ORDER BY detail->>'employee_id',id DESC`,[ids]);
  return new Map(rows.map(row=>[row.employee_id,row]));
}
export async function sendSmtp2goEmail(config,recipient,category,{fetcher=fetch,authorized,message}={}) {
  const to=normalizeEmail(recipient);
  if(config.provider!=='smtp2go'||authorized!==true||!maySend(config,category,to)||
    category==='password_reset'||!config.smtp2goApiKey) return {status:'blocked',code:'NOT_ELIGIBLE'};
  const payload=message||renderCorporateEmail(category);
  let response,data;
  try {
    response=await fetcher('https://api.smtp2go.com/v3/email/send',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'X-Smtp2go-Api-Key':config.smtp2goApiKey,'Content-Type':'application/json'},
      body:JSON.stringify({sender:config.from.name+' <'+config.from.address+'>',
        to:[to],subject:payload.subject,text_body:payload.text,html_body:payload.html}),
    });
    data=(await response.json())?.data;
  } catch { return {status:'unknown',code:'AMBIGUOUS_RESPONSE'}; }
  // Only an explicit rejection can be retried; acceptance is not delivery.
  if(response.ok&&data?.succeeded===1&&data?.failed===0&&typeof data.email_id==='string'&&data.email_id)
    return {status:'queued',code:'PROVIDER_RESPONSE',messageId:data.email_id.slice(0,250)};
  if(data?.succeeded===0&&data?.failed===1&&response.status<500)
    return response.status===429?{status:'retry',code:'RATE_LIMITED'}:{status:'failed',code:'PROVIDER_REJECTED'};
  return {status:'unknown',code:'AMBIGUOUS_RESPONSE'};
}
