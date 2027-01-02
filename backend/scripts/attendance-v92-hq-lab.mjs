import {createSecurityLab} from '../src/attendance-v92-security.js';
import {generateKeyPairSync} from 'node:crypto';
import {writeFileSync} from 'node:fs';
// Offline fixture export, no server or production data.
const lab=createSecurityLab();
const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const {token}=lab.register('LAB-01',1,publicKey);
lab.health('LAB-01',token,'UNVERIFIED',3);
lab.register('LAB-02',2,publicKey);lab.revoke('LAB-02');
const rows=lab.dashboard();
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Hasani V9.2 HQ Lab</title><style>body{background:#09182a;color:#ebf5ff;font:16px system-ui;margin:32px}h1,h2{color:#edcb87}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px}article{background:#13293f;border:1px solid #52647a;border-radius:14px;padding:20px}small{color:#a5bcd2}</style><h1>HASANI SECURITY COMMAND CENTER</h1><p>V9.2 • OFFLINE SYNTHETIC FIXTURE • NO PRODUCTION ACCESS</p><h2>12 terminal slots</h2><div class="grid">'+rows.map(r=>'<article><h2>Terminal '+String(r.slot).padStart(2,'0')+'</h2><p>'+r.state+'</p><small>Scanner: '+(r.health?.scanner??'Unknown')+'<br>Queue: '+(r.health?.queued??'Unknown')+'</small></article>').join('')+'</div><h2>Audit history</h2><p>'+lab.audit().length+' synthetic entries</p></html>';
writeFileSync('hasani-v92-hq-lab.html',html,{flag:'wx'});
