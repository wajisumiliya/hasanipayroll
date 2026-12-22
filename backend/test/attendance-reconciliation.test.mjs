import test from 'node:test';
import assert from 'node:assert/strict';
import {reconciliationPeriod,auditDay,buildReconciliation,filterReconciliation,readReconciliation,writeReconciliationWorkbook} from '../src/attendance-reconciliation.js';
import {installAttendanceHq} from '../src/attendance-hq.js';
const date='2026-11-30',base={employee_id:'E1',branch_id:'B',date,status:'Present',is_submitted:true,check_in:'08:30',check_out:'17:00',morning_in:'10:00',morning_out:'11:00',net_working_minutes:450};
const roster={employee_id:'E1',branch_id:'B',shift_start:'08:30',shift_end:'17:00',break_minutes:60};
test('period includes only completed MYT dates and rejects invalid/future months',()=>{
 const p=reconciliationPeriod('2026-12','2026-12-22');assert.equal(p.dates.length,21);assert.equal(p.complete,false);
 assert.equal(reconciliationPeriod('2024-02','2024-03-01').dates.length,29);
 assert.equal(reconciliationPeriod('2026-11','2026-12-01').complete,true);
 for(const m of ['2026-13','2027-01','2026-1',{},null])assert.throws(()=>reconciliationPeriod(m,'2026-12-22'),{status:400});
});
test('valid net comparison uses raw completed breaks and one-minute tolerance',()=>{
 const a=auditDay([base],[roster],date,'B');assert.equal(a.rawNetMinutes,450);assert.equal(a.varianceMinutes,0);assert.equal(a.plannedMinutes,450);assert.deepEqual(a.flags,[]);
 const b=auditDay([{...base,check_in:'08:45',check_out:'16:45',morning_out:'11:15',net_working_minutes:450}],[roster],date,'B');assert.equal(b.rawNetMinutes,405);assert.equal(b.varianceMinutes,-45);for(const f of ['LATE_ARRIVAL','EARLY_DEPARTURE','OVERBREAK','NET_SHORT','NET_VARIANCE'])assert.ok(b.flags.includes(f));
 assert.ok(!auditDay([{...base,net_working_minutes:449}],[roster],date,'B').flags.includes('NET_VARIANCE'));
});
test('incomplete, malformed, duplicate, overlapping and legacy punches never fabricate durations',()=>{
 for(const [patch,flag] of [[{check_out:null},'MISSING_MAIN'],[{morning_out:null},'INCOMPLETE_BREAK'],[{afternoon_in:'10:30',afternoon_out:'11:30'},'OVERLAPPING_BREAKS'],[{morning_in:'bad'},'INVALID_PUNCH'],[{evening_in:'15:00'},'LEGACY_BREAK_REVIEW'],[{check_out:'05:00'},'MAIN_ORDER_REVIEW']]){
  const a=auditDay([{...base,...patch}],[roster],date,'B');assert.equal(a.rawNetMinutes,null);assert.equal(a.varianceMinutes,null);assert.ok(a.flags.includes(flag),flag);
 }
 assert.deepEqual(auditDay([base,base],[roster],date,'B').flags,['DUPLICATE_ATTENDANCE']);
 assert.deepEqual(auditDay([],[],date,'B').flags,['MISSING_RECORD']);
});
test('non-working, explicit absent and special approvals are not treated as ordinary punch shortfalls',()=>{
 const noPunch={...base,check_in:null,check_out:null,morning_in:null,morning_out:null,net_working_minutes:0};
 for(const status of ['OFF','AL','Absent']){const a=auditDay([{...noPunch,status}],[],date,'B');assert.deepEqual(a.flags,[]);assert.equal(a.rawNetMinutes,null);}
 const a=auditDay([{...noPunch,is_submitted:false,status:'UNPAID',is_unpaid:true}],[],date,'B');assert.equal(a.payrollEligible,true);assert.ok(a.flags.includes('UNSUBMITTED'));
 assert.ok(auditDay([{...base,status:'PH',is_public_holiday:true}],[roster],date,'B').flags.includes('SPECIAL_DAY_REVIEW'));
 const b=auditDay([{...base,is_submitted:false,approved_ot_minutes:0}],[roster],date,'B');assert.equal(b.payrollEligible,true);assert.equal(b.varianceMinutes,null);
});
const fixture={period:reconciliationPeriod('2026-11','2026-12-01'),branches:[{id:'B',name:'HQ'},{id:'J',name:'Jitra'}],employees:[{employee_id:'E1',name:'=Literal',branch_id:'B',joining_date:date},{employee_id:'E2',name:'Two',branch_id:'J',joining_date:date}],attendance:[{...base,updated_at:'2026-12-01T05:00:00Z'}],daily:[{...roster,date}],weekly:[],payroll:[{employee_id:'E1',is_published:true,updated_at:'2026-12-01T04:00:00Z',late_deduction:'12.30',unpaid_deduction:'0',overtime:'23.00',cuti_umum:'0'}]};
test('month review distinguishes missing, newer attendance, payroll state, join date and filters',()=>{
 const r=buildReconciliation(fixture),[one,two]=r.people;
 assert.equal(one.expectedDays,1);assert.equal(one.submittedDays,1);assert.equal(one.payrollChanged,true);assert.equal(one.payrollStatus,'PUBLISHED');assert.equal(one.savedPayroll.lateDeduction,12.3);assert.equal(one.closing,'NEEDS_REVIEW');
 assert.equal(two.missingDays,1);assert.equal(two.payrollStatus,'NOT_CREATED');assert.equal(two.closing,'NEEDS_REVIEW');
 const a=filterReconciliation(r,{branch:'B',search:'literal',metric:'payrollChanged'});assert.equal(a.people.length,1);assert.equal(a.totals.payrollChanged,1);assert.equal(a.branches.length,1);assert.throws(()=>filterReconciliation(r,{metric:'unknown'}),{status:400});
 const clear=buildReconciliation({...fixture,payroll:[]}).people[0];assert.equal(clear.closing,'REVIEW_CLEAR');assert.equal(clear.payrollStatus,'NOT_CREATED');
 const transfer=buildReconciliation({...fixture,attendance:[{...base,branch_id:'J'}]}).people[0];assert.ok(transfer.days[0].flags.includes('BRANCH_MISMATCH'));assert.equal(transfer.closing,'NEEDS_REVIEW');
});
test('read reconciliation queries only existing fields, all SELECT, month bound and no sensitive salary or bank fields',async()=>{
 const calls=[],pool={query:async(sql,params)=>{calls.push([sql,params]);return {rows:sql.includes('public.branches')?fixture.branches:sql.includes('public.employees')?fixture.employees:sql.includes('public.attendance')?fixture.attendance:sql.includes('daily_rosters')?fixture.daily:sql.includes('public.payroll')?fixture.payroll:[]};}};
 const r=await readReconciliation(pool,{period:'2026-11'},{date:'2026-12-01'});assert.equal(r.people.length,2);assert.equal(calls.length,6);assert.ok(calls.every(([s])=>s.startsWith('SELECT')&&!/bank_account|basic_salary|new_ic_no|SELECT \*/i.test(s)));assert.deepEqual(calls.find(([s])=>s.includes('public.attendance'))[1],['2026-11-01','2026-11-30','2026-12-01']);
});
test('reconciliation routes reject scoped admins, employees, and branches before DB read',async()=>{
 const paths={},app={get:(p,...h)=>paths[p]=h.at(-1),post(){}},pool={query:async()=>{throw Error('unexpected query');}};installAttendanceHq(app,{authenticate(){},pool});
 for(const path of ['/api/attendance-hq/reconciliation','/api/attendance-hq/reconciliation.xlsx'])for(const user of [{role:'EMPLOYEE',isActive:true,username:'e'},{role:'BRANCH',isActive:true,username:'b'},{role:'ADMIN',isActive:true,username:'a',adminScoped:true}]){
  let code=200;await paths[path]({user,query:{period:'2026-11'}},{set(){},status(c){code=c;return this;},json(){}});assert.equal(code,403);
 }
});
test('native reconciliation XLSX exports literal employee names and daily details',async t=>{
 let ExcelJS;try{({default:ExcelJS}=await import('exceljs'));}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'){t.skip('ExcelJS unavailable locally');return;}throw e;}
 const report=filterReconciliation(buildReconciliation(fixture),{branch:'B'}),book=writeReconciliationWorkbook(new ExcelJS.Workbook(),report),bytes=await book.xlsx.writeBuffer(),read=new ExcelJS.Workbook();await read.xlsx.load(bytes);assert.equal(read.getWorksheet('Employees').getCell('B2').value,'=Literal');assert.equal(read.getWorksheet('Employees').getCell('B2').type,ExcelJS.ValueType.String);assert.equal(read.getWorksheet('Daily details').rowCount,2);
});
test('authenticated reconciliation endpoint succeeds and native Excel response matches filters',async t=>{
 const paths={},app={get:(p,...h)=>paths[p]=h.at(-1),post(){}},pool={query:async sql=>({rows:sql.includes('public.branches')?fixture.branches:sql.includes('public.employees')?fixture.employees:sql.includes('public.attendance')?fixture.attendance:sql.includes('daily_rosters')?fixture.daily:sql.includes('public.payroll')?fixture.payroll:[]})};
 installAttendanceHq(app,{authenticate(){},pool,now:()=>new Date('2026-12-01T01:00:00Z')});
 const call=async path=>{let code=200,body,mime;const headers={};await paths[path]({user:{role:'ADMIN',isActive:true,username:'admin'},query:{period:'2026-11',branch:'B'}},{set(k,v){headers[k]=v;},status(c){code=c;return this;},json(v){body=v;},type(v){mime=v;return this;},send(v){body=v;}});return {code,body,mime,headers};};
 const r=await call('/api/attendance-hq/reconciliation');assert.equal(r.code,200);assert.equal(r.body.people.length,1);assert.equal(r.headers['Cache-Control'],'no-store');
 let ExcelJS;try{({default:ExcelJS}=await import('exceljs'));}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'){t.skip('ExcelJS unavailable locally');return;}throw e;}
 const x=await call('/api/attendance-hq/reconciliation.xlsx');assert.equal(x.code,200);assert.match(x.mime,/spreadsheetml/);assert.equal(x.headers['Cache-Control'],'no-store');const book=new ExcelJS.Workbook();await book.xlsx.load(x.body);assert.equal(book.getWorksheet('Employees').rowCount,2);
});
