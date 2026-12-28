import {openSync,writeFileSync,fsyncSync,closeSync,renameSync,readFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
// Caller supplies a dedicated private rehearsal directory. No production database.
export function createAuditFile(directory){
 const target=join(directory,'v92-synthetic-audit.json');
 function validate(rows){
  if(!Array.isArray(rows)||rows.length>4096||rows.some(r=>!r||!['REGISTER','BIND','RENEW','REVOKE','ACCEPT'].includes(r.type)||!/^LAB-[0-9]{2}$/.test(r.id)||!Number.isSafeInteger(r.at)||r.at<0))throw Error('Invalid synthetic audit');
  return rows;
 }
 return Object.freeze({
  initialize(){const fd=openSync(target,'wx',0o600);try{writeFileSync(fd,'[]');fsyncSync(fd);}finally{closeSync(fd);}},
  save(rows){
   const data=JSON.stringify(validate(rows));if(Buffer.byteLength(data)>1048576)throw Error('Audit too large');
   const temp=join(directory,'.v92-'+randomUUID());let fd;
   try{fd=openSync(temp,'wx',0o600);writeFileSync(fd,data);fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,target);}
   finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
  },
  load(){const data=readFileSync(target);if(data.length>1048576)throw Error('Audit too large');return validate(JSON.parse(data.toString('utf8')));}
 });
}
