import {createServer} from 'node:http';
import {createPublicKey,randomBytes,X509Certificate} from 'node:crypto';
import {isIPv4} from 'node:net';
import {openControlCentre} from './attendance-v94-control.js';
import {createSyntheticHttps} from './attendance-v97-https.js';
import {reconcileSynthetic} from './attendance-v100-reconciliation.js';
import {assessFleet} from './attendance-v101-fleet-readiness.js';

export function privateLabHost(host){
 if(!isIPv4(host))return false;
 const [a,b]=host.split('.').map(Number);
 return a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31;
}
const terminalId=n=>{
 if(!Number.isInteger(n)||n<1||n>12)throw Error('Invalid terminal');
 return 'LAB-'+String(n).padStart(2,'0');
};
// Only the local administrator can register or bind a terminal. Remote
// endpoint accepts the bounded authenticated capture/renew/heartbeat API only.
export function createV100HQ(journal,tls,{host='127.0.0.1',syncPort=19497,adminPort=19100,clock=Date.now}={}){
 if(!privateLabHost(host)||!Number.isInteger(syncPort)||syncPort<1024||syncPort>65535||!Number.isInteger(adminPort)||adminPort<1024||adminPort>65535)throw Error('Invalid lab address');
 const cert=new X509Certificate(tls.cert);
 if(!cert.checkIP(host)||Date.parse(cert.validFrom)>clock()||Date.parse(cert.validTo)<=clock())throw Error('TLS certificate must cover the private lab IP and be valid');
 const pin=cert.fingerprint256.replaceAll(':','').toLowerCase();
 const endpoint='https://'+host+':'+syncPort+'/lab/v97/sync',origin='http://127.0.0.1:'+adminPort;
 const control=openControlCentre(journal,clock),sync=createSyntheticHttps(control,tls),nonce=randomBytes(32).toString('hex');
 const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hasani V10.1 Control Centre</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0b172a;color:#edf3fa;font:15px system-ui;padding:28px}header{max-width:1200px;margin:auto}h1{color:#edcb87;font-size:28px;margin:0}h2{font-size:18px}p,small{color:#bdccde}main{max-width:1200px;margin:auto;display:grid;gap:16px}#overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:12px}#overview strong{display:block;color:#edcb87;font-size:25px;margin:3px 0}#fleet{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}article,section{background:#142942;border:1px solid #30465f;border-radius:14px;padding:16px}article button{width:100%;text-align:left;background:none;color:#edcb87;border:0;padding:0;font-size:17px;font-weight:700}label{display:block;margin:12px 0 4px}input,select,textarea,button{font:inherit;border-radius:8px;padding:8px 12px;border:1px solid #586b83}textarea{width:100%;resize:vertical}button{background:#edcb87;color:#0b172a;cursor:pointer;margin:6px 6px 6px 0;font-weight:600}pre{max-height:280px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;border-bottom:1px solid #30465f;padding:9px}#message{color:#edcb87}.table{overflow:auto}input,select,textarea{background:#0b172a;color:#edf3fa}button:focus{outline:2px solid white}
 </style><header><h1>HASANI | Enterprise Control Centre</h1><p>V10.1 · SYNTHETIC REHEARSAL ONLY · NO PAYROLL WRITES</p></header><main><div id="overview" aria-label="Fleet readiness summary"></div><div id="fleet"></div><section><h2>Fleet acceptance report</h2><p id="fleetWarning"></p><button id="exportFleet">Export fleet readiness JSON</button></section><section><h2>Terminal management</h2><label for="terminal">Terminal</label><select id="terminal"></select><pre id="detail"></pre><label for="key">Android public signing key (Base64 SPKI, not a private key)</label><textarea id="key" rows="3" maxlength="1024"></textarea><button id="register">Register lab terminal</button><label for="provision">One-time provisioning JSON — transfer privately to the lab device</label><textarea id="provision" readonly rows="4"></textarea><button id="clear">Clear displayed credential</button><label for="employee">Synthetic volunteer</label><select id="employee"><option>TEST-001</option><option>TEST-002</option></select><label for="capacity">Verified AS608 capacity</label><input id="capacity" type="number" min="4" max="1024" value="200"><p>Bind only after both thumbs have been independently verified at the terminal. No biometric templates are uploaded.</p><button id="bind">Bind reserved dual-thumb slots</button><button id="revoke">Revoke terminal</button><p id="message" role="status"></p></section><section><h2>Attendance reconciliation rehearsal</h2><p>Malaysia attendance day · Net minutes shown only when complete. Never committed to payroll.</p><div class="table"><table><thead><tr><th>Branch</th><th>Employee</th><th>Day</th><th>Events</th><th>Break min</th><th>Remaining</th><th>Net min</th><th>Review flags</th></tr></thead><tbody id="report"></tbody></table></div><p id="legacy"></p><button id="export">Export synthetic reconciliation JSON</button></section><section><h2>Security audit</h2><input id="search" placeholder="Search operation or device" maxlength="128"><pre id="audit"></pre></section></main><script nonce="${nonce}">
const $=id=>document.getElementById(id);let data=null;
for(let i=1;i<=12;i++){const o=document.createElement('option');o.value=i;o.textContent='Terminal '+i;$('terminal').append(o);}
function detail(){if(data){const i=Number($('terminal').value)-1;$('detail').textContent=JSON.stringify({...data.fleet[i],readiness:data.readiness.observations[i]},null,2);}}
function overview(){const f=data.readiness;$('overview').replaceChildren();for(const [label,value] of [['Registered',f.registered+' / '+f.plannedTerminals],['Online / reported',f.online+' / '+f.plannedTerminals],['Both pairs mapped',f.fullyMapped+' / '+f.plannedTerminals],['Reported ready',f.reportedReady+' / '+f.plannedTerminals],['Pending / live devices',f.pendingReported],['Failed / live devices',f.failedReported],['Accepted test events',f.acceptedEvents],['HQ journal used',f.journal.percent+'%']]){const a=document.createElement('article'),l=document.createElement('small'),v=document.createElement('strong');l.textContent=label;v.textContent=value;a.append(l,v);$('overview').append(a);}$('fleetWarning').textContent='Telemetry coverage: '+f.telemetryCoverage+'/12. HQ storage: '+f.journal.usedCommands+'/'+f.journal.commandLimit+' commands, '+f.journal.status+'. Stale device queues are unknown. Reported readiness is not physical hardware acceptance.';}
function audit(){if(data)$('audit').textContent=data.audit.filter(r=>JSON.stringify(r).toLowerCase().includes($('search').value.toLowerCase())).map(r=>r.sequence+' | '+r.operation+' | '+r.device).join('\\n');}
async function refresh(){const r=await fetch('/snapshot',{cache:'no-store'});if(!r.ok)throw Error('Dashboard unavailable');data=await r.json();overview();$('fleet').replaceChildren();for(const d of data.fleet){const a=document.createElement('article'),b=document.createElement('button'),p=document.createElement('p');b.textContent='Terminal '+d.terminal+' · '+d.state;b.onclick=()=>{$('terminal').value=d.terminal;detail();};const ready=data.readiness.observations[d.terminal-1];p.textContent=(d.online?'Online':'Offline / unknown')+' · '+(d.online?(d.health?.scanner??'Not verified'):'Unknown')+' · Pending '+(d.online?(d.health?.pending??'—'):'—')+' · Queue remaining '+(ready.remainingSlots??'—');a.append(b,p,document.createTextNode([...new Set([...d.alerts,...ready.alerts])].join(' · ')));$('fleet').append(a);}detail();audit();$('report').replaceChildren();for(const row of data.report.rows){const tr=document.createElement('tr');for(const v of [row.branch,row.employee,row.day,row.eventCount,row.breakMinutes,row.remainingBreakMinutes,row.netMinutes??'Review',row.flags.join(', ')||'Complete']){const td=document.createElement('td');td.textContent=v;tr.append(td);}$('report').append(tr);}$('legacy').textContent=data.report.legacyReceipts+' older acknowledgements lack event details and are excluded.';}
async function act(op){try{if(op==='register')$('provision').value='';const r=await fetch('/command',{method:'POST',headers:{'Content-Type':'application/json','X-Lab-Token':'${nonce}'},body:JSON.stringify({op,terminal:Number($('terminal').value),key:$('key').value.trim(),employee:$('employee').value,capacity:Number($('capacity').value)})});if(!r.ok)throw Error('Operation rejected');const result=await r.json();if(result.provision)$('provision').value=JSON.stringify(result.provision);$('message').textContent='Synthetic operation saved';await refresh();}catch(e){$('message').textContent=e.message;}}
$('exportFleet').onclick=()=>{if(!data)return;const u=URL.createObjectURL(new Blob([JSON.stringify(data.readiness,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='Hasani-V10.1-Synthetic-Fleet-Readiness.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};$('terminal').onchange=()=>{$('provision').value='';detail();};$('register').onclick=()=>act('register');$('clear').onclick=()=>{$('provision').value='';};$('bind').onclick=()=>{if(confirm('Both synthetic thumbs have been verified?'))act('bind');};$('revoke').onclick=()=>{if(confirm('Revoke this synthetic terminal?'))act('revoke');};$('search').oninput=audit;$('export').onclick=()=>{if(!data)return;const u=URL.createObjectURL(new Blob([JSON.stringify(data.report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='Hasani-V10-Synthetic-Reconciliation.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};refresh().catch(e=>$('message').textContent=e.message);setInterval(()=>refresh().catch(e=>$('message').textContent=e.message),5000);
 </script></html>`;
 const admin=createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  if(req.headers.host!=='127.0.0.1:'+adminPort)return reply(403,{error:'Forbidden'});
  try{
   if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page);}
   if(req.method==='GET'&&req.url==='/snapshot'){const fleet=control.snapshot(),report=reconcileSynthetic(journal);return reply(200,{fleet,audit:control.audit(),report,readiness:assessFleet(fleet,journal,report)});}
   if(req.method!=='POST'||req.url!=='/command'||req.headers.origin!==origin||req.headers['x-lab-token']!==nonce||req.headers['content-type']!=='application/json')return reply(403,{error:'Forbidden'});
   const parts=[];let length=0;for await(const c of req){length+=c.length;if(length>4096){req.destroy();return;}parts.push(c);}
   const {op,terminal,key,employee,capacity}=JSON.parse(Buffer.concat(parts).toString('utf8')),id=terminalId(terminal);
   if(op==='register'){
    if(typeof key!=='string'||key.length>1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(key))throw Error('Invalid public key');
    const credential=control.register(id,terminal,createPublicKey({key:Buffer.from(key,'base64'),format:'der',type:'spki'}));
    return reply(200,{provision:{terminal:id,endpoint,pin,...credential}});
   }
   if(op==='bind')return reply(200,{bindings:control.enrollPair(id,capacity,employee)});
   if(op==='revoke'){control.revoke(id);return reply(200,{status:'REVOKED'});}
   return reply(400,{error:'Unknown operation'});
  }catch{if(!res.destroyed&&!res.headersSent)reply(400,{error:'Synthetic operation rejected'});}
 });
 return Object.freeze({admin,sync,control,endpoint,origin,listen(){sync.listen(syncPort,host);admin.listen(adminPort,'127.0.0.1');}});
}
