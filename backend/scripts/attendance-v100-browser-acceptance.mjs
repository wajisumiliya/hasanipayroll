import {chromium} from 'playwright';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
import {once} from 'node:events';
import assert from 'node:assert/strict';
(async()=>{
 const dir=mkdtempSync(join(tmpdir(),'v100-ui-'));let lab,browser;
 try {
  const {openLabJournal}=await import('../src/attendance-v93-journal.js');
  const {createV100HQ}=await import('../src/attendance-v100-hq.js');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',join(dir,'key.pem'),'-out',join(dir,'cert.pem')],{stdio:'ignore'});
  const journal=openLabJournal(dir);journal.initialize();lab=createV100HQ(journal,{key:readFileSync(join(dir,'key.pem')),cert:readFileSync(join(dir,'cert.pem'))},{host:'127.0.0.1',adminPort:19100});
  const ready=Promise.all([once(lab.admin,'listening'),once(lab.sync,'listening')]);lab.listen();await ready;
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(lab.origin);await page.locator('#fleet article').last().waitFor();
  assert.equal(await page.locator('#fleet article').count(),12);
  assert.equal(await page.locator('#overview article').count(),8);
  assert.match(await page.locator('#fleetWarning').textContent(),/Telemetry coverage: 0\/12/);
  const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  await page.locator('#key').fill(publicKey.export({type:'spki',format:'der'}).toString('base64'));
  await page.locator('#register').click();await page.waitForFunction(()=>document.getElementById('provision').value.includes('LAB-01'));
  let p=JSON.parse(await page.locator('#provision').inputValue());assert.equal(p.terminal,'LAB-01');
  await page.locator('#clear').click();assert.equal(await page.locator('#provision').inputValue(),'');
  page.once('dialog',d=>d.accept());await page.locator('#bind').click();await page.waitForFunction(()=>JSON.parse(document.getElementById('detail').textContent).bindings===2);
  await page.locator('#employee').selectOption('TEST-002');page.once('dialog',d=>d.accept());await page.locator('#bind').click();await page.waitForFunction(()=>JSON.parse(document.getElementById('detail').textContent).bindings===4);
  await page.waitForFunction(()=>document.getElementById('overview').textContent.includes('Both pairs mapped1 / 12'));
  const fleetDownload=page.waitForEvent('download');await page.locator('#exportFleet').click();assert.equal((await fleetDownload).suggestedFilename(),'Hasani-V10.1-Synthetic-Fleet-Readiness.json');
  const download=page.waitForEvent('download');await page.locator('#export').click();assert.equal((await download).suggestedFilename(),'Hasani-V10-Synthetic-Reconciliation.json');
  await page.locator('#search').fill('bindPair');await page.waitForFunction(()=>document.getElementById('audit').textContent.includes('bindPair'));
  page.once('dialog',d=>d.accept());await page.locator('#revoke').click();await page.waitForFunction(()=>JSON.parse(document.getElementById('detail').textContent).state==='REVOKED');
  assert.deepEqual(errors,[]);
  console.log('V10.1 Chromium dashboard acceptance passed: 12 terminal cards, fleet readiness summary/export, provisioning, pair binding, clear credential, reconciliation export, audit search and revocation.');
 }finally{if(browser)await browser.close();if(lab)await Promise.all([new Promise(r=>lab.admin.close(r)),new Promise(r=>lab.sync.close(r))]);rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
