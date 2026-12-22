import test from 'node:test';
import assert from 'node:assert/strict';
import {assertHqAdmin,summarize,analyticsDates,summarizeAnalytics,writeAnalyticsWorkbook,executiveReport,writeExecutiveWorkbook,validateCorrection,enforcePilotDevice,installAttendanceHq} from '../src/attendance-hq.js';
import {HQ_JS} from '../src/attendance-hq-ui.js';
const stamp={date:'2026-12-20',time:'17:30:00'};
const admin={user:{role:'ADMIN',isActive:true,username:'hq-admin'},auth:{app_metadata:{}}};
const raw={status:'Present',is_submitted:false,check_in:'08:35',check_out:null,morning_in:'10:00',morning_out:'10:15'};
test('HQ authorization excludes all scoped and non-admin accounts',()=>{
 assert.equal(assertHqAdmin(admin),'hq-admin');
 for(const user of [{role:'EMPLOYEE'},{role:'BRANCH'},{isActive:false},{admin_scope:{}},{mustChangePassword:true},{username:null}])assert.throws(()=>assertHqAdmin({...admin,user:{...admin.user,...user}}),{status:403});
 for(const m of [{staff_scope:'attendance'},{is_reviewer:true}])assert.throws(()=>assertHqAdmin({...admin,auth:{app_metadata:m}}),{status:403});
});
test('dashboard counts actual punch, explicit absence, unknown, nonworking and current break separately',()=>{
 const branches=[{id:'B',name:'Branch B'}];
 const employees=['A','B','C','D','E'].map(employee_id=>({employee_id,name:employee_id,branch_id:'B'}));
 const roster=employees.map(e=>({...e,shift_start:'08:30',shift_end:'17:00',break_minutes:60}));
 const r=summarize(branches,employees,[{...employees[0],...raw,afternoon_in:'16:20'},{...employees[1],status:'Absent'},{...employees[3],status:'AL'}],[],roster,stamp);
 assert.deepEqual(r.totals,{total:5,present:1,absent:1,late:1,onBreak:1,missing:4,unconfirmed:2,nonWorking:1,alerts:4}); // missing A/B/C/E: shift ended A, missing IN B/C/E
});
test('daily roster overrides weekly and unknown does not fabricate lateness',()=>{
 const e={employee_id:'A',name:'A',branch_id:'B'};
 const r=summarize([{id:'B',name:'B'}],[e],[],[{...e,assignment_type:'OFF'}],[{...e,shift_start:'08:30',shift_end:'17:00',break_minutes:60}],stamp);
 assert.equal(r.totals.nonWorking,1);assert.equal(r.totals.alerts,0);
});
test('only a consistent missing punch on today raw record can be approved',()=>{
 assert.equal(validateCorrection(raw,'check_out','17:15',stamp.date,stamp),'check_out');
 for(const [row,f,t,d] of [[raw,'check_in','08:30',stamp.date],[{...raw,is_submitted:true},'check_out','17:15',stamp.date],[{...raw,approved_ot_minutes:10},'check_out','17:15',stamp.date],[{...raw,work_minutes:500},'check_out','17:15',stamp.date],[raw,'check_out','18:15',stamp.date],[raw,'check_out','07:15',stamp.date],[raw,'status','15:15',stamp.date],[raw,'check_out','17:15','2026-12-19'],[{...raw,afternoon_in:'15:00'},'check_out','17:15',stamp.date]])assert.throws(()=>validateCorrection(row,f,t,d,stamp));
});
test('device control preserves pilot before initialization, blocks paused device and records heartbeat only when enabled',async()=>{
 const calls=[];let exists=false,enabled=false;const db={query:async(sql,p)=>{calls.push([sql,p]);return {rows:sql.includes('to_regclass')?[{exists}]:[{enabled}]};}};
 await enforcePilotDevice(db);exists=true;
 await assert.rejects(enforcePilotDevice(db,{lock:true}),{status:503});
 assert.ok(calls.some(([s])=>s.includes('pg_advisory_xact_lock')));
 enabled=true;await enforcePilotDevice(db,{heartbeat:true});assert.ok(calls.some(([s])=>s.includes('last_seen_at=now()')));
});
test('correction audit failure rolls back live update; success commits atomically',async()=>{
 const routes={},ops=[];let auditFail=true;
 const db={query:async(sql,p)=>{ops.push(sql);if(sql.includes('to_regclass'))return {rows:[{exists:true}]};if(sql.includes('SELECT to_jsonb(a)'))return {rows:[{row:{...raw,branch_id:'B'}}]};if(sql.startsWith('UPDATE public.attendance'))return {rowCount:1};if(sql.includes('INSERT INTO app_private.attendance_hq_audit')&&auditFail)throw Error('audit');return {rows:[]};},release(){}};
 const app={get:(path,...hs)=>routes[path]=hs.at(-1),post:(path,...hs)=>routes[path]=hs.at(-1)};
 installAttendanceHq(app,{authenticate(){},pool:{connect:async()=>db,query:db.query},now:()=>new Date('2026-12-20T09:30:00Z')});
 const call=async(req)=>{let code=200,body;await routes['/api/attendance-hq/correct'](req,{set(){},status(c){code=c;return this;},json(p){body=p;}});return {code,body};};
 const req={...admin,body:{employeeId:'A',date:stamp.date,field:'check_out',time:'17:15',reason:'Verified supervisor record',confirm:true}};
 assert.equal((await call({...req,user:{...admin.user,role:'BRANCH'}})).code,403);assert.equal(ops.length,0);
 assert.equal((await call(req)).code,503);assert.ok(ops.includes('ROLLBACK'));assert.ok(!ops.includes('COMMIT'));
 auditFail=false;ops.length=0;assert.equal((await call(req)).body.saved,true);assert.ok(ops.includes('COMMIT'));assert.ok(ops.some(x=>x.includes('INSERT INTO app_private.attendance_hq_audit')));
});
test('browser script parses without inline execution dependencies',()=>{assert.doesNotThrow(()=>new Function(HQ_JS));});


