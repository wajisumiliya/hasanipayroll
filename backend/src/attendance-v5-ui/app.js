'use strict';
const $=id=>document.getElementById(id);let token='',branches=[],employees=[],selected=null,busy=false;
let privateDeviceToken='';
let terminalRows=null;
// Read only the selected employee's authenticated photo. No URL/token is persisted.
let employeePhotoSeq=0,employeePhotoController=null;
function clearSelectedPhoto(status=''){
 employeePhotoSeq++;employeePhotoController?.abort();employeePhotoController=null;
 const image=$('selectedEmployeePhoto');image.onload=null;image.onerror=null;image.hidden=true;image.alt='';image.removeAttribute('src');
 $('selectedPhotoFallback').removeAttribute('hidden');$('selectedPhotoStatus').textContent=status;
}
async function loadSelectedPhoto(employee){
 clearSelectedPhoto('Loading profile photo…');
 const id=String(employee?.employee_id??''),session=token,seq=employeePhotoSeq;
 const current=()=>seq===employeePhotoSeq&&session===token&&selected===employee&&String(employee.branch_id)===$('branch').value&&!$('studioPanel').hidden;
 if(!session||!current()||!/^[A-Za-z0-9_-]{1,80}$/.test(id)){clearSelectedPhoto();return;}
 const controller=new AbortController();employeePhotoController=controller;
 try{
  const response=await fetch('/api/employee-photos/'+encodeURIComponent(id),{method:'GET',headers:{Authorization:'Bearer '+session,Accept:'image/jpeg, image/png, image/webp'},cache:'no-store',redirect:'error',signal:controller.signal});
  if(!current())return;
  if(response.status===401){signout();message('Session expired. Sign in again.');return;}
  if(response.status===404){$('selectedPhotoStatus').textContent='No profile photo saved';return;}
  if(!response.ok)throw Error('Photo unavailable');
  const type=String(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
  const length=Number(response.headers.get('content-length'));
  if(!['image/jpeg','image/png','image/webp'].includes(type)||length>512*1024)throw Error('Photo unavailable');
  const blob=await response.blob();
  if(!current())return;
  if(!blob.size||blob.size>512*1024)throw Error('Photo unavailable');
  const address=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Photo unavailable'));reader.readAsDataURL(blob);});
  if(!current()||typeof address!=='string'||!address.startsWith('data:'+type+';base64,'))return;
  const image=$('selectedEmployeePhoto');
  image.onload=()=>{if(!current())return;image.hidden=false;$('selectedPhotoFallback').setAttribute('hidden','');$('selectedPhotoStatus').textContent='Payroll profile photo';};
  image.onerror=()=>{if(current())clearSelectedPhoto('Photo unavailable');};
  image.alt='Profile photo of '+(employee.name||id);image.src=address;
 }catch(error){if(current()&&error.name!=='AbortError')clearSelectedPhoto('Photo unavailable');}
 finally{if(seq===employeePhotoSeq)employeePhotoController=null;}
}

function showWorkspace(view){
 const isTerminal=view==='terminals';$('terminalPanel').hidden=!isTerminal;$('studioPanel').hidden=isTerminal;
 if(isTerminal)clearSelectedPhoto();else if(selected&&token)void loadSelectedPhoto(selected);
 $('showStudio').setAttribute('aria-pressed',String(!isTerminal));$('showTerminals').setAttribute('aria-pressed',String(isTerminal));
 $('workspaceTitle').textContent=isTerminal?'Terminal Management':'Employee Registration Studio';
 $('workspaceSubtitle').textContent=isTerminal?'Review and control branch authorizations.':'Select an active employee and manage approved credentials.';
}
$('showStudio').onclick=()=>showWorkspace('studio');
$('showTerminals').onclick=()=>showWorkspace('terminals');

const clockFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function tickClock(){$('liveClock').textContent=clockFormat.format(new Date())+' MYT';}
tickClock();setInterval(tickClock,1000);
function hideDeviceToken(){ $('deviceSecret').textContent='';$('deviceSecret').hidden=true;$('toggleSecret').textContent='Show token';}
function clearDeviceToken(){privateDeviceToken='';hideDeviceToken();$('secretActions').hidden=true;}
$('toggleSecret').onclick=()=>{if(!privateDeviceToken)return;if(!$('deviceSecret').hidden){hideDeviceToken();return;}$('deviceSecret').textContent=privateDeviceToken;$('deviceSecret').hidden=false;$('toggleSecret').textContent='Hide token';};
$('clearSecret').onclick=clearDeviceToken;
$('copySecret').onclick=()=>op(async()=>{if(!privateDeviceToken)return;if(!navigator.clipboard)throw Error('Clipboard unavailable. Reveal token and copy privately.');await navigator.clipboard.writeText(privateDeviceToken);message('Token copied. Clear your clipboard after terminal setup.');});
const message=s=>{$('status').textContent=s;};
async function api(path,body,auth=true){
 const headers={Accept:'application/json'};
 if(auth&&token)headers.Authorization='Bearer '+token;
 if(body!==undefined)headers['Content-Type']='application/json';
 const res=await fetch(path,{method:body===undefined?'GET':'POST',headers,cache:'no-store',redirect:'error',...(body===undefined?{}:{body:JSON.stringify(body)})});
 let r;try{r=await res.json();}catch{throw Error('Service unavailable.');}
 if(!res.ok||r.ok!==true){if(res.status===401&&auth)signout();throw Error(typeof r.message==='string'?r.message.slice(0,200):'Request not accepted.');}return r;
}
function admin(u){return u&&String(u.role).toLowerCase()==='admin'&&u.isActive===true&&!u.isReviewer&&!u.adminScoped&&!u.mustChangePassword&&u.staffScope==null;}
function signout(){clearSelectedPhoto();clearSensitive();token='';branches=[];employees=[];selected=null;$('workspace').hidden=true;$('loginPanel').hidden=false;$('logout').hidden=true;$('employees').replaceChildren();$('branch').replaceChildren();$('detail').hidden=true;$('selectedBranchName').textContent='';$('credentials').textContent='Checking registration…';$('employeeTitle').textContent='Choose an employee';$('search').value='';$('deviceLabel').value='';$('branchMetric').textContent='—';$('employeeMetric').textContent='—';for(const n of ['password','pin','card','testPin','testCard'])$(n).value='';}
function working(v){busy=v;document.querySelectorAll('button,input,select').forEach(el=>{if(el.id==='logout')return;if(v){if(!el.disabled){el.dataset.busyDisabled='1';el.disabled=true;}}else if(el.dataset.busyDisabled==='1'){delete el.dataset.busyDisabled;el.disabled=false;}});}
async function op(fn){if(busy)return;working(true);try{await fn();}catch(e){message(e.message);}finally{working(false);}}
$('logout').onclick=()=>{if(!busy){signout();message('Signed out.');}};
$('login').onsubmit=e=>{e.preventDefault();op(async()=>{
 const password=$('password').value;$('password').value='';
 try{
  const r=await api('/api/auth/login',{username:$('username').value.trim(),password},false);
  if(r.requiresOtp||r.requiresPasswordChange||r.firstLogin||!admin(r.user)||typeof r.accessToken!=='string')throw Error('Use an unrestricted administrator and complete existing login requirements.');
  token=r.accessToken;const me=await api('/api/auth/me');if(!admin(me.user))throw Error('Administrator access required.');
  const b=await api('/api/branches'),d=await api('/api/neon/preview/employees');
  if(!Array.isArray(b.branches)||!Array.isArray(d.employees))throw Error('Directory unavailable.');
  branches=b.branches.filter(b=>b.is_active===true);employees=d.employees.filter(e=>e.is_active===true);
  $('branch').replaceChildren(new Option('Choose a branch',''),...branches.map(b=>new Option(b.name||b.id,b.id)));
  $('loginPanel').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;message('Live payroll directory loaded. Enrollment itself does not record attendance.');showWorkspace(location.hash==='#terminals'?'terminals':'studio');render();
 }catch(e){signout();throw e;}
});};
function render(resetTerminals=true){
 if(resetTerminals)clearSensitive();else clearQr();clearSelectedPhoto();
 selected=null;$('detail').hidden=true;$('employeeTitle').textContent='Choose an employee';$('selectedBranchName').textContent='';
 const q=$('search').value.trim().toLowerCase(),b=$('branch').value;
 $('branchMetric').textContent=String(branches.length);
 $('employeeMetric').textContent=b?String(employees.filter(e=>String(e.branch_id)===b).length):'Select branch';
 const list=employees.filter(e=>String(e.branch_id)===b&&b&&[e.name,e.employee_id].some(v=>String(v??'').toLowerCase().includes(q)));
 $('count').textContent=list.length+' matching active employees (directory capped at 500)';
 $('employees').replaceChildren(...list.map(e=>{const btn=document.createElement('button');btn.textContent=(e.name||e.employee_id)+' · '+e.employee_id;btn.setAttribute('aria-pressed','false');btn.onclick=()=>op(async()=>{clearQr();selected=e;for(const row of $('employees').querySelectorAll('button'))row.setAttribute('aria-pressed',String(row===btn));$('employeeTitle').textContent=(e.name||e.employee_id)+' · '+e.employee_id;$('selectedBranchName').textContent=(branches.find(b=>String(b.id)===String(e.branch_id))?.name||'Selected branch')+' · Active employee';$('detail').hidden=false;void loadSelectedPhoto(e);await refresh();});return btn;}));
}
$('branch').onchange=()=>{render();if($('branch').value)op(listDevices);};$('search').oninput=()=>render(false);
setInterval(()=>{if(!token||busy||document.hidden||!$('branch').value||privateDeviceToken)return;op(listDevices);},60000);
function scope(){if(!selected||String(selected.branch_id)!==$('branch').value)throw Error('Select an active employee.');return {employeeId:String(selected.employee_id),branchId:String(selected.branch_id)};}
async function refresh(){const target=$('credentials');target.textContent='Checking registration…';try{const r=await api('/api/attendance-credentials-v5/status',scope());target.replaceChildren();for(const [name,value] of [['PIN',r.pinEnrolled],['NFC',r.nfcEnrolled]]){const line=document.createElement('span');line.className=value===true?'credentialRegistered':'credentialPending';line.textContent=name+': '+(value===true?'Registered':value===false?'Pending':'Unknown');target.append(line);}}catch(e){target.textContent='Registration status unavailable';throw e;}}
$('enroll').onsubmit=e=>{e.preventDefault();op(async()=>{const pin=$('pin').value,card=$('card').value.trim();$('pin').value='';$('card').value='';if(!confirm('Replace this employee’s PIN and NFC credentials?'))return;await api('/api/attendance-credentials-v5/enroll',{...scope(),pin,...(card?{card}:{})});await refresh();message('Credentials saved. No payroll attendance record changed.');});};
$('verify').onsubmit=e=>{e.preventDefault();op(async()=>{const pin=$('testPin').value,card=$('testCard').value.trim();$('testPin').value='';$('testCard').value='';const r=await api('/api/attendance-credentials-v5/verify',{...scope(),pin,method:card?'NFC_PIN':'PIN',...(card?{card}:{})});message(r.verified&&r.payrollSaved===false?'Credential verified. No payroll punch saved.':'Verification not confirmed.');});};
$('revoke').onclick=()=>op(async()=>{if(!confirm('Revoke this employee’s PIN and NFC credentials?'))return;await api('/api/attendance-credentials-v5/revoke',scope());await refresh();message('Credentials revoked.');});

const V53='/api/attendance-payroll-v53/';
function clearQr(){$('qrPayload').textContent='';$('qrImage').hidden=true;$('qrImage').getContext('2d').clearRect(0,0,246,246);}
function resetTerminalRows(){terminalRows=null;$('devices').replaceChildren();$('terminalMetric').textContent='Not loaded';$('renewalMetric').textContent='Not checked';for(const id of ['terminalTotal','terminalValid','terminalDue','terminalInactive'])$(id).textContent='—';$('terminalListStatus').textContent='Choose a branch or refresh authorizations.';}
function clearSensitive(){clearQr();clearDeviceToken();resetTerminalRows();$('terminalSearch').value='';$('terminalFilter').value='';}
function branchScope(){const branchId=$('branch').value;if(!branchId)throw Error('Select a branch.');return {branchId};}
function terminalState(d,now=Date.now()){
 const expiry=Date.parse(d.expires_at),remaining=expiry-now;
 return d.revoked?'Revoked':!Number.isFinite(expiry)?'Expiry unknown':remaining<=0?'Expired':remaining<=5*86400000?'Expiring soon':'Valid';
}
function renderTerminals(){
 const root=$('devices');root.replaceChildren();if(!terminalRows)return;
 const now=Date.now(),q=$('terminalSearch').value.trim().toLowerCase(),filter=$('terminalFilter').value;
 const rows=terminalRows.filter(d=>(!filter||filter===terminalState(d,now))&&[d.label,d.id].some(v=>String(v??'').toLowerCase().includes(q)));
 $('terminalListStatus').textContent=rows.length+' of '+terminalRows.length+' listed authorizations (up to 100 per branch).';
 for(const d of rows){
  const state=terminalState(d,now),remaining=Date.parse(d.expires_at)-now;
  const row=document.createElement('article'),head=document.createElement('div'),title=document.createElement('h3'),pill=document.createElement('span'),info=document.createElement('p'),id=document.createElement('small'),btn=document.createElement('button');
  row.className='terminalRow';head.className='terminal-card-head';title.textContent=d.label||'Unnamed terminal';pill.className='terminal-state '+(state==='Valid'?'valid':state==='Expiring soon'?'due':'inactive');pill.textContent=state;
  head.append(title,pill);id.textContent='Device ID: '+String(d.id??'—');info.textContent=(state==='Valid'||state==='Expiring soon')?Math.ceil(remaining/86400000)+' days remaining · Expires '+new Date(d.expires_at).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'}):'Authorization not valid';
  btn.textContent='Revoke authorization';btn.disabled=d.revoked;btn.className='danger';btn.onclick=()=>op(async()=>{if(!confirm('Revoke this branch terminal?'))return;await api(V53+'device-revoke',{...branchScope(),deviceId:d.id});await listDevices();message('Terminal revoked.');});
  row.append(head,id,info,btn);root.append(row);
 }
}
$('terminalSearch').oninput=renderTerminals;$('terminalFilter').onchange=renderTerminals;
async function listDevices(){
 resetTerminalRows();$('terminalListStatus').textContent='Loading authorizations…';
 try{
  const r=await api(V53+'devices',branchScope());
  terminalRows=r.devices;const now=Date.now(),valid=terminalRows.filter(d=>['Valid','Expiring soon'].includes(terminalState(d,now))).length,due=terminalRows.filter(d=>terminalState(d,now)==='Expiring soon').length;
  $('terminalMetric').textContent=String(valid);$('renewalMetric').textContent=r.renewalEnabled===true?'Auto · 30 days':r.renewalEnabled===false?'Manual · 30 days':'Policy unknown';$('terminalTotal').textContent=String(terminalRows.length);$('terminalValid').textContent=String(valid);$('terminalDue').textContent=String(due);$('terminalInactive').textContent=String(terminalRows.length-valid);
  renderTerminals();
 }catch(e){$('terminalListStatus').textContent='Authorizations unavailable. Refresh to retry.';throw e;}
}

$('deviceCreate').onsubmit=e=>{e.preventDefault();op(async()=>{if(!confirm('Authorize a branch terminal for real payroll attendance?'))return;clearDeviceToken();const r=await api(V53+'device-create',{...branchScope(),label:$('deviceLabel').value.trim()});privateDeviceToken=r.deviceToken;$('secretActions').hidden=false;await listDevices();message('Terminal authorized.');});};
$('deviceRefresh').onclick=()=>op(listDevices);
$('qrIssue').onclick=()=>op(async()=>{if(!confirm('Replace this employee’s QR card?'))return;clearQr();const r=await api(V53+'qr-issue',scope());$('qrPayload').textContent=r.qrPayload;drawQr(r.qrPayload,$('qrImage'));$('qrImage').hidden=false;message('QR issued. Print or securely save this card; PIN is still mandatory.');});
$('qrRevoke').onclick=()=>op(async()=>{if(!confirm('Revoke this employee’s QR card?'))return;await api(V53+'qr-revoke',scope());clearQr();message('QR revoked.');});
// Fixed Version 4-L, byte mode, mask 0, 80 data + 20 RS codewords.
// Payload is ASCII and <= 78 bytes. No external QR service sees the identifier.
function qrMatrix(value){
 const bytes=Array.from(new TextEncoder().encode(value));if(bytes.length>78)throw Error('QR payload too long.');
 const bits=[];const push=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(v>>>i&1);};
 push(4,4);push(bytes.length,8);bytes.forEach(v=>push(v,8));push(0,Math.min(4,640-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((s,b)=>s*2+b,0));for(let i=0;data.length<80;i++)data.push(i%2?17:236);
 function mul(a,b){let r=0;while(b){if(b&1)r^=a;a=(a<<1)^((a&128)?285:0);b>>=1;}return r;}
 let gen=[1],root=1;for(let i=0;i<20;i++){const g=new Array(gen.length+1).fill(0);gen.forEach((v,j)=>{g[j]^=v;g[j+1]^=mul(v,root);});gen=g;root=mul(root,2);}
 const ecc=new Array(20).fill(0);for(const v of data){const f=v^ecc.shift();ecc.push(0);for(let i=0;i<20;i++)ecc[i]^=mul(gen[i+1],f);}
 const stream=data.concat(ecc).flatMap(v=>Array.from({length:8},(_,i)=>v>>>(7-i)&1));
 const n=33,m=Array.from({length:n},()=>Array(n).fill(null));function set(x,y,v){if(x>=0&&x<n&&y>=0&&y<n)m[y][x]=!!v;}
 function finder(cx,cy){for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}}
 finder(3,3);finder(29,3);finder(3,29);
 for(let i=8;i<25;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(26+x,26+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 const f=0x77c4,b=i=>(f>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,b(i));set(8,7,b(6));set(8,8,b(7));set(7,8,b(8));for(let i=9;i<15;i++)set(14-i,8,b(i));
 for(let i=0;i<8;i++)set(n-1-i,8,b(i));for(let i=8;i<15;i++)set(8,n-15+i,b(i));set(8,n-8,1);
 let at=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let k=0;k<n;k++){const y=((right+1)&2)===0?n-1-k:k;for(let j=0;j<2;j++){const x=right-j;if(m[y][x]===null)set(x,y,(stream[at++]||0)^((x+y)%2===0));}}}
 return m;
}
function drawQr(value,canvas){const matrix=qrMatrix(value),ctx=canvas.getContext('2d'),s=6;ctx.fillStyle='#fff';ctx.fillRect(0,0,246,246);ctx.fillStyle='#000';matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)ctx.fillRect((x+4)*s,(y+4)*s,s,s);}));}

