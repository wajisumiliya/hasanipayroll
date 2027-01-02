import {createCipheriv,createDecipheriv,randomBytes,scryptSync,randomUUID} from 'node:crypto';
import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
// Trusted private single-writer lab directory. Passphrase must be supplied externally.
export function openVault(directory,id,passphrase){
 if(!/^LAB-(0[1-9]|1[0-2])$/.test(id)||typeof passphrase!=='string'||passphrase.length<20)throw Error('Invalid vault configuration');
 const path=join(directory,id+'.vault'),aad=Buffer.from('HASANI-V94-SYNTHETIC:'+id);
 return Object.freeze({
 save(state){
 const plain=Buffer.from(JSON.stringify(state));if(plain.length>262144)throw Error('Checkpoint too large');
 const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(passphrase,salt,32);
 const temp=path+'.'+randomUUID();let fd;
 try{
 const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad);
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);
 fd=openSync(temp,'wx',0o600);writeFileSync(fd,Buffer.concat([salt,iv,cipher.getAuthTag(),encrypted]));fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,path);
 }finally{key.fill(0);plain.fill(0);if(fd!==undefined)closeSync(fd);try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}
 },
 load(){
 const data=readFileSync(path);if(data.length<45||data.length>262188)throw Error('Invalid checkpoint');
 const key=scryptSync(passphrase,data.subarray(0,16),32);let plain;
 try{const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(16,28));decipher.setAAD(aad);decipher.setAuthTag(data.subarray(28,44));plain=Buffer.concat([decipher.update(data.subarray(44)),decipher.final()]);return JSON.parse(plain.toString('utf8'));}
 finally{key.fill(0);plain?.fill(0);}
 }
 });
}
