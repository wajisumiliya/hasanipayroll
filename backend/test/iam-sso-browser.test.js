import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';
const script=readFileSync(new URL('../../web/iam-sso.js',import.meta.url),'utf8');
function browser(search,hash='',storage=new Map(),origin='https://hasanihub.onrender.com'){
 let navigated,cleared=0;
 const ctx={window:{},location:{origin,pathname:'/',search,hash,replace(url){navigated=url}},history:{replaceState(){cleared++}},sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k)},URLSearchParams,TextEncoder,crypto:webcrypto,Uint8Array,Date,JSON};
 runInNewContext(script,ctx);
 return {take:ctx.window.takePayrollSsoGrant,url:()=>navigated,cleared:()=>cleared,storage};
}
test('browser state/verifier is per tab and consumed once before the grant leaves the browser',async()=>{
 const start=browser('?iam_sso=start');
 assert.equal(await start.take(),null);
 const url=new URL(start.url());assert.equal(url.origin,'https://hasani-workspace-api.onrender.com');
 const pending=JSON.parse([...start.storage.values()][0]),state=url.searchParams.get('state');
 assert.equal(pending.state,state);
 assert.equal(url.searchParams.get('challenge'),createHash('sha256').update(pending.verifier).digest('hex'));
 assert.ok(!url.href.includes(pending.verifier));
 const code='a'.repeat(64);
 const callback=browser('?iam_sso=callback','#'+new URLSearchParams({code,state}),start.storage);
 assert.deepEqual(JSON.parse(await callback.take()),{code,verifier:pending.verifier});
 assert.equal(callback.cleared(),1);assert.equal(start.storage.size,0);
 assert.equal(await callback.take(),null);
 const other=browser('?iam_sso=callback','#'+new URLSearchParams({code,state}));
 assert.equal(await other.take(),null);
 const invalidOrigin=browser('?iam_sso=start','',new Map(),'https://evil.test');
 assert.equal(await invalidOrigin.take(),null);assert.equal(invalidOrigin.url(),undefined);
});
