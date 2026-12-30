import test from 'node:test';
import assert from 'node:assert/strict';
import { emailConfig, maySend, sendCloudflareEmail } from '../src/cloudflare-email.js';
import { sendBrevoEmail } from '../src/brevo-email.js';
import { sendSmtp2goEmail } from '../src/smtp2go-email.js';
import { renderCorporateEmail } from '../src/corporate-email-templates.js';

const config=emailConfig({EMAIL_PROVIDER:'brevo',BREVO_API_KEY:'fixture-key',EMAIL_ENABLED:'true',
  EMAIL_TEST_MODE:'false',EMAIL_TEST_RECIPIENT:'admin@example.test'});
const recipient='employee@example.test';
test('Brevo requires only its own key and keeps the pilot and OTP gates',async()=>{
  const f=async()=>{throw new Error('Unexpected provider request')};
  assert.equal(config.configured,true);
  assert.equal(emailConfig({EMAIL_PROVIDER:'brevo',SMTP2GO_API_KEY:'other'}).configured,false);
  assert.equal(maySend({...config,otpEnabled:true},'password_reset',recipient),false);
  for(const blocked of [
    sendBrevoEmail(config,recipient,'announcement',{fetcher:f}),
    sendBrevoEmail({...config,testMode:true},recipient,'announcement',{fetcher:f,authorized:true}),
    sendBrevoEmail({...config,enabled:false},recipient,'announcement',{fetcher:f,authorized:true}),
    sendBrevoEmail({...config,brevoApiKey:''},recipient,'announcement',{fetcher:f,authorized:true}),
    sendBrevoEmail(config,recipient,'test',{fetcher:f,authorized:true}),
    sendCloudflareEmail(config,recipient,'announcement',{fetcher:f,verified:new Set([recipient])}),
    sendSmtp2goEmail(config,recipient,'announcement',{fetcher:f,authorized:true}),
  ]) assert.equal((await blocked).status,'blocked');
});
test('Brevo sends one personalized email using the fixed company sender and original template',async()=>{
  const message=renderCorporateEmail('announcement',{employee:{employee_id:'FIX_E1',name:'Fixture Employee',branch_name:'Fixture Branch'}});
  const result=await sendBrevoEmail(config,recipient,'announcement',{authorized:true,message,fetcher:async(url,options)=>{
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    assert.equal(options.headers['api-key'],'fixture-key');
    assert.equal(options.redirect,'error');
    const payload=JSON.parse(options.body);
    assert.deepEqual(payload.sender,{email:'payroll@hasanione.com',name:'Hasani Group Payroll'});
    assert.deepEqual(payload.to,[{email:recipient}]);
    assert.equal(payload.cc,undefined);assert.equal(payload.bcc,undefined);
    assert.equal(payload.htmlContent,message.html);
    assert.match(payload.textContent,/Dear Fixture Employee,/);
    assert.doesNotMatch(JSON.stringify(payload),/fixture-key/);
    return new Response(JSON.stringify({messageId:'<fixture@example.test>'}),{status:201});
  }});
  assert.deepEqual(result,{status:'queued',code:'PROVIDER_RESPONSE',messageId:'<fixture@example.test>'});
});
test('Brevo rejects errors without leaking details and never resends ambiguous acceptance',async()=>{
  const send=fetcher=>sendBrevoEmail(config,recipient,'announcement',{authorized:true,fetcher});
  assert.equal((await send(async()=>{throw new Error('timeout')})).status,'unknown');
  assert.equal((await send(async()=>new Response('{}',{status:201}))).status,'unknown');
  assert.equal((await send(async()=>new Response('{}',{status:500}))).status,'unknown');
  const error=JSON.stringify({code:'invalid_parameter',message:'sensitive provider error'});
  assert.deepEqual(await send(async()=>new Response(error,{status:400})),{status:'failed',code:'PROVIDER_REJECTED'});
  assert.equal((await send(async()=>new Response(error,{status:408}))).status,'unknown');
  assert.equal((await send(async()=>new Response(error,{status:429}))).status,'failed');
  assert.equal((await send(async()=>new Response(error,{status:429,headers:{'x-sib-ratelimit-reset':'10'}}))).status,'retry');
});
