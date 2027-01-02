// V9 rehearsal only. No route, persistence, authentication or production activation.
// Inputs must originate from a server-authorized enrollment registry, never a request body.
export function buildReaderRegistry(records, {readerId, branchId, capacity}) {
 if(typeof readerId!=='string'||!readerId.trim()||typeof branchId!=='string'||!branchId.trim()||!Number.isSafeInteger(capacity)||capacity<2||!Array.isArray(records))throw new Error('Invalid reader scope');
 const slots=new Map(), thumbs=new Set();
 for(const r of records){
  if(!r||r.readerId!==readerId||r.branchId!==branchId||r.active!==true)throw new Error('Enrollment outside active reader scope');
  if(!Number.isSafeInteger(r.slot)||r.slot<0||r.slot>=capacity||typeof r.employeeId!=='string'||!r.employeeId.trim()||!['RIGHT_THUMB','LEFT_THUMB'].includes(r.thumb))throw new Error('Invalid enrollment');
  const key=JSON.stringify([r.employeeId,r.thumb]);
  if(slots.has(r.slot)||thumbs.has(key))throw new Error('Duplicate enrollment');
  thumbs.add(key);slots.set(r.slot,Object.freeze({employeeId:r.employeeId,thumb:r.thumb}));
 }
 return Object.freeze({lookup(slot){return slots.get(slot)??null;}});
}
