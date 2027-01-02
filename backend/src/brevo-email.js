import { normalizeEmail, maySend } from './cloudflare-email.js';
import { renderCorporateEmail } from './corporate-email-templates.js';

// One recipient per request, with no contacts import, marketing campaign or
// provider verification link. Administrator confirmation is rechecked by the worker.
export async function sendBrevoEmail(config,recipient,category,{fetcher=fetch,authorized,message,attachment}={}) {
  const to=normalizeEmail(recipient);
  if(config.provider!=='brevo'||authorized!==true||!maySend(config,category,to)||
    category==='password_reset'||!config.brevoApiKey) return {status:'blocked',code:'NOT_ELIGIBLE'};
  // Only the server-generated encrypted document worker supplies attachments.
  if(attachment && (!['payslip','ea'].includes(category) || !message ||
      !Buffer.isBuffer(attachment.bytes) || attachment.bytes.length>5*1024*1024 ||
      !attachment.bytes.subarray(0,5).equals(Buffer.from('%PDF-')) ||
      !/^(Payslip_\d{4}-\d{2}|EA_\d{4})\.pdf$/.test(attachment.name)))
    return {status:'blocked',code:'INVALID_ATTACHMENT'};
  const payload=message||renderCorporateEmail(category);
  let response,data;
  try {
    response=await fetcher('https://api.brevo.com/v3/smtp/email',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'api-key':config.brevoApiKey,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({sender:{email:config.from.address,name:config.from.name},
        to:[{email:to}],subject:payload.subject,textContent:payload.text,htmlContent:payload.html,
        ...(attachment?{attachment:[{name:attachment.name,content:attachment.bytes.toString('base64')}]}:{})}),
    });
    data=await response.json();
  } catch { return {status:'unknown',code:'AMBIGUOUS_RESPONSE'}; }
  // The documented 201 + messageId is acceptance, not proof of delivery.
  if(response.status===201&&typeof data?.messageId==='string'&&data.messageId.trim())
    return {status:'queued',code:'PROVIDER_RESPONSE',messageId:data.messageId.slice(0,250)};
  // Do not retry uncertain acceptance, timeouts, quota exhaustion, or malformed replies.
  // Retry only a documented rate-limit rejection with rate-limit headers and error payload.
  const rejected=typeof data?.code==='string'&&typeof data?.message==='string'&&!data?.messageId;
  if(response.status===429&&rejected&&response.headers.get('x-sib-ratelimit-reset')!==null)
    return {status:'retry',code:'RATE_LIMITED'};
  if(response.status>=400&&response.status<500&&response.status!==408&&rejected)
    return {status:'failed',code:'PROVIDER_REJECTED'};
  return {status:'unknown',code:'AMBIGUOUS_RESPONSE'};
}
