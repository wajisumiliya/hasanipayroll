import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {HQ_HTML,HQ_JS} from '../src/attendance-hq-ui.js';
import {summarize} from '../src/attendance-hq.js';
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.open=false;this.value='';this.listeners={};this.attributes={};this.textContent='';this.classList={toggle(){}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this.value='';this.textContent='';}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,f){this.listeners[k]=f;}
 get options(){return this.children;}
 showModal(){this.open=true;}
 close(){this.open=false;this.listeners.close?.();}
 focus(){}
 get text(){return this.textContent+this.children.map(n=>n.text).join(' ');}
}
function fixture(){
 const elements=Object.fromEntries([...HQ_HTML.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const document={getElementById:id=>{assert.ok(elements[id],id);return elements[id];},createElement:tag=>new Element(tag),querySelectorAll:()=>[]};
 const printed=[];const ctx=vm.createContext({document,Node:Element,setInterval(fn,ms){assert.equal(ms,60000);},window:{print(){printed.push(true);}},console});
 vm.runInContext(HQ_JS+'\n;globalThis.fixture={set(v){data=v;render();},renderDetail,breakInfo,signOut,setAnalytics(v){analytics=v;renderAnalytics();},clearAnalytics,setRecon(v){recon=v;renderRecon(true);},workforceSummary,overbreak,breakAllowance,platinumDuration,tickBreak(age){updatePlatinumTimers(platinumAt+age*1000);},stale(){snapshotStale=true;updatePlatinumTimers(platinumAt+30000);}};',ctx);
 return {elements,ui:ctx.fixture,printed};
}
const stamp={date:'2026-12-20',time:'17:30:00'};
const branches=[{id:'B',name:'ALOR SETAR'},{id:'J',name:'JITRA'}];
const employees=['Amira Test','Faris Test','Siti Test','Kumar Test','Hana Test','Amin Test','Jaya Test','Rina Test'].map((name,i)=>({employee_id:'TEST'+(i+1),name,branch_id:i<5?'B':'J'}));
const roster=employees.map(e=>({...e,shift_start:'08:30',shift_end:'17:00',break_minutes:60}));
const records=[{...employees[0],status:'Present',check_in:'08:35',afternoon_in:'16:20'},{...employees[1],status:'Present',check_in:'08:25',check_out:'17:10'},{...employees[2],status:'Absent'},{...employees[3],status:'AL'},{...employees[5],status:'Present',check_in:'09:00',overtime_in:'17:00'},{...employees[6],status:'Present',check_in:'08:00'}];
const data={...stamp,...summarize(branches,employees,records,[],roster,stamp)};
test('all eight flash cards open exact live snapshot counts including zero',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.stats.children.length,8);
 for(const card of e.stats.children){card.onclick();assert.equal(e.detailDialog.open,true);const n=data.totals[card.dataset.metric];assert.equal(e.detailCount.textContent,n+' of '+n+' employees');e.closeDetail.onclick();assert.equal(e.detailDialog.open,false);}
 const zero={...stamp,...summarize(branches,employees,[],[],[],stamp)};ui.set(zero);e.stats.children.find(c=>c.dataset.metric==='onBreak').onclick();assert.equal(e.detailCount.textContent,'0 of 0 employees');assert.match(e.detailRows.text,/No matching employees/);
});
test('on break details show only open breaks, name/ID, actual IN, elapsed, all punches and alerts',()=>{
 const {elements:e,ui}=fixture();ui.set(data);e.stats.children.find(c=>c.dataset.metric==='onBreak').onclick();
 assert.equal(e.detailRows.children.length,2);assert.match(e.detailRows.text,/Amira Test.*TEST1.*Afternoon.*16:20.*1h 10m/s);assert.match(e.detailRows.text,/Amin Test.*Evening.*17:00.*0h 30m/s);assert.doesNotMatch(e.detailRows.text,/Faris Test/);
 e.detailRows.children[0].children[0].children[0].onclick();assert.equal(e.punchDetail.hidden,false);assert.match(e.punchTimes.text,/MAIN IN.*08:35/s);assert.match(e.punchTimes.text,/AFTERNOON IN.*16:20/s);
 e.detailBranch.value='J';e.detailBranch.onchange();assert.equal(e.detailCount.textContent,'1 of 1 employees');assert.equal(e.punchDetail.hidden,true);e.detailSearch.value='no match';e.detailSearch.oninput();assert.equal(e.detailCount.textContent,'0 of 1 employees');
});
test('branch number drilldown, live refresh and logout clear',()=>{
 const {elements:e,ui}=fixture();ui.set(data);e.branchRows.children[0].children[5].children[0].onclick();assert.equal(e.detailBranch.value,'B');assert.equal(e.detailCount.textContent,'1 of 1 employees');
 const next={...stamp,time:'17:31:00',...summarize(branches,employees,records,[],roster,{...stamp,time:'17:31:00'})};ui.set(next);assert.equal(e.detailBranch.value,'B');assert.match(e.detailRows.text,/1h 11m/);
 ui.signOut();assert.equal(e.detailDialog.open,false);assert.equal(e.detailRows.children.length,0);assert.equal(e.punchDetail.hidden,true);
});


