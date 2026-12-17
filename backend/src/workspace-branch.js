// Local, short-lived activity only. Branches come from existing Payroll account/employee
// records. The only new outbound payload is aggregate branch labels, counts & sample time.
import {createHash} from "node:crypto";
const ENDPOINT="https://hasani-workspace-api.onrender.com/api/command/branch-snapshot";
const APP_ID="00000000-0000-4000-8000-000000000008";
export function createPayrollBranchReporter({pool, getKey=()=>process.env.WORKSPACE_PRESENCE_KEY, fetchImpl=globalThis.fetch, now=Date.now, warn=console.warn}={}){
 let ready=false,busy=false,lastLocalWrite=new Map(),lastWarning=null;
 function diagnostic(reason){if(reason===lastWarning)return;lastWarning=reason;warn("[PRESENCE] Payroll branch reporter:",reason);}

 const hasKey=()=>typeof getKey()==="string"&&getKey().length>=32;
 async function init(){
  if(!hasKey()){diagnostic("publisher key not configured");return false;}
  try{
   // Existing reporting storage only. No CREATE, ALTER, or migration at startup.
   await pool.query("SELECT account_key,last_seen FROM workspace_branch_private.activity LIMIT 0");
   ready=true;return true;
  }catch{ready=false;diagnostic("existing activity storage unavailable");return false}
 }
 async function record(user){
  if(!ready||!hasKey()||user?.isActive!==true)return false;
  const username=String(user.username??"").trim().toLowerCase();
  if(!username||username.length>256)return false;
  const accountKey=createHash("sha256").update(username).digest("hex"),at=now();
  if(lastLocalWrite.has(accountKey)&&at-lastLocalWrite.get(accountKey)<10000)return true;
  if(lastLocalWrite.size>=10000){for(const [name,time] of lastLocalWrite)if(time<at-90000)lastLocalWrite.delete(name);if(lastLocalWrite.size>=10000&&!lastLocalWrite.has(accountKey))return false}
  lastLocalWrite.set(accountKey,at);
  try{
   await pool.query(`INSERT INTO workspace_branch_private.activity(account_key,last_seen)
    VALUES(encode(sha256(convert_to(lower(trim($1::text)),'UTF8')),'hex'),clock_timestamp()) ON CONFLICT(account_key) DO UPDATE SET last_seen=excluded.last_seen
    WHERE workspace_branch_private.activity.last_seen<excluded.last_seen-interval '10 seconds'`,[username]);
   return true;
  }catch{lastLocalWrite.delete(accountKey);diagnostic("activity update failed");return false}
 }
 async function publish(){
  if(busy)return false;
  busy=true;
  let client,locked=false;
  try{
   if(!hasKey()){diagnostic("publisher key not configured");return false;}
   if(!ready&&!await init())return false;
   client=await pool.connect();
   locked=(await client.query("SELECT pg_try_advisory_lock(827162) AS acquired")).rows[0].acquired;
   if(!locked)return false;
   await client.query("DELETE FROM workspace_branch_private.activity WHERE last_seen<=now()-interval '90 seconds'");
   const result=await client.query(`WITH sampled AS(SELECT now() AS at), assignments AS (
    SELECT h.account_key, COALESCE(NULLIF(TRIM(e.branch_id::text),''),
      NULLIF(TRIM(a.branch_id::text),'')) AS assigned_branch
    FROM workspace_branch_private.activity h
    JOIN public.app_user a ON encode(sha256(convert_to(lower(trim(a.username)),'UTF8')),'hex')=h.account_key
    LEFT JOIN public.employees e ON upper(trim(e.employee_id))=upper(trim(a.employee_id))
      AND lower(trim(a.role))='employee'
    CROSS JOIN sampled
    WHERE a.is_active=true AND h.last_seen>sampled.at-interval '90 seconds'
   ), counts AS (
    SELECT min(trim(b.name)) AS branch,count(distinct a.account_key)::int AS active_accounts
    FROM public.branches b LEFT JOIN assignments a ON lower(trim(b.id::text))=lower(trim(a.assigned_branch))
    WHERE b.is_active=true AND nullif(trim(b.name),'') IS NOT NULL GROUP BY lower(trim(b.name))
   )
   SELECT sampled.at AS sampled_at,COALESCE((SELECT jsonb_agg(jsonb_build_object('branch',branch,'active_accounts',active_accounts) ORDER BY branch) FROM counts),'[]'::jsonb) AS branches FROM sampled`);
   const snapshot=result.rows[0];if(!snapshot||!Array.isArray(snapshot.branches))return false;
   const response=await fetchImpl(ENDPOINT,{method:"POST",headers:{Authorization:"Bearer "+getKey(),"Content-Type":"application/json"},
    body:JSON.stringify({app_id:APP_ID,sampled_at:new Date(snapshot.sampled_at).toISOString(),branches:snapshot.branches}),redirect:"error",signal:AbortSignal.timeout(7000)});
   if(response.ok!==true){diagnostic("aggregate relay rejected (HTTP "+Number(response.status||0)+")");return false;}
   lastWarning=null;return true;
  }catch{diagnostic("aggregate query or relay failed");return false}
  finally{
   try{if(client){try{if(locked)await client.query("SELECT pg_advisory_unlock(827162)")}finally{client.release()}}}finally{busy=false;}
  }
 }
 return {init,record,publish,start(){
  const timer=setInterval(()=>{void publish().catch(()=>{});for(const [name,time] of lastLocalWrite)if(time<now()-90000)lastLocalWrite.delete(name)},30000);
  timer.unref?.();return ()=>clearInterval(timer);
 }};
}
