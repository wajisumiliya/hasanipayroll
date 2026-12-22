import test from 'node:test';
import assert from 'node:assert/strict';
import {createIamSso} from '../src/iam-sso.js';
const key='a'.repeat(64),code='b'.repeat(64),verifier='c'.repeat(64);
const env={IAM_SSO_ENABLED:'true',IAM_SSO_KEY:key,IAM_SSO_ADMIN_ID:'test-admin'};
const admin={username:'test-admin',role:'admin',isActive:true,is_active:true,is_super_admin:true,admin_scope:null,mustChangePassword:false,passwordHash:'$2b$12$'+'a'.repeat(53),admin_session_version:1};
function response(){return {statusCode:200,set(){},status(n){this.statusCode=n;return this},json(b){this.body=b;return this}}}
test('dedicated Payroll SSO only authenticates the explicitly mapped active native super admin',async()=>{
 let source={...admin},used=false,revoked=false,sessionHash,claim,relayCount=0;
 const api=createIamSso({env,findUser:async()=>source,publicUser:async u=>({username:u.username}),issueToken:(u,s)=>{claim={iamSso:s};return 'synthetic-token'},now:()=>1000,fetcher:async(url,options)=>{
  relayCount++;assert.equal(options.headers.Authorization,'Bearer '+key);
  const body=JSON.parse(options.body);
  if(url.endsWith('/exchange')){
   if(used||body.code!==code||body.verifier!==verifier)return new Response('',{status:403});
   used=true;sessionHash=body.sessionHash;return Response.json({accountId:admin.username,expiresAt:61000});
  }
  assert.equal(url,'https://hasani-workspace-api.onrender.com/iam/api/sso/payroll/check');
  return !revoked&&body.sessionHash===sessionHash?Response.json({accountId:admin.username}):new Response('',{status:403});
 }});
 const call=async(origin='https://hasanihub.onrender.com',body={code,verifier})=>{const r=response();await api.exchange({get:()=>origin,body},r);return r};
 assert.equal((await call('https://evil.test')).statusCode,403);
 assert.equal((await call(undefined,{code,verifier,username:'other'})).statusCode,403);
 for(const change of [{is_active:false},{is_super_admin:false},{admin_scope:'review'},{mustChangePassword:true},{username:'other'},{role:'branch'}]){
  source={...admin,...change};assert.equal((await call()).statusCode,403);
 }
 assert.equal(relayCount,0);
 source={...admin};const ok=await call();
 assert.equal(ok.statusCode,200);assert.equal(ok.body.accessToken,'synthetic-token');assert.equal(ok.body.dataAccessToken,undefined);
 assert.equal((await call()).statusCode,403);
 assert.equal(await api.check(claim,source),true);
 assert.equal(await api.check(claim,{...source,passwordHash:'$2b$12$'+'b'.repeat(53)}),false);
 assert.equal(await api.check(claim,{...source,is_active:false}),false);
 revoked=true;assert.equal(await api.check(claim,source),false);
});
test('disabled or reused connector key fails closed',async()=>{
 for(const settings of [{...env,IAM_SSO_ENABLED:'false'},{...env,WORKSPACE_PRESENCE_KEY:key}]){
  const api=createIamSso({env:settings,findUser:()=>assert.fail('no lookup'),issueToken:()=>assert.fail('no token')});
  const r=response();await api.exchange({get:()=> 'https://hasanihub.onrender.com',body:{code,verifier}},r);assert.equal(r.statusCode,403);
 }
});
