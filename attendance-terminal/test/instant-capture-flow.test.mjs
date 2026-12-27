import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const source=readFileSync(new URL('../src/com/hasani/attendance/test/MainActivity.java',import.meta.url),'utf8');
const between=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
test('primary scanner enters only a pre-authorized ready path',()=>{
 const primary=between('private void startSmartScan(String ignored)','private void startOnlineScan()');
 assert.match(primary,/if\(!instantReady\(at\)\)\{showTab\(\);return;\}/);
 assert.match(primary,/showLiveBiometric\(token,session,null,at,true,warmed\)/);
 assert.doesNotMatch(primary,/challengeWorker|\.https\(|\.get\(|requestAutomaticChallenge\(/);
 assert.match(source,/enable\(scanButton,eligible&&queueGrantReady\)/);
});
test('verified fingerprint branches to the local-only worker before the online worker',()=>{
 const callback=between('private void showLiveBiometric(long token,PayrollApi.Session session,Future','private void loadMatchPhoto(');
 assert.match(callback,/if\(instant!=null\)\{\s*captureWorker\.execute\(\(\)->persistInstant\(token,session,instant,sig,verifiedAt\)\);\s*return;/);
 assert.ok(callback.indexOf('captureWorker.execute')<callback.indexOf('payrollWorker.execute'));
 const local=between('private void persistInstant(','private void requestLivePunch(String action)');
 assert.match(local,/prepared\.queueUsable\(verifiedAt\)/);
 assert.doesNotMatch(local,/\.https\(|future\.get|payrollWorker|loadPayroll\(/);
 assert.ok(local.indexOf('queueStore.save(entry)')<local.indexOf('verified_to_durable_queue_ms='));
 assert.ok(local.indexOf('queueStore.save(entry)')<local.indexOf('displayPending(entry,session)'));
});
test('V6.6 explicit intent cannot fall back to guessed online capture',()=>{
 assert.match(source,/setPositiveButton\("Use online save",\(d,w\)->startOnlineScan\(\)\)/);
 const fallback=between('private void startOnlineScan()','private void persistInstant(');
 assert.match(fallback,/if\(onlineFallback.getVisibility\(\)!=View.VISIBLE\|\|busy\|\|queuePending\|\|/);
 assert.match(source,/onlineFallback.setVisibility\(View.GONE\);enable\(onlineFallback,false\)/);
 assert.match(fallback,/capture_path=EXPLICIT_ONLINE/);
 assert.match(fallback,/showLiveBiometric\(token,session,challenge,at,true,null\)/);
});
test('stale grants and failed prefetch do not silently activate online capture',()=>{
 const warm=between('private void warmChallenge()','private void startSmartScan()');
 assert.match(warm,/QueuedPunchProtocol\.readyForPrompt/);
 assert.match(warm,/PREFETCH_REFRESH_MS:QueuedPunchProtocol\.PREFETCH_RETRY_MS/);
 assert.match(warm,/queue_grant_state=/);
 assert.doesNotMatch(warm,/showLiveBiometric\(/);
});

test('V6.5 profile preloads independently, never authorizes a punch or a payroll save',()=>{
 const warming=between('private void warmProfile()','private void loadMatchPhoto(');
 const pending=between('private void displayPending(','private void syncPendingPunch()');
 assert.match(warming,/profileWorker.execute/);assert.match(warming,/device\/profile-preload/);
 assert.match(warming,/!instantReady\(at\)/);assert.match(warming,/epoch!=profileEpoch/);
 assert.doesNotMatch(warming,/queueStore.save|displayMatch\(|matchSaveStatus|payrollWorker.execute/);
 assert.match(pending,/profileFresh\(session\)/);assert.match(pending,/Saved on device • Payroll sync pending/);
 assert.match(source,/foreground=false;clearProfileCache\(\);invalidatePreparedChallenge/);
 assert.match(source,/cachedProfileDay.equals\(now\(\).toLocalDate\(\).toString\(\)\)/);
});


test('V6.5.2 countdown does not replace server readiness',()=>{
 const ui=between('private void updateCapturePanel()','public void onBackPressed()');
 assert.match(ui,/cooldownSeconds\(cooldownUntil,at\)/);
 assert.match(ui,/queueGrantReady=instantReady\(at\)/);
 assert.match(ui,/enable\(scanButton,eligible&&queueGrantReady\)/);
 assert.match(source,/nextWarmAt=Math.max\(at,cooldownUntil\)/);
 assert.match(source,/seconds==0/);
});


test('explicit intent invalidates prior grant, is sent and echoed, and must be chosen anew after capture',()=>{
 assert.match(source,/selectedIntent=intent;invalidatePreparedChallenge\(\)/);
 assert.match(source,/body.put\("intent",intent\)/);
 assert.match(source,/!intent.equals\(result.optString\("intent",""\)\)/);
 assert.match(source,/!selectedIntent.isEmpty\(\)&&QueuedPunchProtocol.cooldownSeconds/);
 assert.match(source,/cooldownUntil=at\+QueuedPunchProtocol.POST_PUNCH_PREFETCH_MS;selectedIntent=""/);
});

test('Sapphire Executive preserves functional controls and verified status',()=>{
 assert.match(source,/scroll.setBackground\(new SapphireTerminalArt\(\)\)/);
 assert.match(source,/gap\(clock,intentRow/);
 assert.match(source,/styleIntent\(intentMain,"MAIN","Arrival \/ Departure","MAIN".equals\(selectedIntent\)\)/);
 assert.match(source,/styleIntent\(intentBreak,"BREAK","Start \/ Return","BREAK".equals\(selectedIntent\)\)/);
 assert.match(source,/fresh\?"● Payroll verified":"Payroll status unverified · retrying"/);
 assert.match(source,/enable\(scanButton,eligible&&queueGrantReady\)/);
 assert.match(source,/getIdentifier\("hasani_books_logo","drawable",getPackageName\(\)\)/);
});

test('Sapphire Executive separates pending and confirmed visual states',()=>{
 const pending=between('private void displayPending(','private void syncPendingPunch()');
 const confirmed=between('private void displayMatch(','private void animateReceiptConfirmation()');
 assert.match(pending,/renderMatchIdentity\(/);
 assert.doesNotMatch(pending,/displayMatch\(|animateReceiptConfirmation\(|Saved to payroll/);
 assert.match(confirmed,/Saved to payroll/);
 const sync=between('private void finishQueueSync(','private boolean active(');
 assert.match(sync,/"COMMITTED".equals\(receipt.optString\("outcome"\)\)/);
 assert.ok(sync.indexOf('"COMMITTED".equals(receipt.optString("outcome"))')<sync.indexOf('animateReceiptConfirmation()'));
 assert.match(sync,/Not posted to payroll/);
 assert.match(source,/royalClock.setVisibility\(home\?View.VISIBLE:View.GONE\)/);
 assert.match(source,/kioskFooter.setVisibility\(home\?View.VISIBLE:View.GONE\)/);
});

test('V6.6.3 status refresh works on kiosk without selection or admin access, is bounded and does not authorize attendance',()=>{
 const poll=between('private void maybeRefreshPayrollStatus()','private void loadPayroll()');
 assert.match(source,/warmChallenge\(\);warmProfile\(\);maybeRefreshPayrollStatus\(\);updateCapturePanel\(\)/);
 assert.match(poll,/payrollBusy\|\|busy\|\|queuePending\|\|queueSyncBusy\|\|warmingChallenge\|\|matchVisible/);
 assert.match(poll,/if\(at<nextStatusAttemptAt\)return/);
 assert.match(poll,/freshStatus\(\)&&at-statusReceived<STATUS_REFRESH_MS/);
 assert.match(poll,/loadPayroll\(\)/);
 assert.doesNotMatch(poll,/managementOpen|selectedIntent|signature\(|\.https\(|queueStore.save|showLiveBiometric/);
 assert.match(source,/STATUS_REFRESH_MS=60000, STATUS_RETRY_MS=30000/);
 assert.match(source,/nextStatusAttemptAt=android.os.SystemClock.elapsedRealtime\(\)\+STATUS_RETRY_MS/);
 assert.match(source,/verifiedPilotStatus\(session\)/);
});

test('daily break balance is a three-second read-only receipt after durable capture',()=>{
 const local=between('private void persistInstant(','private void requestLivePunch(String action)');
 const balance=between('private void showBreakBalance(','private void animateReceiptConfirmation()');
 assert.ok(local.indexOf('queueStore.save(entry)')<local.indexOf('showBreakBalance(entry.action,entry.time,prepared.breakSnapshot)'));
 assert.match(balance,/!BreakBalance.isReturn\(action\)/);
 assert.match(source,/BREAK_BALANCE_VISIBLE_MS=3000L/);
 assert.match(balance,/addOnPreDrawListener\(balanceDrawListener\)/);
 assert.match(balance,/!balanceCard.isShown\(\)/);
 assert.match(balance,/handler.postDelayed\(hideBreakBalance,BREAK_BALANCE_VISIBLE_MS\)/);
 assert.match(balance,/handler.postDelayed\(returnToClock,BREAK_BALANCE_VISIBLE_MS\)/);
 assert.doesNotMatch(balance,/\.https\(|queueStore|loadPayroll\(/);
 assert.match(source,/clearMatch\(\)\{cancelBalanceDraw\(\);handler.removeCallbacks\(hideBreakBalance\);hideBreakBalance.run\(\)/);
});

test('Ultra design distinguishes pending from committed and never enables a scanner via animation',()=>{
 const pulse=between('private void setSensorPulse(','private void refreshAfterPunch()');
 assert.match(pulse,/foreground&&android.animation.ValueAnimator.areAnimatorsEnabled\(\)/);
 assert.doesNotMatch(pulse,/\.setEnabled\(|\.https\(|queueStore|startSmartScan/);
 assert.match(source,/enable\(scanButton,eligible&&queueGrantReady\);setSensorPulse\(eligible&&queueGrantReady\)/);
 assert.match(source,/setSensorPulse\(false\);nextWarmAt=0/);
 assert.match(source,/dualThumbGuide.setVisibility\(View.GONE\)/);
 assert.match(source,/UltraReceipt.voice\(entry.action,false\)/);
 assert.match(source,/UltraReceipt.voice\(action,true\)/);
 assert.match(source,/balanceProgress.setProgress\(balance.remainingPercent\(\)\)/);
 assert.match(source,/balanceCard.setVisibility\(View.GONE\)/);
 assert.match(source,/UltraReceipt.departureSummary/);
 assert.match(source,/matchNet.setText\(""\);matchNet.setVisibility\(View.GONE\)/);
});

test('V8.2 first upload starts after durable confirmation; restart retry preserves single-flight queue safeguards',()=>{
 const capture=between('private void persistInstant(','private void requestLivePunch(String action)');
 const sync=between('private void syncPendingPunch()','private void finishQueueSync(');
 assert.ok(capture.indexOf('queueStore.save(entry)')<capture.indexOf('finishAttempt(token,"PENDING LOCAL'));
 assert.ok(capture.indexOf('finishAttempt(token,"PENDING LOCAL')<capture.indexOf('syncPendingPunch()'));
 assert.match(sync,/queueStore==null\|\|queueSyncBusy\|\|busy/);
 assert.match(sync,/entry.review\|\|!entry.tokenHash.equals/);
 assert.ok(sync.indexOf('entry.matches(receipt)')<sync.indexOf('queueStore.clearConfirmed(entry,receipt)'));
 assert.match(source,/restoreDevice\(\);if\(queuePending\)syncPendingPunch\(\)/);
 assert.match(source,/queueRetry.setOnClickListener\(v->syncPendingPunch\(\)\)/);
 assert.match(source,/FLAG_KEEP_SCREEN_ON\|android.view.WindowManager.LayoutParams.FLAG_SECURE/);
 assert.match(source,/handler.postDelayed\(this,QueuedPunchProtocol.SYNC_INTERVAL_MS\)/);
});
