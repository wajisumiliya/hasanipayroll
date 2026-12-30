import assert from 'node:assert/strict';
import test from 'node:test';
import { emailConfig, maySend, verifiedDestinations, sendCloudflareEmail, sendCorporateOtp, normalizeEmail } from '../src/cloudflare-email.js';
import { categoryTemplates, employeeCategories, renderCorporateEmail, renderCorporateOtp } from '../src/corporate-email-templates.js';
import { drainCorporateEmail, eligibleEmployee, manualKey, sourceKey, stageCorporateEvents } from '../src/corporate-email-queue.js';
import { installCorporateEmailApi } from '../src/corporate-email-api.js';
const addr='pilot@example.test', other='employee@example.test';
const env={EMAIL_PROVIDER:'cloudflare',CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_EMAIL_API_TOKEN:'fixture-secret',EMAIL_TEST_RECIPIENT:addr};
const config=emailConfig({...env,EMAIL_ENABLED:'true'});
const verified=new Set([addr]);
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const dest=(...emails)=>reply({success:true,result:emails.map(email=>({email,verified:'2026-12-30T00:00:00Z'})),result_info:{total_pages:1}});
test('default is legacy, disabled, test-only and does not call provider or database',async()=>{
  const defaults=emailConfig({});
  assert.equal(defaults.provider,'legacy');assert.equal(defaults.enabled,false);assert.equal(defaults.testMode,true);
  const never=()=>assert.fail('Unexpected access');
  assert.equal(await drainCorporateEmail({query:never},defaults,{fetcher:never}),0);
  assert.equal(await stageCorporateEvents({query:never},defaults),0);
  assert.equal(maySend(config,'test',addr),true);
  assert.equal(maySend(config,'test',other),false);
  assert.equal(maySend(config,'payslip',addr),false);
  assert.equal(maySend(emailConfig({...env,EMAIL_ENABLED:'TRUE'}),'test',addr),false);
});
test('strict address validation rejects header injection and shared list syntax',()=>{
  assert.equal(normalizeEmail('  PILOT@example.test '),addr);
  for(const value of ['a@b','a@b.com,c@d.com','a@b.com\r\nBcc:x@y.com','Name <a@b.com>','a..b@example.com']) assert.equal(normalizeEmail(value),'');
});
test('all fourteen templates exist, queued templates omit private payroll detail and passwords',()=>{
  assert.equal(Object.keys(categoryTemplates).length,14);
  for(const category of Object.keys(categoryTemplates).filter(k=>k!=='password_reset')){
    const m=renderCorporateEmail(category);
    assert.match(m.html,/HASANI GROUP/);assert.match(m.text,/Hasani Payroll Management/);
    assert.match(m.html,/https:\/\/www.hasanione.com\/payroll\//);
    assert.doesNotMatch(m.html,/\bRM\s*\d|salary amount|<script/i);
  }
  assert.throws(()=>renderCorporateEmail('password_reset'));
  assert.throws(()=>renderCorporateOtp('<script>',5));
  assert.match(renderCorporateOtp('123456',5).text,/123456/);
});
test('corporate template uses original logo, responsive email layout and secure portal action',()=>{
  for (const category of ['test', ...Object.keys(categoryTemplates).filter(k=>k!=='password_reset')]) {
    const m=renderCorporateEmail(category);
    assert.match(m.html,/https:\/\/hasanihub\.onrender\.com\/payroll\/assets\/assets\/hasani_books_logo_card\.jpg/);
    assert.match(m.html,/alt="Hasani Books"/);
    assert.match(m.html,/max-width:600px/);
    assert.match(m.html,/name="viewport"/);
    assert.match(m.html,/Private &amp; confidential/);
    assert.equal(m.preview.showPortal,category!=='test');
    assert.ok(m.text.includes(m.preview.body));
    assert.equal(m.html.includes('Open payroll portal'),category!=='test');
    assert.equal(m.html.includes('https://www.hasanione.com/payroll/'),category!=='test');
  }
  const otp=renderCorporateOtp('123456',5);
  assert.match(otp.html,/alt="Hasani Books"/);
  assert.match(otp.html,/123456/);
  assert.doesNotMatch(otp.html,/Open payroll portal/);
});
test('verified destination pagination uses account-level API and ignores pending addresses',async()=>{
  let calls=0;
  const result=await verifiedDestinations(config,async(url,options)=>{
    calls++;assert.match(url,/\/email\/routing\/addresses\?page=/);
    assert.equal(options.headers.Authorization,'Bearer fixture-secret');
    assert.equal(options.redirect,'error');
    return reply({success:true,result:[{email:calls===1?addr:other,verified:'2026-12-30T00:00:00Z'},{email:'pending@example.test',verified:null}],result_info:{total_pages:2}});
  });
  assert.deepEqual([...result],[addr,other]);assert.equal(calls,2);
});
test('failed provider verification fails closed; no send for unverified or nonpilot email',async()=>{
  await assert.rejects(verifiedDestinations(config,async()=>reply({success:false},403)));
  const never=()=>assert.fail('Unexpected fetch');
  assert.equal((await sendCloudflareEmail(config,addr,'test',{verified:new Set(),fetcher:never})).status,'blocked');
  assert.equal((await sendCloudflareEmail(config,other,'test',{verified,fetcher:never})).status,'blocked');
  assert.equal((await sendCloudflareEmail(config,addr,'payslip',{verified,fetcher:never})).status,'blocked');
});
test('Cloudflare sender uses documented endpoint, one recipient and safe name',async()=>{
  const result=await sendCloudflareEmail(config,addr,'test',{verified,fetcher:async(url,options)=>{
    assert.match(url,/\/email\/sending\/send$/);assert.equal(options.method,'POST');
    const body=JSON.parse(options.body);assert.deepEqual(body.from,{address:'payroll@hasanione.com',name:'Hasani Group Payroll'});
    assert.equal(body.to,addr);assert.ok(body.html&&body.text);assert.ok(!body.cc&&!body.bcc&&!body.attachments);
    return reply({success:true,result:{message_id:'message-1',delivered:[addr]}});
  }});
  assert.deepEqual(result,{status:'delivered',code:'PROVIDER_RESPONSE',messageId:'message-1'});
});
test('queued provider acceptance is separate from delivery, and ambiguous responses are not retryable',async()=>{
  const run=fetcher=>sendCloudflareEmail(config,addr,'test',{verified,fetcher});
  for(const [field,status] of [['queued','queued'],['permanent_bounces','bounced'],['suppressed_recipients','suppressed']]){
    assert.equal((await run(async()=>reply({success:true,result:{[field]:[addr]}}))).status,status);
  }
  assert.equal((await run(async()=>reply({success:true,result:{}}))).status,'unknown');
  assert.equal((await run(async()=>{throw Error('timeout');})).status,'unknown');
  assert.equal((await run(async()=>reply({success:false},500))).status,'unknown');
  assert.equal((await run(async()=>reply({success:false},429))).status,'retry');
  assert.equal((await run(async()=>reply({success:false},403))).status,'failed');
});
test('OTP is separately gated, never redirected to test email, and never falls back',async()=>{
  const never=()=>assert.fail('Unexpected fetch');
  await assert.rejects(sendCorporateOtp(config,{email:other,otp:'123456',expiresMinutes:5},never));
  const live=emailConfig({...env,EMAIL_ENABLED:'true',EMAIL_TEST_MODE:'false',EMAIL_OTP_ENABLED:'true'});
  let calls=0;
  await sendCorporateOtp(live,{email:other,otp:'123456',expiresMinutes:5},async(url,options)=>{
    calls++;
    if(url.includes('/routing/'))return dest(other);
    const body=JSON.parse(options.body);assert.deepEqual(body.from,{address:'payroll@hasanione.com',name:'Hasani Group Payroll'});assert.equal(body.to,other);assert.match(body.text,/123456/);
    return reply({success:true,result:{queued:[other]}});
  });
  assert.equal(calls,2);
  await assert.rejects(sendCorporateOtp(live,{email:other,otp:'123456',expiresMinutes:5},async()=>dest(addr)));
});
test('recipient preferences, active record, valid and unique address mandatory',()=>{
  const row={is_active:true,email:addr,unique_address:true,enabled_types:['payslip']};
  assert.equal(eligibleEmployee(row,'payslip'),true);
  assert.equal(eligibleEmployee({...row,is_active:false},'payslip'),false);
  assert.equal(eligibleEmployee({...row,unique_address:false},'payslip'),false);
  assert.equal(eligibleEmployee(row,'salary_payment'),false);
  assert.ok(employeeCategories.includes('payslip'));
});
test('logical dedupe keys are stable and payroll month dedupe survives event ID changes',()=>{
  assert.equal(manualKey('announcement','E1','REF'),manualKey('announcement','E1','ref'));
  assert.notEqual(manualKey('announcement','E1','REF'),manualKey('announcement','E2','REF'));
  assert.equal(sourceKey('payslip','E1','id-1','2026-12-01'),sourceKey('payslip','E1','id-2','2026-12-01'));
  assert.notEqual(sourceKey('payslip','E1','id-1','2026-12-01'),sourceKey('payslip','E1','id-1','2027-01-01'));
});
test('admin API rejects scoped, reviewer, requests-only, employee and anonymous actors before database',async()=>{
  const routes=new Map(); const app={get:(path,...fns)=>routes.set(path,fns.at(-1)),post:(path,...fns)=>routes.set(path,fns.at(-1))};
  installCorporateEmailApi(app,{pool:{query:()=>assert.fail('Unauthorized DB access')},authenticate:()=>{},env:{}});
  const handler=routes.get('/api/admin/corporate-email/status');
  for(const req of [{},{user:{role:'employee',username:'a'}},{user:{role:'admin',username:'a',admin_scope:{}}},
    {user:{role:'admin',username:'a'},auth:{app_metadata:{is_reviewer:true}}},
    {user:{role:'admin',username:'a'},auth:{app_metadata:{staff_scope:'requests'}}}]){
    let code;const res={status(n){code=n;return this;},json(){},set(){}};
    await handler(req,res);assert.equal(code,403);
  }
});
test('feature status exposes no token or account ID with non-installed migration',async()=>{
  let handler;
  const app={get:(path,...fns)=>{if(path.endsWith('/status'))handler=fns.at(-1);},post(){}};
  installCorporateEmailApi(app,{pool:{query:async()=>({rows:[{ready:false}]})},authenticate:()=>{},env});
  let payload;
  await handler({user:{role:'admin',username:'a'}},{set(){},json(value){payload=value;}});
  assert.equal(payload.schema_ready,false);
  assert.equal(payload.enabled,false);assert.equal(payload.configured,true);
  assert.equal(payload.sender,'payroll@hasanione.com');
  assert.doesNotMatch(JSON.stringify(payload),/fixture-secret|aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/);
});
test('worker never claims when destination listing fails',async()=>{
  await assert.rejects(drainCorporateEmail({query:()=>assert.fail('Unexpected DB write')},config,{fetcher:async()=>reply({success:false},403)}));
});
test('preview returns safe presentation fields and preserves plain text fallback',async()=>{
  let handler;
  const app={get:(path,...fns)=>{if(path.endsWith('/preview'))handler=fns.at(-1);},post(){}};
  installCorporateEmailApi(app,{pool:{query:()=>assert.fail('Unexpected database access')},authenticate:()=>{},env});
  const get=async category=>{
    let payload,code=200;
    await handler({user:{role:'admin',username:'a'},query:{category}},
      {set(){},status(n){code=n;return this;},json(value){payload=value;}});
    return {code,payload};
  };
  const normal=await get('payroll_amendment');
  assert.equal(normal.code,200);assert.equal(normal.payload.show_portal,true);
  assert.equal(normal.payload.body,categoryTemplates.payroll_amendment[1]);
  assert.ok(normal.payload.text.includes('https://www.hasanione.com/payroll/'));
  assert.equal((await get('test')).payload.show_portal,false);
  assert.equal((await get('password_reset')).code,400);
});

test('employee context creates escaped personal greeting and limited identity details',()=>{
  const employee={name:'A & B <script>',employee_id:'E001',branch_id:'FIX_A',branch_name:'Branch A',email:'secret@example.test',bank_account:'987654',salary:'99999'};
  const m=renderCorporateEmail('payslip',{employee,sourceMonth:'2026-12-01'});
  assert.equal(m.preview.greeting,'Dear A & B <script>,');
  assert.deepEqual(m.preview.details,[{label:'Employee ID',value:'E001'},{label:'Branch',value:'Branch A'},{label:'Payroll period',value:'December 2026'}]);
  assert.match(m.html,/Dear A &amp; B &lt;script&gt;,/);
  assert.match(m.text,/Dear A & B <script>,/);
  assert.doesNotMatch(m.html,/<script>|secret@example|987654|99999/);
  assert.doesNotMatch(m.text,/secret@example|987654|99999/);
  assert.match(m.text,/Payroll period: December 2026/);
  for(const category of ['test','device_offline','management_report']){
    const n=renderCorporateEmail(category,{employee,sourceMonth:'2026-12-01'});
    assert.equal(n.preview.greeting,'Dear Payroll Administrator,');
    assert.deepEqual(n.preview.details,[]);
    assert.doesNotMatch(n.text,/E001|Branch A|December 2026/);
  }
  assert.deepEqual(renderCorporateEmail('announcement',{employee,sourceMonth:'2026-12-01'}).preview.details.map(r=>r.label),['Employee ID','Branch']);
  assert.equal(renderCorporateEmail('payslip',{employee:{name:'\r\n\t'}}).preview.greeting,'Dear employee,');
  assert.equal(renderCorporateEmail('payslip',{employee,sourceMonth:'invalid'}).preview.details.length,2);
});