test('analytics accepts only real completed dates and maximum 31 days',()=>{
 assert.deepEqual(analyticsDates('2026-11-30','2026-12-02','2026-12-22'),['2026-11-30','2026-12-01','2026-12-02']);
 assert.equal(analyticsDates('2026-11-21','2026-12-21','2026-12-22').length,31);
 for(const [a,b] of [['2026-11-20','2026-12-21'],['2026-12-22','2026-12-22'],['2026-02-30','2026-03-01'],['2026-12-20','2026-12-19'],[{},'2026-12-21']])assert.throws(()=>analyticsDates(a,b,'2026-12-22'),{status:400});
});
const historicalBranches=[{id:'B',name:'Branch B'},{id:'J',name:'Branch J'}];
const historicalEmployees=[{employee_id:'A',name:'=NOT_A_FORMULA',branch_id:'B'},{employee_id:'B',name:'Test B',branch_id:'B'},{employee_id:'C',name:'Test C',branch_id:'J'}];
const day1='2026-12-20',day2='2026-12-21';
const historicalRoster=historicalEmployees.slice(0,2).map(e=>({...e,roster_year:2026,roster_month:12,week_number:3,shift_start:'08:30',shift_end:'17:00',break_minutes:30}));
const roster2=historicalRoster.map(r=>({...r,week_number:3})); // both dates are payroll week 3
const historicalRows=[
 {...historicalEmployees[0],date:day1,status:'Present',check_in:'08:40',check_out:'17:00',morning_in:'10:00',morning_out:'10:45'},
 {...historicalEmployees[0],date:day2,status:'Present',check_in:'08:45',afternoon_in:'12:00'},
 {...historicalEmployees[1],date:day1,status:'Absent'},
 {...historicalEmployees[2],date:day1,status:'Present',check_in:'08:30',check_out:'17:00'},
];
const historicalReport=summarizeAnalytics(historicalBranches,historicalEmployees,historicalRows,[],roster2,[day1,day2]);
test('historical analytics keep assigned denominators and never extend open breaks to midnight',()=>{
 const t=historicalReport.totals;
 assert.equal(t.scheduled,4);assert.equal(t.arrivals,2);assert.equal(t.attendancePct,50);assert.equal(t.punctualityPct,0);
 assert.equal(t.late,2);assert.equal(t.overbreak,1);assert.equal(t.breakReview,1);assert.equal(t.unconfirmed,1);assert.equal(t.absent,1);assert.equal(t.unknownShift,1);
 assert.equal(historicalReport.branches[0].rank,1);assert.equal(historicalReport.branches[1].rank,null);
 const a=historicalReport.employees.find(p=>p.employeeId==='A');assert.equal(a.history[0].overbreakMinutes,15);assert.equal(a.history[1].overbreakMinutes,null);assert.equal(a.history[1].breakReview,true);
});
test('analytics authorization and bounded read-only SQL routes',async()=>{
 const routes={},calls=[];const app={get:(path,...hs)=>routes[path]=hs.at(-1),post(){}};
 const pool={query:async(sql,params)=>{calls.push({sql,params});return {rows:sql.includes('public.branches')?historicalBranches:sql.includes('public.employees')?historicalEmployees:sql.includes('public.attendance')?historicalRows:sql.includes('monthly_rosters')?roster2:[]};}};
 installAttendanceHq(app,{authenticate(){},pool,now:()=>new Date('2026-12-22T02:00:00Z')});
 const call=async(path,req)=>{let code=200,body,cache;await routes[path](req,{set(k,v){if(k==='Cache-Control')cache=v;},status(c){code=c;return this;},json(v){body=v;}});return {code,body,cache};};
 const req={...admin,query:{from:day1,to:day2}};
 assert.equal((await call('/api/attendance-hq/analytics',{...req,user:{...admin.user,role:'BRANCH'}})).code,403);
 assert.equal((await call('/api/attendance-hq/analytics.xlsx',{...req,user:{...admin.user,role:'EMPLOYEE'}})).code,403);
 assert.equal((await call('/api/attendance-hq/analytics',{...req,query:{from:day1,to:'2026-12-22'}})).code,400);
 assert.equal(calls.length,0);const r=await call('/api/attendance-hq/analytics',req);assert.equal(r.code,200);assert.equal(r.cache,'no-store');assert.equal(r.body.totals.overbreak,1);assert.equal(calls.length,5);assert.ok(calls.every(x=>x.sql.startsWith('SELECT')));assert.deepEqual(calls.find(x=>x.sql.includes('public.attendance')).params,[day1,day2]);
});
test('workbook projection includes notes, branch ranking and literal employee names',()=>{
 const sheets={};const fake={addWorksheet(name){const rows=[];sheets[name]=rows;return {addRow(r){rows.push(r)},addRows(rs){rows.push(...rs)},getRow(){return {}},getColumn(){return {}}}}};
 writeAnalyticsWorkbook(fake,historicalReport);
 assert.equal(Object.keys(sheets).length,6);assert.equal(sheets.Employees[1][1],'=NOT_A_FORMULA');assert.equal(typeof sheets.Employees[1][1],'string');
 assert.equal(sheets['Employee history'].length,6);assert.match(sheets['Report notes'].map(r=>r.join(' ')).join(' '),/current active/i);
});
test('native Excel endpoint writes a valid workbook with literal names',async t=>{
 let ExcelJS;try{({default:ExcelJS}=await import('exceljs'));}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'){t.skip('ExcelJS dependency not installed in this local workspace');return;}throw e;}
 const routes={},app={get:(path,...hs)=>routes[path]=hs.at(-1),post(){}};
 const pool={query:async sql=>({rows:sql.includes('public.branches')?historicalBranches:sql.includes('public.employees')?historicalEmployees:sql.includes('public.attendance')?historicalRows:sql.includes('monthly_rosters')?roster2:[]})};
 installAttendanceHq(app,{authenticate(){},pool,now:()=>new Date('2026-12-22T02:00:00Z')});
 let bytes,code=200,mime;const headers={};
 await routes['/api/attendance-hq/analytics.xlsx']({...admin,query:{from:day1,to:day2}},{set(k,v){headers[k]=v;},type(v){mime=v;return this;},send(v){bytes=v;},status(c){code=c;return this;},json(v){bytes=v;}});
 assert.equal(code,200);assert.equal(headers['Cache-Control'],'no-store');assert.match(mime,/spreadsheetml/);assert.ok(Buffer.isBuffer(bytes));
 const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);const name=book.getWorksheet('Employees').getCell('B2');assert.equal(name.value,'=NOT_A_FORMULA');assert.equal(name.type,ExcelJS.ValueType.String);assert.equal(book.getWorksheet('Employee history').rowCount,6);
});

