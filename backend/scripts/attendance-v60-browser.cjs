const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const output=process.env.HASANI_SCREENSHOT_DIR||require('node:path').join(process.cwd(),'v60-screenshots');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const base=require('node:path').resolve(__dirname,'../..'),{HQ_HTML,HQ_CSS,HQ_JS}=await import(base+'/backend/src/attendance-hq-ui.js'),{summarize}=await import(base+'/backend/src/attendance-hq.js');
 const stamp={date:'2026-12-26',time:'12:30:00'},branches=[{id:'B',name:'Demo HQ',is_active:true},{id:'C',name:'Demo Branch',is_active:true}];
 const employees=['Amira Example','Faris Example','Siti Example','Kumar Example','Han Example','Amin Example','Jaya Example','Rina Example'].map((name,i)=>({employee_id:'TEST'+(i+1),name,branch_id:i<5?'B':'C',is_active:true}));
 const records=[{...employees[0],status:'Present',check_in:'08:35',morning_in:'11:20'},{...employees[1],status:'Present',check_in:'08:25',check_out:'11:10'},{...employees[2],status:'Absent'},{...employees[3],status:'AL'},{...employees[5],status:'Present',check_in:'09:00',afternoon_in:'12:00'},{...employees[6],status:'Present',check_in:'08:00'}];
 const roster=employees.map(e=>({...e,shift_start:'08:30',shift_end:'17:00',break_minutes:60}));
 const user={role:'admin',isActive:true,username:'test'};
 const devices=[{id:'dev-test-1',label:'HQ tablet',expires_at:new Date(Date.now()+20*864e5).toISOString(),revoked:false},{id:'dev-test-2',label:'Branch tablet',expires_at:new Date(Date.now()+3*864e5).toISOString(),revoked:false},{id:'dev-test-3',label:'Old tablet',expires_at:new Date(Date.now()-1*864e5).toISOString(),revoked:true}];
 const pages={'/attendance-hq':['text/html',HQ_HTML],'/attendance-hq.css':['text/css',HQ_CSS],'/attendance-hq.js':['text/javascript',HQ_JS]};
 for(const [url,file,type] of [['/attendance-enrollment-v5','index.html','text/html'],['/attendance-enrollment-v5/style.css','style.css','text/css'],['/attendance-enrollment-v5/app.js','app.js','text/javascript']])pages[url]=[type,fs.readFileSync(base+'/backend/src/attendance-v5-ui/'+file)];
 let mutations=0;
 const api={'/api/auth/login':{ok:true,user,accessToken:'test-only'},'/api/auth/me':{ok:true,user},'/api/attendance-hq/dashboard':{ok:true,...stamp,...summarize(branches,employees,records,[],roster,stamp)},'/api/attendance-hq/device':{ok:true,configured:false,initialized:false,device:{employeeId:'HED2073',enabled:false}},'/api/attendance-hq/audit':{ok:true,events:[]},'/api/branches':{ok:true,branches},'/api/neon/preview/employees':{ok:true,employees},'/api/attendance-payroll-v53/devices':{ok:true,devices},'/api/attendance-credentials-v5/status':{ok:true,pinEnrolled:true,nfcEnrolled:false}};
 const server=http.createServer((req,res)=>{const path=req.url.split('?')[0];if(pages[path]){res.setHeader('Content-Type',pages[path][0]);return res.end(pages[path][1]);}if(api[path]){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(api[path]));}if(path.startsWith('/api/'))mutations++;res.statusCode=404;res.end('{}');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;try{
 browser=await chromium.launch({...(process.env.HASANI_CHROMIUM_PATH?{executablePath:process.env.HASANI_CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const root='http://127.0.0.1:'+server.address().port;
 await page.goto(root+'/attendance-hq');await page.locator('#username').fill('fixture');await page.locator('#password').fill('fixture');await page.locator('#loginBtn').click();await page.locator('#v60Activity button').first().waitFor();
 assert.equal(await page.locator('#stats button').count(),8);assert.match(await page.locator('#v60Rate').textContent(),/50.0%/);
 await page.screenshot({path:require('node:path').join(output,'v60-hq.png')});
 await page.locator('#v60Breaks button').first().click();await page.locator('#punchDetail').waitFor();assert.equal(await page.locator('#v60ProfileMetrics>div').count(),4);await page.screenshot({path:require('node:path').join(output,'v60-profile.png')});await page.locator('#closeDetail').click();
 await page.locator('[data-tab=branches]').click();await page.locator('#branches').waitFor();await page.screenshot({path:require('node:path').join(output,'v60-branches.png')});await page.locator('#navToggle').click();assert.equal(await page.locator('#hqNavigation').isVisible(),false);await page.locator('#navToggle').click();assert.equal(await page.locator('#hqNavigation').isVisible(),true);
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);await page.locator('#logout').click();assert.equal(await page.locator('#v60Activity button').count(),0);await page.setViewportSize({width:1440,height:1000});
 await page.goto(root+'/attendance-enrollment-v5#terminals');await page.locator('#username').fill('fixture');await page.locator('#password').fill('fixture');await page.locator('#login button').click();await page.locator('#branch').selectOption('B');await page.locator('#devices article').first().waitFor();assert.equal(await page.locator('#terminalDue').textContent(),'1');assert.equal(await page.locator('#terminalValid').textContent(),'2');await page.screenshot({path:require('node:path').join(output,'v60-terminals.png')});
 await page.locator('#terminalFilter').selectOption('Revoked');assert.equal(await page.locator('#devices article').count(),1);assert.equal(await page.locator('#devices button').isDisabled(),true);
 await page.locator('#showStudio').click();await page.locator('#employees button').first().click();await page.locator('#credentials .credentialRegistered').waitFor();assert.match(await page.locator('#selectedBranchName').textContent(),/Demo HQ/);await page.screenshot({path:require('node:path').join(output,'v60-registration.png')});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);await page.locator('#logout').click();assert.equal(await page.locator('#devices article').count(),0);
 assert.deepEqual(errors,[]);assert.equal(mutations,0);console.log('V6 browser smoke: HQ cards, profile, branch nav, collapse, terminal status/filter, enrollment selection, logout, mobile overflow, no mutation requests — PASS');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
