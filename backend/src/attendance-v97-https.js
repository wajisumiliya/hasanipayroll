import {createServer} from 'node:https';
import {openSyntheticSync} from './attendance-v97-sync.js';
// Standalone synthetic lab only. Never mount on production payroll.
export function createSyntheticHttps(control,tls){
 if(!tls?.key||!tls?.cert)throw Error('TLS credentials required');
 const sync=openSyntheticSync(control);
 return createServer({key:tls.key,cert:tls.cert,minVersion:'TLSv1.2',maxHeaderSize:8192,requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  if(req.method!=='POST'||req.url!=='/lab/v97/sync')return reply(404,{error:'Not found'});
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization??'')?.[1],id=req.headers['x-lab-terminal'];
  if(!token||typeof id!=='string'||!/^LAB-(0[1-9]|1[0-2])$/.test(id))return reply(401,{error:'Unauthorized'});
  if(req.headers['content-type']!=='application/json')return reply(415,{error:'JSON required'});
  try{
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;if(size>8192){req.destroy();return;}chunks.push(chunk);}
   const request=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(request?.operation==='renew')return reply(400,{error:'Key-bound recovery required'});
   return reply(200,sync.dispatch(id,token,request));
  }catch{if(!res.destroyed&&!res.headersSent)reply(400,{error:'Request rejected'});}
 });
}
