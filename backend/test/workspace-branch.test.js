import test from "node:test";
import assert from "node:assert/strict";
import {createPayrollBranchReporter} from "../src/workspace-branch.js";
test("only aggregate branch counts leave payroll; repeated authenticated requests deduplicate",async()=>{
 const queries=[],sent=[];let time=100000;
 const db={query:async(sql,args)=>{queries.push({sql,args});return {rows:sql.includes("acquired")?[{acquired:true}]:sql.includes("SELECT sampled.at")?[{sampled_at:new Date(time),branches:[{branch:"HQ",active_accounts:3},{branch:"Jitra",active_accounts:0}]}]:[]}},release(){}};
 const pool={query:db.query,connect:async()=>db};
 const r=createPayrollBranchReporter({pool,getKey:()=>"x".repeat(32),now:()=>time,fetchImpl:async(url,req)=>{sent.push({url,body:JSON.parse(req.body)});return {ok:true}}});
 assert.equal(await r.init(),true);
 assert.equal(await r.record({username:"fake",isActive:false}),false);
 assert.equal(await r.record({username:" TEST-ACCOUNT ",isActive:true,branch_id:"untrusted"}),true);
 assert.equal(await r.record({username:"test-account",isActive:true}),true);
 assert.equal(queries.filter(q=>q.sql.includes("INSERT INTO workspace_branch_private.activity")).length,1);
 assert.equal(await r.publish(),true);
 assert.deepEqual(sent[0].body,{app_id:"00000000-0000-4000-8000-000000000008",sampled_at:new Date(time).toISOString(),branches:[{branch:"HQ",active_accounts:3},{branch:"Jitra",active_accounts:0}]});
 assert.match(queries.find(q=>q.sql.includes("SELECT sampled.at")).sql,/JOIN public\.app_user/);
 assert.equal(JSON.stringify(sent).includes("test-account"),false);
});


test("existing reporting storage only; retry startup and diagnose rejection without raw errors",async()=>{
 const calls=[],warnings=[];let available=false,status=503;
 const db={query:async(sql)=>{calls.push(sql);
 if(sql.includes("LIMIT 0")&&!available)throw Error("private DB detail");
 return {rows:sql.includes("acquired")?[{acquired:true}]:sql.includes("SELECT sampled.at")?[{sampled_at:new Date(),branches:[]}]:[]};
 },release(){}};
 const reporter=createPayrollBranchReporter({pool:{query:db.query,connect:async()=>db},getKey:()=>"x".repeat(32),
 warn:(...args)=>warnings.push(args.join(" ")),fetchImpl:async()=>({ok:status===204,status})});
 assert.equal(await reporter.init(),false);
 assert.equal(await reporter.publish(),false);
 assert.equal(warnings.length,1);
 available=true;assert.equal(await reporter.publish(),false);
 assert.match(warnings.at(-1),/HTTP 503/);
 status=204;assert.equal(await reporter.publish(),true);
 assert.ok(!calls.some(sql=>/CREATE|ALTER|DROP|GRANT|REVOKE/i.test(sql)));
 assert.ok(!warnings.some(message=>message.includes("private DB detail")));
});