test('live workforce flash cards count and drill down exactly',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.workforceStats.children.length,5);
 const counts={working:1,completed:1,onBreak:2,unconfirmed:2,overbreak:1};
 for(const c of e.workforceStats.children){
  c.onclick();const n=counts[c.dataset.metric];assert.equal(e.detailCount.textContent,n+' of '+n+' employees');e.closeDetail.onclick();
 }
 e.workforceStats.children.find(c=>c.dataset.metric==='overbreak').onclick();
 assert.match(e.detailRows.text,/Amira Test.*10 min over/s);
 assert.doesNotMatch(e.detailRows.text,/Amin Test/);
 e.detailRows.children[0].children[0].children[0].onclick();
 assert.match(e.timeline.text,/MAIN IN.*08:35.*AFTERNOON IN.*16:20/s);
 assert.doesNotMatch(e.timeline.text,/MAIN OUT/);
});
test('branch attendance and punctuality use assigned shifts, with no eligible denominator as dash',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 const all=ui.workforceSummary(data.people);
 assert.equal(all.attendance,'57%');assert.equal(all.punctuality,'50%');assert.equal(all.overbreak,1);
 assert.equal(ui.workforceSummary([]).attendance,'—');
 assert.equal(ui.workforceSummary([{state:'CLOCKED_IN',shift:{state:'UNKNOWN'},breakRemaining:null}]).punctuality,'—');
 assert.equal(ui.overbreak({state:'CLOCKED_IN',breakRemaining:null}),false);
 assert.equal(ui.overbreak({state:'NON_WORKING',breakRemaining:-60}),false);
 assert.equal(e.reportRows.children.length,3);
 assert.match(e.reportRows.children[2].text,/HQ total/);
 assert.match(e.reportStamp.textContent,/2026-12-20 17:30:00 MYT/);
 ui.signOut();assert.equal(e.workforceStats.children.length,0);assert.equal(e.reportRows.children.length,0);assert.equal(e.timeline.children.length,0);assert.equal(e.printReport.disabled,true);
});

