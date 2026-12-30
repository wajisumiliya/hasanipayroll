import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { dropFixtureDatabase } from './fixtures/database-cleanup.js';
import { emailConfig } from '../src/cloudflare-email.js';
import { installCorporateEmailApi } from '../src/corporate-email-api.js';
import { drainCorporateEmail, stageCorporateEvents, schemaReady } from '../src/corporate-email-queue.js';

test('corporate email isolated PostgreSQL migration, approval, queue and rollback safety', {
  skip: !process.env.BOOTSTRAP_TEST_DATABASE_URL,
}, async () => {
  const url=new URL(process.env.BOOTSTRAP_TEST_DATABASE_URL);
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
  assert.equal(url.pathname,'/hasani_bootstrap_test');
  const {default:pg}=await import('pg');
  const {default:express}=await import('express');
  const bootstrap=new pg.Pool({connectionString:url.toString()});
  const db='hasani_corporate_email_v1_test';
  let pool,server,created=false;
  try {
    await bootstrap.query('CREATE DATABASE '+db);
    created=true;
    url.pathname='/'+db;
    pool=new pg.Pool({connectionString:url.toString()});
    await pool.query(`
      DO $$ BEGIN
        IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      END $$;
      CREATE SCHEMA app_private;
      CREATE TABLE public.branches(id text PRIMARY KEY,name text);
      INSERT INTO public.branches VALUES('FIX_A','Fixture Branch A'),('FIX_B','Fixture Branch B');
      CREATE TABLE public.employees(employee_id text PRIMARY KEY,name text,branch_id text,is_active boolean DEFAULT true,email text);
      CREATE TABLE public.app_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text,body text,notification_type text,audience text,branch_id text,employee_id text,created_at timestamptz DEFAULT now());
      CREATE TABLE public.payroll(employee_id text,period date,is_published bool,release_at timestamptz);
      CREATE TABLE app_private.notification_email_delivery(notification_id uuid,employee_id text,attempts integer DEFAULT 0,completed_at timestamptz,status text DEFAULT 'queued',PRIMARY KEY(notification_id,employee_id));
      CREATE TABLE app_private.payslip_notice_delivery(notification_id uuid,employee_id text,payroll_month date,notice_kind text);
      INSERT INTO public.employees VALUES('FIX_E1','Fixture One','FIX_A',true,'employee@example.test'),('FIX_E2','Fixture Two','FIX_B',true,'pending@example.test');
    `);
    assert.equal(await schemaReady(pool),false);
    const migration=await readFile(new URL('../migrations/20261230_corporate_email_v1.sql',import.meta.url),'utf8');
    await pool.query(migration);await pool.query(migration);
    assert.equal(await schemaReady(pool),true);
    const privileges=await pool.query("SELECT has_table_privilege('authenticated','app_private.corporate_email_v1_queue','SELECT') AS readable");
    assert.equal(privileges.rows[0].readable,false);
    const env={EMAIL_PROVIDER:'cloudflare',EMAIL_ENABLED:'false',EMAIL_TEST_MODE:'true',EMAIL_EVENT_STAGING:'true',
      CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_EMAIL_API_TOKEN:'fixture-token',EMAIL_TEST_RECIPIENT:'pilot@example.test'};
    const sent=[];
    const fetcher=async (url,options)=>{
      if(url.includes('/routing/'))return new Response(JSON.stringify({success:true,result_info:{total_pages:1},result:[
        {email:'pilot@example.test',verified:'2026-12-30T00:00:00Z'},
        {email:'employee@example.test',verified:'2026-12-30T00:00:00Z'},
        {email:'pending@example.test',verified:null},
      ]}));
      const payload=JSON.parse(options.body);sent.push(payload);
      if(url==='https://api.brevo.com/v3/smtp/email') {
        assert.equal(options.headers['api-key'],'brevo-fixture');
        return new Response(JSON.stringify({messageId:'<brevo-fixture@example.test>'}),{status:201});
      }
      if(url==='https://api.smtp2go.com/v3/email/send')
        return new Response(JSON.stringify({data:{succeeded:1,failed:0,email_id:'smtp-fixture'}}));
      return new Response(JSON.stringify({success:true,result:{message_id:'fixture',delivered:[payload.to]}}));
    };
    const app=express();app.use(express.json());
    const authenticate=(req,res,next)=>{
      const role=req.get('authorization');
      if(!role)return res.status(401).end();
      req.user={role,username:'FIX_ADMIN'};req.auth={app_metadata:{}};next();
    };
    installCorporateEmailApi(app,{pool,authenticate,env,fetcher});
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    const base='http://127.0.0.1:'+server.address().port+'/api/admin/corporate-email';
    const call=async(path,body,role='admin')=>{
      const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{authorization:role,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
      return {status:r.status,data:await r.json()};
    };
    assert.equal((await call('/status',undefined,'employee')).status,403);
    assert.equal((await call('/preferences',{employee_id:'FIX_E1',enabled_types:['payslip','announcement']})).status,200);
    assert.equal((await call('/preferences',{employee_id:'FIX_E2',enabled_types:['announcement']})).status,200);
    const testRef='11111111-1111-4111-8111-111111111111';
    assert.equal((await call('/draft',{category:'test',reference:testRef})).data.created,1);
    assert.equal((await call('/draft',{category:'test',reference:testRef})).data.created,0);
    let rows=(await call('/status')).data.rows;
    const testId=rows[0].id;
    assert.equal((await call('/approve',{ids:[testId],confirmed:true})).status,409);
    assert.equal(sent.length,0);
    env.EMAIL_ENABLED='true';
    assert.equal((await call('/approve',{ids:[testId],confirmed:true})).status,200);
    // Two workers cannot claim the same approved email.
    await Promise.all([drainCorporateEmail(pool,emailConfig(env),{fetcher}),drainCorporateEmail(pool,emailConfig(env),{fetcher})]);
    assert.equal(sent.length,1);assert.equal(sent[0].to,'pilot@example.test');
    assert.match(sent[0].subject,/connectivity test/i);
    assert.match(sent[0].text,/Dear Payroll Administrator,/);
    assert.doesNotMatch(sent[0].text,/FIX_E1|Fixture One/);
    assert.equal((await call('/status')).data.counts.delivered,1);
    const inserted=(await pool.query(`INSERT INTO public.app_notifications(title,body,notification_type,audience,employee_id)
      VALUES('Payslip','PRIVATE SALARY 9999','payslip','employee','FIX_E1') RETURNING id`)).rows[0].id;
    await pool.query("INSERT INTO app_private.notification_email_delivery(notification_id,employee_id) VALUES($1,'FIX_E1')",[inserted]);
    await pool.query("INSERT INTO app_private.payslip_notice_delivery VALUES($1,'FIX_E1','2026-12-01','payslip')",[inserted]);
    await pool.query("INSERT INTO public.payroll VALUES('FIX_E1','2026-12-01',false,null)");
    assert.equal(await stageCorporateEvents(pool,emailConfig(env)),0);
    await pool.query("UPDATE public.payroll SET is_published=true");
    assert.equal(await stageCorporateEvents(pool,emailConfig(env)),1);
    assert.equal(await stageCorporateEvents(pool,emailConfig(env)),0);
    rows=(await call('/status')).data.rows;
    const payslipId=rows.find(r=>r.category==='payslip').id;
    const preview=(await call('/preview?queue_id='+payslipId)).data;
    assert.equal(preview.greeting,'Dear Fixture One,');
    assert.deepEqual(preview.details,[{label:'Employee ID',value:'FIX_E1'},{label:'Branch',value:'Fixture Branch A'},{label:'Payroll period',value:'December 2026'}]);
    assert.equal((await call('/preview?category=announcement&employee_id=FIX_E2')).data.greeting,'Dear Fixture Two,');
    assert.equal((await call('/preview?category=test&employee_id=FIX_E2')).status,400);
    assert.equal((await call('/approve',{ids:[payslipId],confirmed:true})).status,409);
    env.EMAIL_TEST_MODE='false';
    await pool.query("UPDATE public.employees SET name='Renamed Fixture One' WHERE employee_id='FIX_E1'");
    assert.equal((await call('/approve',{ids:[payslipId],confirmed:true})).status,200);
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher}),1);
    assert.equal(sent.length,2);assert.equal(sent[1].to,'employee@example.test');
    assert.match(sent[1].text,/Dear Renamed Fixture One,/);
    assert.match(sent[1].html,/Fixture Branch A/);
    assert.match(sent[1].text,/Payroll period: December 2026/);
    assert.doesNotMatch(JSON.stringify(sent[1]),/PRIVATE SALARY|9999|FIX_E2|Fixture Two/);
    const legacy=await pool.query("SELECT status,completed_at FROM app_private.notification_email_delivery WHERE notification_id=$1",[inserted]);
    assert.equal(legacy.rows[0].status,'corporate_reserved');assert.ok(legacy.rows[0].completed_at);
    assert.equal((await call('/draft',{category:'announcement',reference:'REF-1',employee_ids:['FIX_E2'],confirmed:true})).data.created,1);
    const unverified=(await call('/status')).data.rows.find(r=>r.employee_id==='FIX_E2');
    assert.equal((await call('/approve',{ids:[unverified.id],confirmed:true})).status,409);
    assert.equal(sent.length,2);
    assert.ok((await call('/audit')).data.rows.length>0);
    // SMTP2GO uses confirmation in Payroll, not a provider verification link.
    env.EMAIL_PROVIDER='smtp2go';env.SMTP2GO_API_KEY='api-fixture';
    assert.equal((await call('/approve',{ids:[unverified.id],confirmed:true})).status,409);
    const confirmation={employee_id:'FIX_E2',expected_email:'pending@example.test',confirmed:true};
    assert.equal((await call('/recipient-confirmation',confirmation,'employee')).status,403);
    assert.equal((await call('/recipient-confirmation',{...confirmation,expected_email:'wrong@example.test'})).status,409);
    assert.equal((await call('/recipient-confirmation',confirmation)).status,200);
    assert.equal(sent.length,2);
    assert.equal((await call('/recipients?search=FIX_E2')).data.rows[0].verification,'admin_confirmed');
    assert.equal((await call('/approve',{ids:[unverified.id],confirmed:true})).status,200);
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher}),1);
    assert.equal(sent.length,3);
    assert.deepEqual(sent[2].to,['pending@example.test']);
    assert.match(sent[2].text_body,/Dear Fixture Two,/);
    assert.equal((await call('/status')).data.counts.queued,1);
    assert.equal((await call('/draft',{category:'announcement',reference:'REF-2',employee_ids:['FIX_E2'],confirmed:true})).data.created,1);
    const pending=(await call('/status')).data.rows.find(r=>r.reference==='REF-2');
    assert.equal((await call('/approve',{ids:[pending.id],confirmed:true})).status,200);
    assert.equal((await call('/recipient-confirmation',{...confirmation,confirmed:false})).status,200);
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher}),1);
    assert.equal(sent.length,3);
    assert.equal((await call('/status')).data.rows.find(r=>r.id===pending.id).status,'blocked');
    assert.equal((await call('/recipient-confirmation',confirmation)).status,200);
    await pool.query("UPDATE public.employees SET email='changed@example.test' WHERE employee_id='FIX_E2'");
    assert.equal((await call('/recipients?search=FIX_E2')).data.rows[0].verification,'admin_required');
    // Brevo reuses administrator confirmation, not Cloudflare verification.
    env.EMAIL_PROVIDER='brevo';env.BREVO_API_KEY='brevo-fixture';
    assert.equal((await call('/status')).data.configured,true);
    assert.doesNotMatch(JSON.stringify((await call('/status')).data),/brevo-fixture/);
    const updatedConfirmation={...confirmation,expected_email:'changed@example.test'};
    assert.equal((await call('/recipient-confirmation',updatedConfirmation)).status,200);
    assert.equal((await call('/draft',{category:'announcement',reference:'REF-BREVO',employee_ids:['FIX_E2'],confirmed:true})).data.created,1);
    const brevoId=(await call('/status')).data.rows.find(r=>r.reference==='REF-BREVO').id;
    assert.equal((await call('/approve',{ids:[brevoId],confirmed:true})).status,200);
    const brevoOnlyFetcher=async(url,options)=>{
      assert.equal(url,'https://api.brevo.com/v3/smtp/email');
      return fetcher(url,options);
    };
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher:brevoOnlyFetcher}),1);
    assert.equal(sent.length,4);
    assert.deepEqual(sent[3].to,[{email:'changed@example.test'}]);
    assert.deepEqual(sent[3].sender,{email:'payroll@hasanione.com',name:'Hasani Group Payroll'});
    assert.match(sent[3].textContent,/Dear Fixture Two,/);
    assert.match(sent[3].htmlContent,/Fixture Branch B/);
    assert.equal((await call('/status')).data.rows.find(r=>r.id===brevoId).status,'queued');
    // Changed email or revoked confirmation after approval blocks before any request.
    assert.equal((await call('/draft',{category:'announcement',reference:'REF-BREVO-2',employee_ids:['FIX_E2'],confirmed:true})).data.created,1);
    const second=(await call('/status')).data.rows.find(r=>r.reference==='REF-BREVO-2').id;
    assert.equal((await call('/approve',{ids:[second],confirmed:true})).status,200);
    assert.equal((await call('/recipient-confirmation',{...updatedConfirmation,confirmed:false})).status,200);
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher:brevoOnlyFetcher}),1);
    assert.equal(sent.length,4);
    assert.equal((await call('/status')).data.rows.find(r=>r.id===second).status,'blocked');
    // Newly selected providers cannot replay approval from a previous provider.
    env.EMAIL_PROVIDER='smtp2go';
    assert.equal((await call('/recipient-confirmation',updatedConfirmation)).status,200);
    assert.equal((await call('/draft',{category:'announcement',reference:'REF-OLD-PROVIDER',employee_ids:['FIX_E2'],confirmed:true})).data.created,1);
    const oldProviderId=(await call('/status')).data.rows.find(r=>r.reference==='REF-OLD-PROVIDER').id;
    assert.equal((await call('/approve',{ids:[oldProviderId],confirmed:true})).status,200);
    env.EMAIL_PROVIDER='brevo';
    assert.equal(await drainCorporateEmail(pool,emailConfig(env),{fetcher:brevoOnlyFetcher}),1);
    assert.equal(sent.length,4);
    assert.equal((await call('/status')).data.rows.find(r=>r.id===oldProviderId).status,'blocked');
    // No payroll mutations except fixture's explicit publication change.
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM public.payroll')).rows[0].n,1);
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    if(pool)await pool.end();
    try {
      if(created) await dropFixtureDatabase(bootstrap,db);
    } finally {
      await bootstrap.end();
    }
  }
});
