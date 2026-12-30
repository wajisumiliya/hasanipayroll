import { renderCorporateEmail, renderCorporateOtp } from './corporate-email-templates.js';
export function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const lower = value.trim().toLowerCase();
  return lower.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(lower)
    && !lower.includes('..') ? lower : '';
}
const on = value => value === 'true';
export function emailConfig(env = process.env) {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const token = String(env.CLOUDFLARE_EMAIL_API_TOKEN || '').trim();
  const provider = ['cloudflare','smtp2go','brevo'].includes(env.EMAIL_PROVIDER) ? env.EMAIL_PROVIDER : 'legacy';
  const smtp2goApiKey = String(env.SMTP2GO_API_KEY || '').trim();
  const brevoApiKey = String(env.BREVO_API_KEY || '').trim();
  const cloudflareConfigured = /^[a-f0-9]{32}$/i.test(accountId) && Boolean(token);
  const configured = provider === 'brevo' ? Boolean(brevoApiKey) : provider === 'smtp2go' ? Boolean(smtp2goApiKey) : cloudflareConfigured;
  return {
    provider,
    enabled: on(env.EMAIL_ENABLED), testMode: env.EMAIL_TEST_MODE !== 'false',
    bulkEnabled: on(env.EMAIL_BULK_ENABLED), stageEvents: on(env.EMAIL_EVENT_STAGING),
    otpEnabled: on(env.EMAIL_OTP_ENABLED), testRecipient: normalizeEmail(env.EMAIL_TEST_RECIPIENT),
    accountId, token, smtp2goApiKey, brevoApiKey, configured,
    from: {address:'payroll@hasanione.com', name:'Hasani Group Payroll'},
  };
}
export function maySend(config, category, recipient) {
  return ['cloudflare','smtp2go','brevo'].includes(config.provider) && config.configured && config.enabled &&
    Boolean(normalizeEmail(recipient)) && (category === 'test'
      ? normalizeEmail(recipient) === config.testRecipient
      : !config.testMode && (category !== 'password_reset' || (config.provider === 'cloudflare' && config.otpEnabled)));
}
function endpoint(config, path) {
  if (config.provider !== 'cloudflare' || !config.configured || !/^[a-f0-9]{32}$/i.test(config.accountId)) throw new Error('Cloudflare email is not configured');
  return 'https://api.cloudflare.com/client/v4/accounts/'+config.accountId+path;
}
async function request(config, path, fetcher, body) {
  return fetcher(endpoint(config,path), {
    method: body ? 'POST' : 'GET',
    headers: {Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
    redirect: 'error', signal: AbortSignal.timeout(15000),
    ...(body ? {body:JSON.stringify(body)} : {}),
  });
}
// Fail closed on every page. A manually asserted local verification is not accepted.
export async function verifiedDestinations(config, fetcher = fetch) {
  const addresses = new Set();
  for (let page=1; page<=100; page++) {
    const response = await request(config,'/email/routing/addresses?page='+page+'&per_page=50',fetcher);
    if (!response.ok) throw new Error('Verified destination lookup unavailable');
    const data = await response.json();
    if (data.success !== true || !Array.isArray(data.result)) throw new Error('Invalid destination lookup response');
    for (const row of data.result) {
      const email = normalizeEmail(row.email);
      if (email && typeof row.verified === 'string' && Number.isFinite(Date.parse(row.verified))) addresses.add(email);
    }
    const pages = data.result_info?.total_pages;
    if (Number.isInteger(pages) && pages >= 0 ? page >= pages : data.result.length < 50) return addresses;
  }
  throw new Error('Destination list exceeded safe pagination limit');
}
export async function sendCloudflareEmail(config, recipient, category, {fetcher=fetch, verified, message} = {}) {
  const to = normalizeEmail(recipient);
  if (config.provider !== 'cloudflare' || !maySend(config,category,to) || !verified?.has(to)) return {status:'blocked',code:'NOT_ELIGIBLE'};
  const payload = message || renderCorporateEmail(category);
  let response, data;
  try {
    response = await request(config,'/email/sending/send',fetcher,{from:config.from,to,subject:payload.subject,text:payload.text,html:payload.html});
    data = await response.json();
  } catch { return {status:'unknown',code:'AMBIGUOUS_RESPONSE'}; }
  // Retry only an explicit provider rejection for rate limiting. Never resend on
  // ambiguous timeout/5xx or queued acceptance: the first request may have succeeded.
  if (response.status === 429 && data.success === false) return {status:'retry',code:'RATE_LIMITED'};
  if (!response.ok || data.success !== true) {
    return response.status >= 500 || response.ok
      ? {status:'unknown',code:'AMBIGUOUS_RESPONSE'} : {status:'failed',code:'PROVIDER_REJECTED'};
  }
  const result=data.result || {};
  const has = key => Array.isArray(result[key]) && result[key].some(address=>normalizeEmail(address)===to);
  const status=has('delivered')?'delivered':has('queued')?'queued':
    has('permanent_bounces')?'bounced':has('suppressed_recipients')?'suppressed':'unknown';
  const messageId=typeof result.message_id==='string' ? result.message_id.slice(0,250) : null;
  return {status,code:'PROVIDER_RESPONSE',messageId};
}
export async function sendCorporateOtp(config, {email,otp,expiresMinutes}, fetcher=fetch) {
  if (!maySend(config,'password_reset',email)) throw new Error('Email verification is not enabled');
  const verified=await verifiedDestinations(config,fetcher);
  const result=await sendCloudflareEmail(config,email,'password_reset',{
    fetcher,verified,message:renderCorporateOtp(otp,expiresMinutes),
  });
  if (!['delivered','queued'].includes(result.status)) throw new Error('Verification email delivery unavailable');
}
