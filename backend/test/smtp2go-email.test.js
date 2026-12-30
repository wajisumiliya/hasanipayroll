import test from 'node:test';
import assert from 'node:assert/strict';
import { emailConfig, sendCloudflareEmail, maySend } from '../src/cloudflare-email.js';
import { addressHash, isAdminConfirmed, sendSmtp2goEmail } from '../src/smtp2go-email.js';

const config=emailConfig({EMAIL_PROVIDER:'smtp2go',SMTP2GO_API_KEY:'fixture-key',EMAIL_ENABLED:'true',EMAIL_TEST_MODE:'false',EMAIL_TEST_RECIPIENT:'admin@example.test'});
test('SMTP2GO confirms current employee address only; revoked or changed address fails',()=>{
  const record={action:'recipient_confirmed',address_hash:addressHash('E1','staff@example.test')};
  assert.equal(isAdminConfirmed(record,'E1',' STAFF@example.test '),true);
  assert.equal(isAdminConfirmed(record,'E2','staff@example.test'),false);
  assert.equal(isAdminConfirmed(record,'E1','new@example.test'),false);
  assert.equal(isAdminConfirmed({...record,action:'recipient_revoked'},'E1','staff@example.test'),false);
});
test('SMTP2GO sends no link and requires authorization; OTP and Cloudflare remain separate',async()=>{
  let calls=0;
  const fetcher=async(url,options)=>{
    calls++;
    assert.equal(url,'https://api.smtp2go.com/v3/email/send');
    assert.equal(options.headers['X-Smtp2go-Api-Key'],'fixture-key');
    const payload=JSON.parse(options.body);
    assert.deepEqual(payload.to,['staff@example.test']);
    assert.equal(payload.sender,'Hasani Group Payroll <payroll@hasanione.com>');
    assert.ok(payload.html_body);assert.ok(payload.text_body);
    assert.equal(payload.cc,undefined);assert.equal(payload.bcc,undefined);
    return new Response(JSON.stringify({data:{succeeded:1,failed:0,email_id:'fixture'}}));
  };
  assert.equal((await sendSmtp2goEmail(config,'staff@example.test','announcement',{fetcher})).status,'blocked');
  assert.equal((await sendCloudflareEmail(config,'staff@example.test','announcement',{fetcher,verified:new Set(['staff@example.test'])})).status,'blocked');
  assert.equal(maySend({...config,otpEnabled:true},'password_reset','staff@example.test'),false);
  assert.equal((await sendSmtp2goEmail({...config,testMode:true},'staff@example.test','announcement',{fetcher,authorized:true})).status,'blocked');
  assert.equal(calls,0);
  assert.equal((await sendSmtp2goEmail(config,'staff@example.test','announcement',{fetcher,authorized:true})).status,'queued');
  assert.equal(calls,1);
});
test('SMTP2GO never retries ambiguous outcomes or marks accepted as delivered',async()=>{
  const send=async(fetcher)=>sendSmtp2goEmail(config,'staff@example.test','announcement',{fetcher,authorized:true});
  assert.equal((await send(async()=>{throw Error('timeout')})).status,'unknown');
  assert.equal((await send(async()=>new Response('{}',{status:500}))).status,'unknown');
  assert.equal((await send(async()=>new Response(JSON.stringify({data:{succeeded:0,failed:1}})))).status,'failed');
  assert.equal((await send(async()=>new Response(JSON.stringify({data:{succeeded:0,failed:1}}),{status:429}))).status,'retry');
});
