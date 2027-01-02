import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dropFixtureDatabase } from './fixtures/database-cleanup.js';
import { documentPassword, payslipAmounts, renderEaPdf, renderPayslipPdf } from '../src/secure-document-pdf.js';
import { secureDocumentConfig, accountMatches, hasUniqueRegisteredAccount, documentSchemaReady, stageSecureDocuments, drainSecureDocuments, installSecureDocumentEmailApi } from '../src/secure-document-email.js';
import { renderSecureDocumentEmail } from '../src/corporate-email-templates.js';
import { addressHash } from '../src/smtp2go-email.js';

const employee={employee_id:'FIX_E1',name:'Fixture Employee',new_ic_no:'900101-01-0001',email:'fixture@example.test',is_active:true};
const payroll={employee_id:'FIX_E1',basic_salary:2609,elaun_makanan:116.5,epf_employee:200,socso_employee:15,net_salary:2510.52};
const ea={employee_id:'FIX_E1',tax_year:2026,form_data:{employee_id:'FIX_E1',tax_year:2026,employee_name:'Fixture Employee',
  salary_wages:23746.60,allowances_overtime:8700,epf_employee:2609,socso_employee:116.50}};
const env={EMAIL_PROVIDER:'brevo',EMAIL_ENABLED:'true',EMAIL_TEST_MODE:'false',BREVO_API_KEY:'fixture-key',
  DOCUMENT_EMAIL_ENABLED:'true',DOCUMENT_EMAIL_START_AT:'2027-01-01T00:00:00Z',
  DOCUMENT_EMAIL_PILOT_EMPLOYEE_ID:'FIX_E1',DOCUMENT_EMAIL_PILOT_RECIPIENT:'fixture@example.test'};

