import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../src/attendance-v5-ui/index.html',import.meta.url),'utf8');
const source=fs.readFileSync(new URL('../src/attendance-v5-ui/app.js',import.meta.url),'utf8');

class Element {
 constructor(){this.children=[];this.value='';this.textContent='';this.hidden=false;this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this.textContent='';}
 setAttribute(key,value){this.attributes[key]=value;}
 get text(){return this.textContent+this.children.map(n=>n.text).join(' ');}
}
function fixture(){
 const elements=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const now=Date.parse('2026-12-26T03:00:00Z');
 const calls=[];const context=vm.createContext({$:id=>{assert.ok(elements[id],id);return elements[id];},document:{createElement:()=>new Element()},Date:class extends Date{static now(){return now;}},confirm:()=>true,op:fn=>fn(),branchScope:()=>({branchId:'B'}),api:async(path,body)=>{calls.push({path,body});return {devices:[]};},V53:'/api/attendance-payroll-v53/',message:()=>{},resetTerminalRows:()=>{},terminalRows:null});
 vm.runInContext(source.slice(source.indexOf('function terminalState'),source.indexOf("$(\x27deviceCreate\x27).onsubmit"))+'\n;globalThis.ui={terminalState,renderTerminals,set(rows){terminalRows=rows;renderTerminals();}};',context);
 return {elements,ui:context.ui,now,calls};
}
test('terminal status uses actual expiry/revocation, never assumes online or renewal enabled',()=>{
 const {ui,now}=fixture();const date=days=>new Date(now+days*86400000).toISOString();
 assert.equal(ui.terminalState({expires_at:date(30)}),'Valid');
 assert.equal(ui.terminalState({expires_at:date(5)}),'Expiring soon');
 assert.equal(ui.terminalState({expires_at:date(0)}),'Expired');
 assert.equal(ui.terminalState({expires_at:'invalid'}),'Expiry unknown');
 assert.equal(ui.terminalState({revoked:true,expires_at:date(30)}),'Revoked');
});
test('terminal filters preserve the real authorization identifiers and revoke guard',()=>{
 const {elements:e,ui,now,calls}=fixture();
 const expiry=new Date(now+10*86400000).toISOString();
 ui.set([{label:'HQ Tablet',id:'test-one',expires_at:expiry,revoked:false},{label:'Old Tablet',id:'test-two',expires_at:expiry,revoked:true}]);
 assert.equal(e.devices.children.length,2);
 assert.match(e.devices.text,/HQ Tablet.*test-one.*Old Tablet.*test-two/s);
 e.terminalFilter.value='Revoked';e.terminalFilter.onchange();assert.equal(e.devices.children.length,1);
 assert.equal(e.devices.children[0].children.at(-1).disabled,true);
 e.terminalFilter.value='';e.terminalSearch.value='test-one';e.terminalSearch.oninput();assert.equal(e.devices.children.length,1);
 assert.equal(calls.length,0,'Filtering must not request payroll or credential changes');
});
test('enrollment panels retain all sensitive controls and label unsupported methods honestly',()=>{
 for(const id of ['login','logout','branch','search','deviceCreate','deviceRefresh','copySecret','toggleSecret','clearSecret','enroll','verify','qrIssue','qrRevoke','revoke','pin','testPin','card','testCard','qrPayload','qrImage','studioPanel','terminalPanel']){
  assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 }
 assert.match(html,/External SDK required/);assert.match(html,/Matching and liveness SDK pending/);
 assert.match(html,/id="renewalMetric">Not checked/);assert.match(source,/r\.renewalEnabled===true\?'Auto · 30 days':r\.renewalEnabled===false\?'Manual · 30 days':'Policy unknown'/);assert.match(html,/does not confirm online connectivity/);
});
