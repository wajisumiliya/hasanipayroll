// Insert an independent pane without rewriting existing HQ navigation or report code.
export const V7_PANE='<section class="card pane" id="enterpriseV7" hidden aria-labelledby="v7Title"><div class="section-head"><div><h2 id="v7Title">Enterprise fleet &amp; synchronization · V8.3</h2><p id="v7Stamp" role="status">Load verified operational telemetry.</p></div><button id="v7Reload">Refresh status</button></div><div class="v7-metrics" id="v7Metrics"></div><h3>Branch rollout readiness</h3><div class="scroll"><table><thead><tr><th>Branch</th><th>HED2073 heartbeat</th><th>Last verified heartbeat (MYT)</th><th>Valid registrations</th><th>Expired / revoked</th><th>Committed today</th><th>Pending review</th><th>Reported pilot queue</th><th>Last device report (MYT)</th><th>APK version</th><th>Last sync</th><th>Scanner</th></tr></thead><tbody id="v7Rows"></tbody></table></div><p class="note">A valid registration is not evidence a terminal is online. Only the HED2073 status heartbeat is monitored. Pilot queue counts are device-reported snapshots, not proof of payroll posting. Stale or missing reports show unknown values. Pending review receipts are not payroll posts.</p><h3>Operational alerts</h3><p class="note" id="v83Alerts" role="status"></p><p class="note" id="v7Gates"></p></section>';
export function enterpriseHtml(html){
 return html.replace('</nav>','<button type="button" data-tab="enterpriseV7" id="v7Nav">Enterprise fleet</button></nav>')
  .replace('</section></section></main>','</section>'+V7_PANE+'</section></main>');
}
export const V7_CSS='.v7-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin:14px 0}.v7-metric{border:1px solid #dce5ef;border-radius:12px;background:#f1f7fd;padding:14px;color:#10223e}.v7-metric strong{display:block;font-size:24px;line-height:1.5}.v7-metric span{font-size:12px;color:#526981}#v7Gates{font-weight:600}#v83Alerts{padding:12px;border:1px solid #dce5ef;border-radius:12px;line-height:1.7}.v7-metric{background:linear-gradient(145deg,#fff,#e9f1fa);box-shadow:0 4px 12px #10223e12}';
export const V7_JS=`
let v7Seq=0;
function clearV7(){v7Seq++;$('v7Reload').disabled=false;$('v7Metrics').replaceChildren();$('v7Rows').replaceChildren();$('v7Stamp').textContent='Load verified operational telemetry.';$('v7Gates').textContent='';$('v83Alerts').textContent='';}
const v7OriginalSignOut=signOut;
signOut=function(message=''){clearV7();return v7OriginalSignOut(message);};
function v7Metric(label,value){const box=document.createElement('div');box.className='v7-metric';const strong=document.createElement('strong');strong.textContent=value??'Not observed';const caption=document.createElement('span');caption.textContent=label;box.append(strong,caption);$('v7Metrics').append(box);}
const v7Health={RECENT_HEARTBEAT:'Recent heartbeat',STALE_HEARTBEAT:'Stale heartbeat',NOT_CONFIGURED:'Not configured',NOT_MONITORED:'Not monitored',PAUSED:'Paused',NO_VERIFIED_HEARTBEAT:'No verified heartbeat',NO_PILOT_TELEMETRY:'No pilot telemetry'};
async function refreshV7(){
 if(!token||document.hidden||$('enterpriseV7').hidden)return;
 const seq=++v7Seq, session=epoch;$('v7Reload').disabled=true;$('v7Stamp').textContent='Verifying operational telemetry…';
 try{
  const result=await api('/api/attendance-hq/enterprise');
  if(seq!==v7Seq||session!==epoch)return;
  $('v7Metrics').replaceChildren();$('v7Rows').replaceChildren();
  v7Metric('Planned rollout terminals',result.plannedTerminals);
  v7Metric('Recent monitored pilot heartbeats',result.recentPilotHeartbeats+' / '+result.monitoredPilotCount);
  v7Metric('Committed queued punches today',result.committedToday);
  v7Metric('Server pending review',result.pendingReview);
  v7Metric('Reported pilot queue',result.localUnuploaded);
  for(const b of result.branches)tr($('v7Rows'),[b.branchName,v7Health[b.pilotHealth]||'Unknown',b.deviceMonitoring?.lastHeartbeat?new Date(b.deviceMonitoring.lastHeartbeat).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',hour12:false}):'Not observed',b.validRegistrations,b.expiredRegistrations===null?'—':b.expiredRegistrations+' / '+b.revokedRegistrations,b.committedToday,b.pendingReview,b.deviceMonitoring?.localPending??'Not observed',b.deviceMonitoring?.lastReport?new Date(b.deviceMonitoring.lastReport).toLocaleString('en-GB',{timeZone:'Asia/Kuala_Lumpur',hour12:false})+' · '+b.deviceMonitoring.reportState:'Not observed',b.deviceMonitoring?.apkVersion??'Not observed',b.deviceMonitoring?.lastSuccessfulSync??'Not observed',b.deviceMonitoring?.scannerHealth??'Unknown']);
  const names=new Map(result.branches.map(b=>[b.branchId,b.branchName]));
  const alerts=result.alerts;
  $('v83Alerts').textContent=Array.isArray(alerts)?(alerts.length?alerts.map(a=>(names.get(a.branchId)||'Pilot')+': '+String(a.code).replace(/_/g,' ')+(a.count==null?'':' ('+a.count+')')).join(' · '):'No alerts in verified snapshot'):'Alert telemetry unavailable';
  $('v7Stamp').textContent='Verified snapshot · '+result.date+' '+result.time+' MYT';
  $('v7Gates').textContent='AS608 production: disabled · Enterprise queue production: disabled · Pilot explicit intent: '+(result.explicitIntentEnabled?'enabled':'disabled')+' · Pilot queue: '+(result.queueEnabled?'enabled':'disabled');
 }catch(e){if(seq===v7Seq&&session===epoch){$('v7Metrics').replaceChildren();$('v7Rows').replaceChildren();$('v7Stamp').textContent='Telemetry unavailable · '+e.message;$('v7Gates').textContent='';$('v83Alerts').textContent='';}}
 finally{if(seq===v7Seq)$('v7Reload').disabled=false;}
}
$('v7Nav').addEventListener('click',refreshV7);$('v7Reload').onclick=refreshV7;
setInterval(()=>{if(!$('v7Reload').disabled)refreshV7();},60000);
`;
