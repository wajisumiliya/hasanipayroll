import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
test('local HQ registration, enrollment, capture, sync and revocation', {timeout:30000},async()=>{
 const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/attendance-v94-control-lab.mjs',import.meta.url))],{stdio:['ignore','pipe','pipe']});
 const base='http://127.0.0.1:19494';
 try{
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Lab exited');}),delay(10000,undefined,{ref:false}).then(()=>{throw Error('Startup timeout');})]);
 const page=await fetch(base);assert.equal(page.status,200);
 const html=await page.text(),token=html.match(/<script nonce="([a-f0-9]{64})">/)?.[1];assert.ok(token);
 assert.match(html,/Capture synthetic event/);
 const command=(op,extra={})=>fetch(base+'/command',{method:'POST',headers:{origin:base,'X-Lab-Token':token,'Content-Type':'application/json'},body:JSON.stringify({op,terminal:1,employee:'TEST-001',thumb:'RIGHT_THUMB',slot:0,action:'MAIN IN',...extra})});
 assert.equal((await fetch(base+'/command',{method:'POST',body:'{}'})).status,403);
 for(const op of ['register','enroll','capture','sync'])assert.equal((await command(op)).status,200,op);
 const snapshot=await (await fetch(base+'/snapshot')).json();
 assert.equal(snapshot.fleet.length,12);assert.equal(snapshot.fleet[0].health.acknowledged,1);
 assert.ok(snapshot.audit.some(r=>r.operation==='receipt'));
 assert.equal((await command('revoke')).status,200);
 assert.equal((await command('capture')).status,400);
 }finally{child.kill();if(child.exitCode===null&&child.signalCode===null)await once(child,'exit');}
});