test('executive shift duration uses only valid completed punches, actual allowance and assigned net',()=>{
 const b=[{id:'B',name:'HQ'}],employees=Array.from({length:10},(_,i)=>({employee_id:String(i),name:'Employee '+i,branch_id:'B'}));
 const roster=employees.map(e=>({...e,shift_start:'08:30',shift_end:'17:00',break_minutes:60}));
 roster[8].shift_end='03:00';roster[9].break_minutes=600;
 const rows=employees.map((e,i)=>({...e,status:'Present',check_in:'08:30',check_out:'17:00',morning_in:'10:00',morning_out:'11:00',...([
 {},{check_in:'09:00'},{check_out:null,morning_out:null},{morning_out:null},{check_out:'18:00'},{morning_out:'bad'},{evening_in:'15:00'},{status:'OFF'},{},{}
 ][i])}));
 const snap={...stamp,...summarize(b,employees,rows,[],roster,stamp)};
 const x=snap.people.map(p=>p.executive);
 assert.equal(x[0].plannedSeconds,27000);assert.equal(x[0].actualSeconds,27000);assert.equal(x[0].compliance,'MET');
 assert.equal(x[1].actualSeconds,25200);assert.equal(x[1].compliance,'SHORT');
 assert.equal(x[2].compliance,'PENDING');assert.equal(x[2].actualSeconds,null);assert.equal(x[2].activeBreak,'MORNING');assert.equal(x[2].activeBreakSeconds,27000);assert.equal(x[2].overbreak,true);
 for(const i of [3,4,5,6,8,9]){assert.equal(x[i].compliance,'REVIEW',String(i));assert.equal(x[i].actualSeconds,null);}
 assert.equal(x[7].compliance,'NOT_APPLICABLE');
 const r=executiveReport(snap,{branch:'B',search:'Employee',metric:'short'});assert.equal(r.people.length,1);assert.equal(r.people[0].employeeId,'1');
 assert.equal(executiveReport(snap,{metric:'onBreak'}).people.length,1);assert.throws(()=>executiveReport(snap,{metric:'unknown'}),{status:400});
 const sheets={};writeExecutiveWorkbook({addWorksheet(name){const rows=[];sheets[name]=rows;return {addRow(r){rows.push(r)},addRows(rs){rows.push(...rs)},getRow(){return {}},getColumn(){return {}}};}},r);
 assert.equal(sheets.Employees.length,2);assert.equal(sheets.Employees[1][0],'1');assert.equal(sheets.Employees[1][7],450);assert.equal(sheets.Employees[1][8],420);
});
test('executive Excel route preserves admin scope and exports real workbook',async t=>{
 const routes={},calls=[],app={get:(path,...hs)=>routes[path]=hs.at(-1),post(){}};
 const pool={query:async sql=>{calls.push(sql);return {rows:sql.includes('public.branches')?historicalBranches:sql.includes('public.employees')?historicalEmployees:sql.includes('public.attendance')?historicalRows.slice(0,1):sql.includes('monthly_rosters')?roster2:[]};}};
 installAttendanceHq(app,{authenticate(){},pool,now:()=>new Date('2026-12-20T09:30:00Z')});
 const call=async req=>{let code=200,body,mime;const headers={};await routes['/api/attendance-hq/executive.xlsx'](req,{set(k,v){headers[k]=v;},type(v){mime=v;return this;},send(v){body=v;},status(c){code=c;return this;},json(v){body=v;}});return {code,body,mime,headers};};
 assert.equal((await call({...admin,user:{...admin.user,role:'BRANCH'}})).code,403);assert.equal(calls.length,0);
 assert.equal((await call({...admin,query:{metric:'bad'}})).code,400);
 let ExcelJS;try{({default:ExcelJS}=await import('exceljs'));}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'){t.skip('ExcelJS dependency not installed in this local workspace');return;}throw e;}
 const r=await call({...admin,query:{branch:'B',search:'NOT_A_FORMULA',metric:'all'}});assert.equal(r.code,200);assert.equal(r.headers['Cache-Control'],'no-store');assert.match(r.mime,/spreadsheetml/);assert.ok(calls.every(s=>s.startsWith('SELECT')));
 const book=new ExcelJS.Workbook();await book.xlsx.load(r.body);const ws=book.getWorksheet('Employees');assert.equal(ws.rowCount,2);assert.equal(ws.getCell('B2').value,'=NOT_A_FORMULA');assert.equal(ws.getCell('B2').type,ExcelJS.ValueType.String);
});
