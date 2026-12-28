// Synthetic fleet operational view. Counts reported telemetry only; no claim
// of physical scanner acceptance, attendance authorization, or payroll writes.
const TERMINALS=12, QUEUE_LIMIT=128, COMMAND_LIMIT=4096, BYTE_LIMIT=4194304;
export function assessFleet(fleet,journal,report){
 if(!Array.isArray(fleet)||fleet.length!==TERMINALS||new Set(fleet.map(d=>d.terminal)).size!==TERMINALS)throw Error('Invalid fleet snapshot');
 const commands=journal.load(),usedBytes=Buffer.byteLength(JSON.stringify(commands),'utf8');
 const journalPercent=Math.min(100,Math.floor(100*Math.max(commands.length/COMMAND_LIMIT,usedBytes/BYTE_LIMIT)));
 const keys=new Map(),duplicateKeyIds=new Set();
 for(const r of commands)if(r.op==='register'&&typeof r.key==='string'){
  const prior=keys.get(r.key);if(prior){duplicateKeyIds.add(prior);duplicateKeyIds.add(r.id);}else keys.set(r.key,r.id);
 }
 const observations=fleet.map(d=>{
  const fresh=d.state==='REGISTERED'&&d.online===true&&d.health!=null;
  const used=fresh?d.health.pending+d.health.acknowledged:null;
  const alerts=[];
  if(d.state==='REGISTERED'&&duplicateKeyIds.has(d.id))alerts.push('DUPLICATE_SIGNING_KEY_REVIEW');
  if(d.state==='REGISTERED'&&d.bindings!==4)alerts.push('PAIR_MAPPING_INCOMPLETE');
  if(d.state==='REGISTERED'&&!fresh)alerts.push('TELEMETRY_UNKNOWN_OR_STALE');
  if(fresh&&d.health.scanner!=='VERIFIED')alerts.push('SCANNER_NOT_REPORTED_VERIFIED');
  if(fresh&&d.health.pending>0)alerts.push('PENDING_UPLOADS');
  if(fresh&&d.health.failed>0)alerts.push('FAILED_UPLOADS');
  if(used!==null&&used>=QUEUE_LIMIT)alerts.push('MOBILE_JOURNAL_FULL');
  else if(used!==null&&used>=Math.ceil(QUEUE_LIMIT*.8))alerts.push('MOBILE_JOURNAL_NEAR_LIMIT');
  const reportedReady=fresh&&!duplicateKeyIds.has(d.id)&&d.bindings===4&&d.health.scanner==='VERIFIED'&&d.health.pending===0&&d.health.failed===0&&used<Math.ceil(QUEUE_LIMIT*.8)&&journalPercent<80;
  return {terminal:d.terminal,reportedReady,telemetryFresh:fresh,retainedRows:used,remainingSlots:used===null?null:QUEUE_LIMIT-used,alerts};
 });
 const current=fleet.filter(d=>d.state==='REGISTERED'&&d.online===true&&d.health!=null);
 const active=fleet.filter(d=>d.state==='REGISTERED');
 return {
  plannedTerminals:TERMINALS,registered:active.length,revoked:fleet.filter(d=>d.state==='REVOKED').length,unassigned:fleet.filter(d=>d.state==='UNASSIGNED').length,
  online:current.length,unknownOrOffline:active.length-current.length,fullyMapped:active.filter(d=>d.bindings===4).length,
  reportedReady:observations.filter(d=>d.reportedReady).length,telemetryCoverage:current.length,
  pendingReported:current.reduce((n,d)=>n+d.health.pending,0),failedReported:current.reduce((n,d)=>n+d.health.failed,0),
  acknowledgedReported:current.reduce((n,d)=>n+d.health.acknowledged,0),
  acceptedEvents:report.rows.reduce((n,d)=>n+d.eventCount,0),completeDays:report.rows.filter(d=>d.netMinutes!==null).length,reviewDays:report.rows.filter(d=>d.netMinutes===null).length,
  journal:{usedCommands:commands.length,commandLimit:COMMAND_LIMIT,usedBytes,byteLimit:BYTE_LIMIT,percent:journalPercent,status:journalPercent>=100?'FULL':journalPercent>=80?'NEAR_LIMIT':'NORMAL'},
  observations,syntheticOnly:true,physicalAcceptanceVerified:false,payrollCommitted:false
 };
}
