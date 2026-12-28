import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
import {createSecurityLab} from '../src/attendance-v92-security.js';
import {createAuditFile} from '../src/attendance-v92-audit-file.js';
test('registry persists audit and refuses mutation on failed save',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v92-audit-'));
 try{
 const store=createAuditFile(dir);store.initialize();
 const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const lab=createSecurityLab(()=>1000,store);lab.register('LAB-01',1,publicKey);
 lab.bind('LAB-01','TEST-001','RIGHT_THUMB',0);
 assert.equal(store.load().length,2);
 assert.equal(createSecurityLab(()=>2000,store).audit().length,2);
 const broken=createSecurityLab(()=>1000,{load:()=>[],save:()=>{throw Error('disk failure');}});
 assert.throws(()=>broken.register('LAB-01',1,publicKey));assert.equal(broken.dashboard()[0].state,'UNASSIGNED');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('offline HQ export contains twelve synthetic slots',()=>{
 const dir=mkdtempSync(join(tmpdir(),'v92-hq-'));
 try{
 execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/attendance-v92-hq-lab.mjs',import.meta.url))],{cwd:dir});
 const html=readFileSync(join(dir,'hasani-v92-hq-lab.html'),'utf8');
 assert.equal((html.match(/<article>/g)||[]).length,12);
 assert.match(html,/NO PRODUCTION ACCESS/);assert.match(html,/RECENT_REPORT/);assert.match(html,/REVOKED/);
 assert.doesNotMatch(html,/<script|https?:\/\//i);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