test('registered destination has exactly one owner even with additional distinct employee accounts',()=>{
  const primary={employee_id:'FIX_E1',username:'fixture@example.test',email:'fixture@example.test',role:'employee',is_active:true};
  const alias={...primary,username:'alias@example.test',email:'alias@example.test'};
  const duplicate={...primary,username:'alias@example.test'};
  assert.equal(hasUniqueRegisteredAccount([primary,alias],'FIX_E1','fixture@example.test'),true);
  assert.equal(hasUniqueRegisteredAccount([alias,primary],'FIX_E1','FIXTURE@EXAMPLE.TEST'),true);
  assert.equal(hasUniqueRegisteredAccount([alias],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([primary,duplicate],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([primary,{...duplicate,employee_id:'FIX_E2'}],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([primary,{...duplicate,is_active:false}],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([{...primary,is_active:false},alias],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([{...primary,employee_id:'FIX_E2'}],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([{...primary,email:'alias@example.test'}],'FIX_E1','fixture@example.test'),false);
  assert.equal(hasUniqueRegisteredAccount([{...primary,role:'admin'}],'FIX_E1','fixture@example.test'),false);
});

test('delivery activation is fail-closed and identity uses registered IC or passport',()=>{
  assert.equal(secureDocumentConfig({}).enabled,false);
  assert.equal(secureDocumentConfig({...env,DOCUMENT_EMAIL_PILOT_RECIPIENT:''}).enabled,false);
  assert.equal(secureDocumentConfig({...env,DOCUMENT_EMAIL_START_AT:''}).enabled,false);
  assert.equal(secureDocumentConfig({...env,EMAIL_TEST_MODE:'true'}).enabled,false);
  assert.equal(secureDocumentConfig(env).enabled,true);
  assert.equal(secureDocumentConfig(env).bulk,false);
  assert.deepEqual(documentPassword(employee),{value:'900101010001',type:'ic'});
  assert.deepEqual(documentPassword({new_ic_no:'ab-12345',address:'FRN'}),{value:'AB12345',type:'passport'});
  assert.equal(documentPassword({new_ic_no:'',passport_no:''}),null);
  assert.equal(documentPassword({new_ic_no:'A12345',passport_no:'B12345'}),null);
  assert.ok(accountMatches({employee_id:'FIX_E1',username:'fixture@example.test',email:'fixture@example.test',role:'employee',is_active:true},'FIX_E1','fixture@example.test'));
  assert.ok(!accountMatches({employee_id:'FIX_E2',username:'fixture@example.test',role:'employee',is_active:true},'FIX_E1','fixture@example.test'));
  assert.ok(!accountMatches({employee_id:'FIX_E1',username:'different@example.test',email:'fixture@example.test',role:'employee',is_active:true},'FIX_E1','fixture@example.test'));
  const a=payslipAmounts(payroll);
  assert.equal(a.gross,2725.50);assert.equal(a.totalDeductions,215);assert.equal(a.net,2510.5);
  assert.equal(payslipAmounts({...payroll,fw_salary:1000,gross_salary:1234,total_deductions:100,net_salary:1134.03}).net,1134.05);
  const message=renderSecureDocumentEmail('payslip',{employee,period:'2027-01',passwordType:'ic'});
  assert.match(message.subject,/January 2027/);
  assert.doesNotMatch(message.text,/900101|2609|2725/);
  assert.doesNotMatch(message.html,/900101|2609|2725/);
});

async function inspectEncrypted(bytes,password,expected){
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
  assert.match(bytes.toString('latin1'),/\/Encrypt\b/);
  assert.doesNotMatch(bytes.toString('latin1'),/Fixture Employee/);
  // Independent PDF reader check, mandatory in Backend CI.
  const available=spawnSync('pdftotext',['-v']);
  if(available.error){
    assert.notEqual(process.env.CI,'true','pdftotext must be installed for CI');
    return;
  }
  const dir=await mkdtemp(join(tmpdir(),'hasani-fixture-pdf-'));
  try{
    const file=join(dir,'fixture.pdf');
    await writeFile(file,bytes);
    const without=spawnSync('pdftotext',[file,'-'],{encoding:'utf8'});
    const wrong=spawnSync('pdftotext',['-upw','WRONG',file,'-'],{encoding:'utf8'});
    assert.notEqual(without.status,0);assert.notEqual(wrong.status,0);
    const right=spawnSync('pdftotext',['-upw',password,file,'-'],{encoding:'utf8'});
    assert.equal(right.status,0,'Correct fixture identity must decrypt the PDF');
    for(const value of expected)assert.ok(right.stdout.includes(value),'Expected fixture document field missing');
  }finally{await rm(dir,{recursive:true,force:true});}
}
test('PDFKit creates open-password encrypted payslip and original-template EA',async()=>{
  const password=documentPassword(employee).value;
  const payslip=await renderPayslipPdf(employee,payroll,'2027-01-01',password);
  await inspectEncrypted(payslip,password,['Fixture Employee','2725.50','2510.50']);
  const form=await renderEaPdf(ea,'AB12345');
  await inspectEncrypted(form,'AB12345',['Fixture Employee','2609.00','116.50','2725.50']);
  await assert.rejects(async()=>renderEaPdf({...ea,employee_id:'FIX_E2'},password),/EA_IDENTITY_MISMATCH/);
});

test('isolated publication delivery skips drafts, future releases, historical and invalid recipients; no duplicate send', {
  skip:!process.env.BOOTSTRAP_TEST_DATABASE_URL,
},async()=>{
  const url=new URL(process.env.BOOTSTRAP_TEST_DATABASE_URL);
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
  assert.equal(url.pathname,'/hasani_bootstrap_test');
  const {default:pg}=await import('pg');
  const {default:express}=await import('express');
  const bootstrap=new pg.Pool({connectionString:url.toString()});
  const db='hasani_secure_document_email_test';
  let pool,server,created=false;
  try{
    await bootstrap.query('CREATE DATABASE '+db);created=true;
    url.pathname='/'+db;pool=new pg.Pool({connectionString:url.toString()});
    await pool.query("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;"+
      "CREATE SCHEMA app_private; CREATE TABLE public.branches(id text PRIMARY KEY,name text);"+
      "CREATE TABLE public.employees(employee_id text PRIMARY KEY,name text,branch_id text,is_active boolean,email text,new_ic_no text);"+
      "CREATE TABLE public.app_user(username text PRIMARY KEY,email text,employee_id text,role text,is_active boolean);"+
      "CREATE TABLE public.payroll(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),employee_id text,period date,is_published boolean,release_at timestamptz,basic_salary numeric,elaun_makanan numeric,epf_employee numeric,socso_employee numeric,net_salary numeric);"+
      "CREATE TABLE app_private.payslip_notice_delivery(employee_id text,payroll_month date,notice_kind text,created_at timestamptz DEFAULT now());"+
      "CREATE TABLE public.employee_ea_forms(employee_id text,tax_year int,form_data jsonb,updated_at timestamptz DEFAULT now(),PRIMARY KEY(employee_id,tax_year));"+
      "CREATE TABLE app_private.employee_ea_form_drafts(employee_id text,tax_year int,form_data jsonb);"+
      "INSERT INTO public.employees VALUES('FIX_E1','Fixture Employee',NULL,true,'fixture@example.test','900101-01-0001'),('FIX_E2','Other Employee',NULL,true,'other@example.test','AB12345');"+
      "INSERT INTO public.app_user VALUES('fixture@example.test','fixture@example.test','FIX_E1','employee',true),('alias@example.test','alias@example.test','FIX_E1','employee',true),('other@example.test','other@example.test','FIX_E2','employee',true)");
    const oldMig=await readFile(new URL('../migrations/20261230_corporate_email_v1.sql',import.meta.url),'utf8');
    const newMig=await readFile(new URL('../migrations/20270102_secure_document_email.sql',import.meta.url),'utf8');
    await pool.query(oldMig);await pool.query(newMig);await pool.query(newMig);
    assert.equal(await documentSchemaReady(pool),true);
    assert.equal((await pool.query("SELECT has_table_privilege('authenticated','app_private.secure_document_email_queue','SELECT') AS allowed")).rows[0].allowed,false);
    await pool.query("INSERT INTO app_private.corporate_email_v1_preferences(employee_id,enabled_types,updated_by) VALUES('FIX_E1',ARRAY['payslip'],'FIX_ADMIN'),('FIX_E2',ARRAY['payslip'],'FIX_ADMIN')");
    await pool.query("INSERT INTO app_private.corporate_email_v1_audit(actor,action,detail) VALUES('FIX_ADMIN','recipient_confirmed',jsonb_build_object('employee_id','FIX_E1','address_hash',$1::text))",[addressHash('FIX_E1','fixture@example.test')]);
    await pool.query("INSERT INTO public.payroll(employee_id,period,is_published,release_at,basic_salary,elaun_makanan,epf_employee,socso_employee,net_salary) VALUES"+
      "('FIX_E1','2027-01-01',true,NULL,2609,116.5,200,15,2510.52),('FIX_E1','2027-02-01',false,NULL,1000,0,0,0,1000),"+
      "('FIX_E1','2027-03-01',true,now()+interval '1 day',1000,0,0,0,1000),('FIX_E1','2026-12-01',true,NULL,1000,0,0,0,1000),"+
      "('FIX_E2','2027-01-01',true,NULL,1000,0,0,0,1000)");
    await pool.query("INSERT INTO app_private.payslip_notice_delivery(employee_id,payroll_month,notice_kind,created_at) VALUES"+
      "('FIX_E1','2027-01-01','payslip',now()),('FIX_E1','2027-02-01','payslip',now()),('FIX_E1','2027-03-01','payslip',now()),"+
      "('FIX_E1','2026-12-01','payslip',now()-interval '2 days'),('FIX_E2','2027-01-01','payslip',now())");
    await pool.query('INSERT INTO app_private.employee_ea_form_drafts VALUES($1,$2,$3)',['FIX_E1',2026,ea.form_data]);
    // Set cutoff relative to DB clock; migration cutoff independently prevents backlog.
    const config=secureDocumentConfig({...env,DOCUMENT_EMAIL_START_AT:new Date(Date.now()-3600000).toISOString()});
    assert.equal(await stageSecureDocuments(pool,{...config,enabled:false}),0);
    assert.equal(await stageSecureDocuments(pool,config),1);
    assert.equal(await stageSecureDocuments(pool,config),0);
    await pool.query('INSERT INTO public.employee_ea_forms(employee_id,tax_year,form_data) VALUES($1,$2,$3)',['FIX_E1',2026,ea.form_data]);
    assert.equal(await stageSecureDocuments(pool,config),1);
    const seen=[];
    const fetcher=async(url,options)=>{
      assert.equal(url,'https://api.brevo.com/v3/smtp/email');
      const body=JSON.parse(options.body);seen.push(body);
      assert.deepEqual(body.to,[{email:'fixture@example.test'}]);assert.equal(body.cc,undefined);
      assert.equal(body.attachment.length,1);assert.doesNotMatch(body.textContent,/900101|2609/);
      return new Response(JSON.stringify({messageId:'<provider-test@brevo.invalid>'}),{status:201});
    };
    await Promise.all([drainSecureDocuments(pool,config,{fetcher}),drainSecureDocuments(pool,config,{fetcher})]);
    assert.equal(seen.length,2);
    assert.deepEqual(seen.map(x=>x.attachment[0].name).sort(),['EA_2026.pdf','Payslip_2027-01.pdf']);
    for(const item of seen)assert.match(Buffer.from(item.attachment[0].content,'base64').toString('latin1'),/\/Encrypt\b/);
    assert.equal(await drainSecureDocuments(pool,config,{fetcher}),0);
    // The scheduled row remains ineligible until release; changed source is blocked.
    await pool.query("UPDATE public.payroll SET release_at=now()-interval '1 minute' WHERE employee_id='FIX_E1' AND period='2027-03-01'");
    assert.equal(await stageSecureDocuments(pool,config),1);
    await pool.query("UPDATE public.payroll SET basic_salary=1100 WHERE employee_id='FIX_E1' AND period='2027-03-01'");
    await drainSecureDocuments(pool,config,{fetcher});
    assert.equal(seen.length,2);
    assert.equal((await pool.query("SELECT status FROM app_private.secure_document_email_queue WHERE employee_id='FIX_E1' AND period='2027-03'")).rows[0].status,'blocked');
    // An uncertain provider response is never automatically retried.
    await pool.query("UPDATE public.payroll SET is_published=true WHERE employee_id='FIX_E1' AND period='2027-02-01'");
    assert.equal(await stageSecureDocuments(pool,config),1);
    let attempts=0;
    await drainSecureDocuments(pool,config,{fetcher:async()=>{attempts++;throw new Error('fixture timeout');}});
    assert.equal(attempts,1);
    assert.equal(await drainSecureDocuments(pool,config,{fetcher}),0);
    assert.equal((await pool.query("SELECT status FROM app_private.secure_document_email_queue WHERE employee_id='FIX_E1' AND period='2027-02'")).rows[0].status,'unknown');
    const bulk={...config,bulk:true};
    assert.equal(await stageSecureDocuments(pool,bulk),1);
    await drainSecureDocuments(pool,bulk,{fetcher});
    assert.equal(seen.length,2,'Unconfirmed recipient must not receive a PDF');
    const rows=(await pool.query('SELECT * FROM app_private.secure_document_email_queue ORDER BY employee_id,kind')).rows;
    assert.equal(rows.filter(r=>r.status==='queued').length,2);
    assert.equal(rows.find(r=>r.employee_id==='FIX_E2').status,'blocked');
    assert.doesNotMatch(JSON.stringify(rows),/900101|fixture@example.test|other@example.test/);
    const app=express();app.use(express.json());
    installSecureDocumentEmailApi(app,{pool,env:{...env,DOCUMENT_EMAIL_START_AT:config.startAt},authenticate:(req,res,next)=>{
      req.user={role:req.get('authorization'),username:'FIX_ADMIN'};next();
    }});
    server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    const api='http://127.0.0.1:'+server.address().port+'/api/admin/secure-document-email';
    assert.equal((await fetch(api+'/status',{headers:{authorization:'employee'}})).status,403);
    assert.equal((await fetch(api+'/status',{headers:{authorization:'admin'}})).status,200);
    assert.equal((await fetch(api+'/retry',{method:'POST',headers:{authorization:'admin','Content-Type':'application/json'},body:JSON.stringify({id:rows.find(r=>r.status==='queued').id,confirmed:true})})).status,409);
    // Review the exact currently published source after the old row was replaced.
    const blocked=rows.find(r=>r.employee_id==='FIX_E1'&&r.period==='2027-03');
    const post=(path,body,role='admin')=>fetch(api+path,{method:'POST',
      headers:{authorization:role,'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal((await post('/review',{id:blocked.id},'employee')).status,403);
    assert.equal((await post('/review',{id:rows.find(r=>r.status==='queued').id})).status,409);
    assert.equal((await post('/review',{id:rows.find(r=>r.status==='unknown').id})).status,409);
    assert.equal((await post('/review',{id:rows.find(r=>r.employee_id==='FIX_E2').id})).status,409);
    assert.equal((await post('/retry',{id:blocked.id,confirmed:true})).status,409);
    await pool.query("UPDATE public.payroll SET id=gen_random_uuid() WHERE employee_id='FIX_E1' AND period='2027-03-01'");
    // A different login for this same employee is safe, but a second claim
    // on the destination must block both same-employee and cross-employee review.
    await pool.query("INSERT INTO public.app_user VALUES('conflict@example.test','fixture@example.test','FIX_E2','employee',true)");
    assert.equal((await post('/review',{id:blocked.id})).status,409);
    await pool.query("UPDATE public.app_user SET employee_id='FIX_E1' WHERE username='conflict@example.test'");
    assert.equal((await post('/review',{id:blocked.id})).status,409);
    await pool.query("DELETE FROM public.app_user WHERE username='conflict@example.test'");
    const first=await post('/review',{id:blocked.id});
    assert.equal(first.status,200);
    const review=await first.json();
    assert.equal(review.source_changed,true);
    assert.equal(review.recipient,'fixture@example.test');
    assert.match(Buffer.from(review.preview_pdf,'base64').toString('latin1'),/^%PDF-/);
    assert.doesNotMatch(Buffer.from(review.preview_pdf,'base64').toString('latin1'),/\/Encrypt\b/);
    assert.equal(review.password,undefined);
    assert.equal((await post('/review-retry',{id:blocked.id,revision:review.revision,confirmed:false})).status,400);
    await pool.query("UPDATE public.payroll SET basic_salary=1200 WHERE employee_id='FIX_E1' AND period='2027-03-01'");
    assert.equal((await post('/review-retry',{id:blocked.id,revision:review.revision,confirmed:true})).status,409);
    const freshResponse=await post('/review',{id:blocked.id});
    assert.equal(freshResponse.status,200);
    const fresh=await freshResponse.json();
    assert.notEqual(fresh.revision,review.revision);
    assert.equal((await post('/review-retry',{id:blocked.id,revision:fresh.revision,confirmed:true})).status,200);
    assert.equal((await post('/review-retry',{id:blocked.id,revision:fresh.revision,confirmed:true})).status,409);
    const rebound=(await pool.query('SELECT * FROM app_private.secure_document_email_queue WHERE id=$1',[blocked.id])).rows[0];
    assert.notEqual(rebound.source_id,blocked.source_id);
    assert.notEqual(rebound.source_revision,blocked.source_revision);
    assert.equal(rebound.attempts,blocked.attempts);
    assert.equal(rebound.status,'pending');
    const history=(await pool.query("SELECT actor,action FROM app_private.secure_document_email_audit WHERE queue_id=$1",[blocked.id])).rows;
    assert.ok(history.some(r=>r.actor==='FIX_ADMIN'&&r.action.includes('reviewed_source:'+blocked.source_id+':'+blocked.source_revision)));
    assert.ok(history.some(r=>r.action==='manual_review_retry'));
    await drainSecureDocuments(pool,config,{fetcher});
    assert.equal(seen.length,3);
    assert.equal(seen[2].attachment[0].name,'Payslip_2027-03.pdf');
    await inspectEncrypted(Buffer.from(seen[2].attachment[0].content,'base64'),documentPassword(employee).value,['Fixture Employee','1200.00']);
    assert.equal(await drainSecureDocuments(pool,config,{fetcher}),0);
    assert.equal((await post('/review',{id:blocked.id})).status,409);

  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    if(pool)await pool.end();
    try{if(created)await dropFixtureDatabase(bootstrap,db);}finally{await bootstrap.end();}
  }
});
