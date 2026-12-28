import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {openLabJournal} from '../src/attendance-v93-journal.js';
import {openControlCentre} from '../src/attendance-v94-control.js';
import {openVault} from '../src/attendance-v94-vault.js';
import {createSimulator} from '../src/attendance-v94-simulator.js';
const supplied=process.argv[2];
const directory=supplied?resolve(supplied):mkdtempSync(join(tmpdir(),'hasani-v94-'));
if(supplied&&!existsSync(directory))mkdirSync(directory,{mode:0o700});
if(!statSync(directory).isDirectory())throw Error('Invalid lab directory');
const journal=openLabJournal(directory);
if(!existsSync(join(directory,'v93-commands.json')))journal.initialize();
else journal.load();
const lab=openControlCentre(journal),csrf=randomBytes(32).toString('hex');
const simulators=new Map();
const passphrase=process.env.HASANI_V94_LAB_PASSPHRASE;
if(supplied&&(!passphrase||passphrase.length<20))throw Error('Persistent lab requires external passphrase of at least 20 characters');
const vaultFor=id=>passphrase?openVault(directory,id,passphrase):null;
for(const d of lab.snapshot()){
 if(d.state==='REGISTERED'&&passphrase&&existsSync(join(directory,d.id+'.vault'))){
 try{simulators.set(d.id,createSimulator(lab,d.terminal,Date.now,vaultFor(d.id),true));}
 catch{console.error('Recovery rejected for '+d.id);}
 }
}
const port=19494,origin='http://127.0.0.1:'+port;
const html=`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hasani V9.4 Lab</title><style>
*{box-sizing:border-box}body{background:#101e35;color:#f5f6fa;font:15px system-ui;margin:0;padding:28px}h1{color:#dfbf82;font-size:26px}small{color:#b6c5da}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}article,section{background:#20314b;border:1px solid #52627a;border-radius:14px;padding:18px;margin-bottom:14px}button,input,select{font:inherit;padding:9px;margin:4px;border-radius:7px;border:1px solid #8796aa}button{background:#dfbf82;color:#101e35;cursor:pointer}pre{white-space:pre-wrap}label{display:block}button:focus{outline:3px solid white}
</style><h1>HASANI | Enterprise Control Centre</h1><p>SYNTHETIC LAB ONLY · V9.4 · NO PAYROLL</p><main id="fleet"></main><section><h2>Terminal details</h2><pre id="detail">Select a terminal</pre><label>Terminal <select id="terminal"></select></label><button id="register">Register simulated device</button><label>Employee <select id="employee"><option>TEST-001</option><option>TEST-002</option></select></label><label>Thumb <select id="thumb"><option>RIGHT_THUMB</option><option>LEFT_THUMB</option></select></label><label>Slot <input id="slot" type="number" min="0" max="1023" value="0"></label><button id="enroll">Bind synthetic thumb</button><label>Action <select id="action"><option>MAIN IN</option><option>MAIN OUT</option><option>MORNING IN</option><option>MORNING OUT</option><option>AFTERNOON IN</option><option>AFTERNOON OUT</option><option>EVENING IN</option><option>EVENING OUT</option></select></label><button id="capture">Capture synthetic event</button><button id="sync">Synchronize</button><button id="revoke">Revoke device</button><p id="message" role="status"></p></section><section><h2>Security audit</h2><input id="search" placeholder="Search operation or device"><pre id="audit"></pre></section><script nonce="${csrf}">
const $=id=>document.getElementById(id);let fleet=[];
for(let i=1;i<=12;i++){const o=document.createElement('option');o.value=i;o.textContent='Terminal '+i;$('terminal').append(o);}
function detail(){const d=fleet[Number($('terminal').value)-1];$('detail').textContent=JSON.stringify(d,null,2);}
async function refresh(){const r=await fetch('/snapshot');if(!r.ok)throw Error('Snapshot unavailable');const data=await r.json();fleet=data.fleet;$('fleet').replaceChildren();for(const d of fleet){const a=document.createElement('article'),b=document.createElement('button');b.textContent='Terminal '+d.terminal+' · '+d.state;b.onclick=()=>{$('terminal').value=d.terminal;detail();};a.append(b,document.createTextNode(' '+d.alerts.join(' · ')));$('fleet').append(a);}detail();audit(data.audit);}
function audit(rows){const q=$('search').value.toLowerCase();$('audit').textContent=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q)).map(r=>r.sequence+' | '+r.operation+' | '+r.device).join('\\n');}
async function act(op){try{const r=await fetch('/command',{method:'POST',headers:{'Content-Type':'application/json','X-Lab-Token':'${csrf}'},body:JSON.stringify({op,terminal:Number($('terminal').value),employee:$('employee').value,thumb:$('thumb').value,slot:Number($('slot').value),action:$('action').value})});if(!r.ok)throw Error(await r.text());$('message').textContent='Synthetic operation saved';await refresh();}catch(e){$('message').textContent=e.message;}}
$('terminal').onchange=detail;$('search').oninput=()=>refresh().catch(e=>$('message').textContent=e.message);$('register').onclick=()=>act('register');$('enroll').onclick=()=>act('enroll');$('capture').onclick=()=>act('capture');$('sync').onclick=()=>act('sync');$('revoke').onclick=()=>{if(confirm('Revoke synthetic device?'))act('revoke');};refresh().catch(e=>$('message').textContent=e.message);
</script></html>`;
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+csrf+"'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
 if(req.headers.host!=='127.0.0.1:'+port){res.writeHead(403).end();return;}
 try{
 if(req.method==='GET'&&req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 if(req.method==='GET'&&req.url==='/snapshot'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({fleet:lab.snapshot(),audit:lab.audit()}));return;}
 if(req.method!=='POST'||req.url!=='/command'||req.headers.origin!==origin||req.headers['x-lab-token']!==csrf){res.writeHead(403).end();return;}
 let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw Error('Request too large');}
 const {op,terminal,employee,thumb,slot,action}=JSON.parse(body);
 if(!Number.isInteger(terminal)||terminal<1||terminal>12)throw Error('Invalid terminal');
 const id='LAB-'+String(terminal).padStart(2,'0');
 if(op==='register')simulators.set(id,createSimulator(lab,terminal,Date.now,vaultFor(id)));
 else if(op==='enroll')lab.enroll(id,slot,employee,thumb);
 else if(op==='capture'||op==='sync'){
 const sim=simulators.get(id);if(!sim)throw Error('No active simulator session');
 if(op==='capture')sim.capture(slot,employee,thumb,action);else sim.synchronize();
 }
 else if(op==='revoke'){lab.revoke(id);simulators.delete(id);}
 else throw Error('Unknown operation');
 res.end('OK');
 }catch(e){res.writeHead(400,{'Content-Type':'text/plain'}).end('Synthetic operation rejected');}
}).listen(port,'127.0.0.1',()=>console.log(origin+' | Synthetic journal directory: '+directory));
