import {openSync,closeSync,writeFileSync,fsyncSync,renameSync,readFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
// Private lab directory, single writer only. No production routes.
export function openLabJournal(directory){
 const path=join(directory,'v93-commands.json');
 const load=()=>{const bytes=readFileSync(path);if(bytes.length>4194304)throw Error('Journal too large');const rows=JSON.parse(bytes);if(!Array.isArray(rows)||rows.length>4096)throw Error('Invalid journal');return rows;};
 return Object.freeze({
 initialize(){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,'[]');fsyncSync(fd);}finally{closeSync(fd);}},
 load,
 append(row){const rows=load();if(rows.length>=4096)throw Error('Journal full');const data=JSON.stringify([...rows,row]);if(Buffer.byteLength(data)>4194304)throw Error('Journal too large');const temp=join(directory,'.v93-'+randomUUID());let fd;try{fd=openSync(temp,'wx',0o600);writeFileSync(fd,data);fsyncSync(fd);closeSync(fd);fd=undefined;renameSync(temp,path);}finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(temp);}catch(e){if(e.code!=='ENOENT')throw e;}}}
 });
}