test('analytics renders branch ranking, trend, repeated-late filter, employee history and clears on signout',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.analyticsFrom.value,'2026-12-13');assert.equal(e.analyticsTo.value,'2026-12-19');
 const totals={scheduled:4,arrivals:3,onTime:1,late:2,overbreak:1,breakReview:1,attendancePct:75,punctualityPct:33.3};
 const p={employeeId:'TEST1',name:'Employee Test',branchId:'B',branchName:'ALOR SETAR',...totals,missing:1,history:[{date:'2026-12-19',state:'ON_BREAK',in:'08:45',breakReview:true,missing:true}]};
 ui.setAnalytics({from:'2026-12-13',to:'2026-12-19',totals,branches:[{id:'B',name:'ALOR SETAR',rank:1,...totals}],trend:[{date:'2026-12-19',...totals}],employees:[p]});
 assert.equal(e.analyticsResult.hidden,false);assert.match(e.analyticsStats.text,/75%/);assert.match(e.analyticsTrend.text,/2026-12-19.*75%/s);
 e.analyticsRepeat.value='late';e.analyticsRepeat.onchange();assert.match(e.analyticsEmployees.text,/Employee Test/);
 e.analyticsEmployees.children[0].children[0].children[0].onclick();assert.match(e.analyticsHistoryRows.text,/Open break .*review/);
 e.analyticsRepeat.value='overbreak';e.analyticsRepeat.onchange();assert.match(e.analyticsEmployees.text,/No matching employees/);assert.equal(e.analyticsHistory.hidden,true);
 ui.signOut();assert.equal(e.analyticsResult.hidden,true);assert.equal(e.analyticsEmployees.children.length,0);assert.equal(e.analyticsExport.disabled,true);
});

test('executive filter cards, branch comparison, break timeline, refresh and logout',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.execKpis.children.length,9);
 e.execKpis.children.find(c=>c.dataset.metric==='onBreak').onclick();
 assert.equal(e.execRows.children.length,2);assert.match(e.execRows.text,/Amira Test.*AFTERNOON.*1h 10m/s);
 e.execRows.children[0].children[0].children[0].onclick();assert.equal(e.detailDialog.open,true);assert.match(e.timeline.text,/AFTERNOON IN.*16:20/s);e.closeDetail.onclick();
 e.execBranch.value='J';e.execBranch.onchange();assert.equal(e.execRows.children.length,1);assert.match(e.execRows.text,/Amin Test/);
 e.execSearch.value='missing';e.execSearch.oninput();assert.match(e.execRows.text,/No matching employees/);
 e.execReset.onclick();assert.equal(e.execRows.children.length,8);
 e.execBranches.children[0].children[2].children[0].onclick();assert.equal(e.execBranch.value,'B');assert.equal(e.execRows.children.length,1);assert.match(e.execRows.text,/Faris Test/);
 ui.signOut();assert.equal(e.execRows.children.length,0);assert.equal(e.execKpis.children.length,0);assert.equal(e.execExcel.disabled,true);assert.equal(e.execPdf.disabled,true);
});

test('reconciliation KPI, employee drilldown, filters and logout preserve premium UI',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 const profiles=[{employeeId:'E1',name:'One',branchId:'B',branchName:'HQ',expectedDays:1,submittedDays:1,payrollEligibleDays:1,reviewDays:1,missingDays:0,unsubmittedDays:0,varianceDays:1,lateDays:1,earlyDays:0,overbreakDays:0,payrollStatus:'SAVED',payrollChanged:true,closing:'NEEDS_REVIEW',savedPayroll:{lateDeduction:1},days:[{date:'2026-11-30',status:'Present',submitted:true,punches:{check_in:'08:30'},rawNetMinutes:400,savedNetMinutes:450,varianceMinutes:-50,flags:['NET_VARIANCE']}]},{employeeId:'E2',name:'Two',branchId:'J',branchName:'Jitra',expectedDays:1,submittedDays:0,payrollEligibleDays:0,reviewDays:1,missingDays:1,unsubmittedDays:0,varianceDays:0,payrollStatus:'NOT_CREATED',closing:'NEEDS_REVIEW',days:[]}];
 ui.setRecon({period:'2026-11',through:'2026-11-30',complete:true,people:profiles,branches:[{id:'B',name:'HQ'},{id:'J',name:'Jitra'}]});
 assert.equal(e.reconKpis.children.length,8);e.reconKpis.children.find(b=>b.dataset.metric==='variance').onclick();assert.equal(e.reconRows.children.length,1);assert.match(e.reconRows.text,/One/);
 e.reconRows.children[0].children[0].children[0].onclick();assert.match(e.reconDetailRows.text,/08:30.*NET_VARIANCE/s);
 e.reconReset.onclick();e.reconBranch.value='J';e.reconBranch.onchange();assert.match(e.reconRows.text,/Two/);assert.equal(e.reconDetail.hidden,true);
 ui.signOut();assert.equal(e.reconRows.children.length,0);assert.equal(e.reconExcel.disabled,true);
});


