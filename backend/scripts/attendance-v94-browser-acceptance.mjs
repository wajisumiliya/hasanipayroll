import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const child=spawn(process.execPath,[fileURLToPath(new URL('./attendance-v94-control-lab.mjs',import.meta.url))],{stdio:['ignore','pipe','pipe']});
let browser;
try{
 await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Lab exited');}),delay(10000,undefined,{ref:false}).then(()=>{throw Error('Startup timeout');})]);
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto('http://127.0.0.1:19494');
 await page.locator('#fleet article').nth(11).waitFor();
 assert.equal(await page.locator('#fleet article').count(),12);
 const act=async(id)=>{const response=page.waitForResponse(r=>r.url().endsWith('/command')&&r.request().method()==='POST');await page.locator('#'+id).click();assert.equal((await response).status(),200);};
 await act('register');await page.getByRole('button',{name:'Terminal 1 · REGISTERED',exact:true}).waitFor();
 await act('enroll');await act('capture');await act('sync');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#detail').textContent).health?.acknowledged===1);
 await page.locator('#search').fill('receipt');
 await page.waitForFunction(()=>document.querySelector('#audit').textContent.includes('receipt')&&!document.querySelector('#audit').textContent.includes('register'));
 page.once('dialog',d=>d.accept());await act('revoke');
 await page.getByRole('button',{name:'Terminal 1 · REVOKED',exact:true}).waitFor();
 console.log('V9.4 browser acceptance passed');
}finally{await browser?.close();child.kill();if(child.exitCode===null&&child.signalCode===null)await once(child,'exit');}
