'use strict';
const $=id=>document.getElementById(id);let token='',branches=[],employees=[],selected=null,busy=false;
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
function signout(){token='';branches=[];employees=[];selected=null;$('workspace').hidden=true;$('loginPanel').hidden=false;$('logout').hidden=true;$('employees').replaceChildren();$('branch').replaceChildren();$('detail').hidden=true;for(const n of ['password','pin','card','testPin','testCard'])$(n).value='';}
function working(v){busy=v;document.querySelectorAll('button,input,select').forEach(el=>{if(el.id!=='logout')el.disabled=v;});}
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
  $('loginPanel').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;message('Live directory loaded. Acceptance only; no payroll punches.');render();
 }catch(e){signout();throw e;}
});};
function render(){
 selected=null;$('detail').hidden=true;$('employeeTitle').textContent='Choose an employee';
 const q=$('search').value.trim().toLowerCase(),b=$('branch').value;
 const list=employees.filter(e=>String(e.branch_id)===b&&b&&[e.name,e.employee_id].some(v=>String(v??'').toLowerCase().includes(q)));
 $('count').textContent=list.length+' matching active employees (directory capped at 500)';
 $('employees').replaceChildren(...list.map(e=>{const btn=document.createElement('button');btn.textContent=(e.name||e.employee_id)+' · '+e.employee_id;btn.onclick=()=>op(async()=>{selected=e;$('employeeTitle').textContent=(e.name||e.employee_id)+' · '+e.employee_id;$('detail').hidden=false;await refresh();});return btn;}));
}
$('branch').onchange=render;$('search').oninput=render;
function scope(){if(!selected||String(selected.branch_id)!==$('branch').value)throw Error('Select an active employee.');return {employeeId:String(selected.employee_id),branchId:String(selected.branch_id)};}
async function refresh(){const r=await api('/api/attendance-credentials-v5/status',scope());$('credentials').textContent='PIN: '+(r.pinEnrolled?'registered':'pending')+' · NFC: '+(r.nfcEnrolled?'registered':'pending');}
$('enroll').onsubmit=e=>{e.preventDefault();op(async()=>{const pin=$('pin').value,card=$('card').value.trim();$('pin').value='';$('card').value='';if(!confirm('Replace this employee’s acceptance credentials?'))return;await api('/api/attendance-credentials-v5/enroll',{...scope(),pin,...(card?{card}:{})});await refresh();message('Acceptance credentials saved. No payroll record changed.');});};
$('verify').onsubmit=e=>{e.preventDefault();op(async()=>{const pin=$('testPin').value,card=$('testCard').value.trim();$('testPin').value='';$('testCard').value='';const r=await api('/api/attendance-credentials-v5/verify',{...scope(),pin,method:card?'NFC_PIN':'PIN',...(card?{card}:{})});message(r.verified&&r.payrollSaved===false?'Credential verified. No payroll punch saved.':'Verification not confirmed.');});};
$('revoke').onclick=()=>op(async()=>{if(!confirm('Revoke this employee’s PIN and NFC credentials?'))return;await api('/api/attendance-credentials-v5/revoke',scope());await refresh();message('Credentials revoked.');});
