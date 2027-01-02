// Transport-independent lab dispatcher. Host must provide authenticated TLS.
// Registration and enrollment remain local administrator operations.
export function openSyntheticSync(control){
 return Object.freeze({
  dispatch(id,token,request){
   if(typeof id!=='string'||!/^LAB-(0[1-9]|1[0-2])$/.test(id)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!request||typeof request!=='object'||Array.isArray(request))throw Error('Invalid request');
   if(request.operation==='heartbeat')return control.heartbeat(id,token,request.scanner,request.pending,request.acknowledged,request.failed);
   if(request.operation==='resume'){
    if(typeof request.nextToken!=='string'||!/^[a-f0-9]{64}$/.test(request.nextToken)||typeof request.signature!=='string'||request.signature.length>512)throw Error('Invalid recovery');
    return control.resume(id,token,request.nextToken,request.signature);
   }
   if(request.operation==='renew'){
    if(typeof request.nextToken!=='string'||!/^[a-f0-9]{64}$/.test(request.nextToken))throw Error('Invalid renewal');
    return control.renew(id,token,request.nextToken);
   }
   if(request.operation!=='capture'||!Number.isInteger(request.slot)||request.slot<0||request.slot>1023||typeof request.signature!=='string'||request.signature.length>512)throw Error('Invalid capture');
   return control.accept(id,token,request.event,request.slot,request.signature);
  }
 });
}