test('V6 command centre uses recorded data and clears private presentation on sign out',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.v60Rate.textContent,'50.0% recorded present');
 assert.equal(e.v60Branches.children.length,branches.length);
 assert.equal(e.v60Breaks.children.length,2);
 assert.match(e.v60Activity.text,/Amin Test.*EVENING IN/s);
 e.v60Breaks.children[0].onclick();
 assert.equal(e.detailDialog.open,true);
 assert.equal(e.punchDetail.hidden,false);
 assert.match(e.v60ProfileMeta.textContent,/ALOR SETAR.*On break/);
 assert.equal(e.v60ProfileMetrics.children.length,4);
 assert.match(e.v60ProfileMetrics.text,/Assigned net.*Recorded net.*Break used.*Duration compliance/s);
 e.navBreaks.onclick();assert.equal(e.detailCount.textContent,'2 of 2 employees');
 e.navEmployees.onclick();assert.equal(e.detailCount.textContent,'8 of 8 employees');
 e.navToggle.onclick();assert.equal(e.app.dataset.compact,'true');e.navToggle.onclick();assert.equal(e.app.dataset.compact,'false');
 ui.signOut();for(const id of ['v60Activity','v60Overview','v60Branches','v60Trend','v60Breaks','v60ProfileMetrics'])assert.equal(e[id].children.length,0);
 assert.equal(e.v60ProfileMeta.textContent,'');
});


test('Platinum highlights only changed snapshot values and new recorded punches',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 assert.equal(e.stats.children.filter(c=>c.dataset.updated==='true').length,0);
 assert.equal(e.v60Activity.children.filter(c=>c.dataset.new==='true').length,0);
 assert.equal(e.v60Trend.children.length,24);
 const nextRecords=[...records,{...employees[4],status:'Present',check_in:'17:29'}];
 const next={...stamp,...summarize(branches,employees,nextRecords,[],roster,stamp)};
 ui.set(next);
 assert.equal(e.stats.children.find(c=>c.dataset.metric==='present').dataset.updated,'true');
 assert.equal(e.stats.children.find(c=>c.dataset.metric==='total').dataset.updated,undefined);
 assert.match(e.v60Activity.children.find(c=>c.dataset.new==='true').text,/Hana Test.*MAIN IN.*17:29/s);
 ui.set(next);
 assert.equal(e.stats.children.filter(c=>c.dataset.updated==='true').length,0);
 assert.equal(e.v60Activity.children.filter(c=>c.dataset.new==='true').length,0);
 ui.signOut();ui.set(next);
 assert.equal(e.v60Activity.children.filter(c=>c.dataset.new==='true').length,0);
});
test('Platinum break estimates are bounded to the recorded snapshot, and clear on logout',()=>{
 const {elements:e,ui}=fixture();ui.set(data);
 const timer=e.v60Breaks.children[0].children.at(-1);
 assert.match(timer.textContent,/01:10:00 elapsed · 00:10:00 over · est\./);
 ui.tickBreak(30);assert.match(timer.textContent,/01:10:30 elapsed · 00:10:30 over · est\./);
 ui.tickBreak(61);assert.match(timer.textContent,/01:10:00 elapsed · 00:10:00 over · snapshot/);
 ui.stale();assert.match(timer.textContent,/snapshot/);
 ui.signOut();assert.equal(e.v60Breaks.children.length,0);
});
