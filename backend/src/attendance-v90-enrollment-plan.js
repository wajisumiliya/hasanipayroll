import {buildReaderRegistry} from './attendance-v90-reader-binding.js';
// Rehearsal only: no sensor commands, writes, or authorization.
// occupiedSlots must come from a fresh verified inventory of the physical reader.
export function planDualThumbEnrollment(records,scope,employeeId,occupiedSlots){
 buildReaderRegistry(records,scope);
 if(typeof employeeId!=='string'||!employeeId.trim()||!Array.isArray(occupiedSlots))throw new Error('Invalid enrollment request');
 if(records.some(r=>r.employeeId===employeeId))throw new Error('Existing enrollment requires explicit review');
 const used=new Set(records.map(r=>r.slot));
 for(const slot of occupiedSlots){
  if(!Number.isSafeInteger(slot)||slot<0||slot>=scope.capacity)throw new Error('Invalid reader inventory');
  used.add(slot);
 }
 const free=[];
 for(let i=0;i<scope.capacity&&free.length<2;i++)if(!used.has(i))free.push(i);
 if(free.length!==2)throw new Error('Insufficient free fingerprint slots');
 return ['RIGHT_THUMB','LEFT_THUMB'].map((thumb,i)=>Object.freeze({readerId:scope.readerId,branchId:scope.branchId,employeeId,thumb,slot:free[i],active:false}));
}
