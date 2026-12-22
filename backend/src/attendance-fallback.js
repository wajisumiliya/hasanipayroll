// Branch defaults are only used to classify raw punches when no shift is assigned.
// They are not rosters, payroll inputs, or permission to overwrite attendance.
const periods=['MORNING','AFTERNOON','EVENING'];
const normalize=x=>String(x??'').trim().toUpperCase();
const minute=x=>{
 const m=/^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(typeof x==='string'?x:'');
 return m?Number(m[1])*60+Number(m[2]):null;
};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const invalid=()=>Object.assign(new Error('Branch fallback configuration invalid. Contact payroll administrator.'),{status:503});
export function branchFallbacks(raw){
 const result=new Map();
 if(raw===undefined||raw===null||raw==='')return result;
 if(typeof raw!=='string'||raw.length>32768)throw invalid();
 let data;try{data=JSON.parse(raw);}catch{throw invalid();}
 if(!object(data)||Object.keys(data).length>100)throw invalid();
 for(const [id,rule] of Object.entries(data)){
  const key=normalize(id);
  if(!key||key.length>128||result.has(key)||!object(rule))throw invalid();
  if(Object.hasOwn(rule,'durationMinutes')){
   if(Object.keys(rule).some(k=>!['durationMinutes','breakAllowanceMinutes'].includes(k))||!Number.isInteger(rule.durationMinutes)||rule.durationMinutes<60||rule.durationMinutes>1440||!Number.isInteger(rule.breakAllowanceMinutes)||rule.breakAllowanceMinutes<0||rule.breakAllowanceMinutes>=rule.durationMinutes)throw invalid();
   result.set(key,Object.freeze({durationMinutes:rule.durationMinutes,breakAllowanceMinutes:rule.breakAllowanceMinutes}));
   continue;
  }
  if(Object.keys(rule).some(k=>!['start','end','breaks'].includes(k)))throw invalid();
  const start=minute(rule.start),end=minute(rule.end);
  if(start===null||end===null||start<300||start>=780||end<840||end<=start||!object(rule.breaks)||Object.keys(rule.breaks).some(k=>!periods.includes(k)))throw invalid();
  let previous=start;
  const windows=[];
  for(const period of periods){
   if(!Object.hasOwn(rule.breaks,period)||rule.breaks[period]===null)continue;
   const pair=rule.breaks[period];
   if(!Array.isArray(pair)||pair.length!==2)throw invalid();
   const from=minute(pair[0]),to=minute(pair[1]);
   if(from===null||to===null||from<previous||to<=from||to>end)throw invalid();
   windows.push({action:period+' IN',from,to});previous=to;
  }
  result.set(key,Object.freeze({start,end,windows:Object.freeze(windows.map(Object.freeze)),startLabel:rule.start,endLabel:rule.end}));
 }
 return result;
}
export function branchFallback(raw,branch){
 const policies=branchFallbacks(raw),key=normalize(branch);
 return key&&key!=='*'?(policies.get(key)??policies.get('*')??null):null;
}
// Called only by the existing server-verified, HED2073-only device routes.
export function pilotBranchFallback(raw,registeredBranch){
 const key=normalize(registeredBranch);
 if(!key||key==='*')return null;
 // With no explicit configuration, the approved pilot default follows the
 // current authenticated and canonical HED2073 branch. No other employees.
 if(raw===undefined||raw===null||raw==='')return Object.freeze({durationMinutes:720,breakAllowanceMinutes:90,pilotOnly:true});
 return branchFallback(raw,key);
}
// Null means a positively confirmed absence. Failed/duplicate/partial or
// non-working rosters must never be treated as an absent assignment.
export function absentRoster(roster){
 if(roster===null)return true;
 if(!roster||!['DAILY','WEEKLY'].includes(roster.source))return false;
 const type=normalize(roster.assignment_type);
 return (!type||type==='SHIFT')&&[roster.shift_start,roster.shift_end].every(v=>v===null||v===undefined||String(v).trim()==='');
}
export function classifyFallback(rule,stamp,row){
 if(!rule)return null;
 const time=stamp.minute;
 if(!Number.isInteger(time)||time<0||time>=1440)return null;
 if(rule.durationMinutes!==undefined){
  const checkIn=typeof row?.check_in==='string'?row.check_in.trim():'';
  const m=/^([01][0-9]|2[0-3]):([0-5][0-9])(?::([0-5][0-9])(?:[.][0-9]+)?)?$/.exec(checkIn);
  if(!m)return null;
  const start=Number(m[1])*3600+Number(m[2])*60+Number(m[3]??0),end=start+rule.durationMinutes*60;
  const now=minute(stamp.time?.slice(0,5));
  // Use actual seconds, not a rounded minute, and reject overnight inference.
  const seconds=/^[0-9]{2}:[0-9]{2}:([0-5][0-9])$/.exec(stamp.time??'');
  if(now===null||!seconds||end>=86400||now*60+Number(seconds[1])<start)return null;
  if(now*60+Number(seconds[1])>=end)return 'MAIN OUT';
  // Existing payroll stores one start/return per named period. No fabricated
  // additional break or moving a punch into the wrong period.
  return time<720?'MORNING IN':time<960?'AFTERNOON IN':'EVENING IN';
 }
 if(time>=rule.end)return 'MAIN OUT';
 const window=rule.windows.find(w=>time>=w.from&&time<w.to);
 return window?.action??null;
}
