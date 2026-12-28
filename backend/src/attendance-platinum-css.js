// Screen-only Hasani Workforce workspace. Data rendering, actions and print CSS stay in the existing modules.
export const PLATINUM_CSS = `
@media screen {
:root{
  color-scheme:light;font:14px/1.5 "Segoe UI",Inter,system-ui,-apple-system,sans-serif;
  --workspace:#f3f6fa;--paper:#fff;--ink:#182840;--muted:#5b6c82;--line:#dce5ee;
  --navy:#132943;--rail:#142b46;--blue:#285c9f;--blue-hover:#1c4c89;--blue-tint:#eaf2fd;
  --teal:#087f6a;--positive:#087654;--warning:#a46713;--negative:#b43a48;--break:#7254b5;
  --radius:12px;--soft-shadow:0 2px 6px #20354e08,0 12px 28px #20354e06;
  /* Legacy theme tokens still used by existing markup. */
  --platinum-bg:var(--workspace);--platinum-surface:var(--paper);--platinum-border:var(--line);
  --platinum-text:var(--ink);--platinum-muted:var(--muted);--platinum-gold:var(--blue);--platinum-green:var(--teal);
  --v61-ink:var(--ink);--v61-gold:var(--blue);--v61-gold-surface:var(--blue);--v61-edge:var(--line);
  color:var(--ink);background:var(--workspace)
}
body{color:var(--ink);background:var(--workspace);min-height:100vh}
header{position:sticky;top:0;z-index:20;isolation:auto;min-height:76px;padding:14px clamp(20px,2.1vw,38px);background:var(--paper);color:var(--ink);border-bottom:1px solid var(--line);box-shadow:0 2px 12px #19355309;gap:18px}
header::after{display:none}
.brand{gap:15px;min-width:0}.brand img{width:124px;height:auto;background:white;border:1px solid #e4e9ef;border-radius:8px;padding:7px 9px;box-shadow:none}
.v60-brand-name{gap:1px;min-width:0}.v60-brand-name strong{font-size:20px;letter-spacing:-.025em;line-height:1.25;color:var(--navy)}.brand small{font-size:12px;font-weight:500;color:var(--muted);letter-spacing:0}
.v60-header-tools{display:flex;align-items:center;gap:12px;flex:none}.v60-header-tools time,#hqClock{font-weight:650;font-size:15px;color:var(--navy);letter-spacing:.015em;white-space:nowrap;border-right:1px solid var(--line);padding-right:14px}
main{width:100%;max-width:none;padding:24px clamp(20px,2.1vw,38px) 44px;margin:0}
#app{display:grid;grid-template-columns:242px minmax(0,1fr);gap:20px 26px;align-items:start}
#app>*{min-width:0;grid-column:2}
#app[data-compact=true]{grid-template-columns:minmax(0,1fr)}
#app[data-compact=true]>*{grid-column:1}
#app[data-compact=true] #hqNavigation{display:none}
#app>.top{padding:0 0 8px;margin:0;gap:16px;align-items:flex-start;min-height:85px;border-bottom:1px solid var(--line)}
.top h1{margin:0 0 8px;color:var(--ink);font-size:clamp(27px,2.1vw,35px);font-weight:710;line-height:1.15;letter-spacing:-.035em}
.top p{margin:0;font-size:13px}.top #stamp{color:var(--muted)}
.top .freshness{margin-top:7px;font-size:12px;font-weight:550;display:inline-flex;align-items:center;gap:7px;color:var(--positive)}
#freshness::before{content:"";width:7px;height:7px;flex:0 0 7px;background:#17916d;border-radius:50%}
#app[data-snapshot="stale"] #freshness{color:var(--warning)}#app[data-snapshot="stale"] #freshness::before{background:#c17d18}
#app[data-snapshot="loading"] #freshness::before{background:#8293a7}
.v60-top-actions{display:flex;align-items:center;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding-top:3px}
#hqNavigation{grid-column:1;grid-row:1/span 12;position:sticky;top:100px;display:flex;flex-direction:column;align-items:stretch;align-self:start;gap:3px;min-height:0;max-height:calc(100dvh - 122px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#627b96 transparent;margin:0;padding:15px 11px 17px;background:var(--rail);border:0;border-radius:15px;box-shadow:0 12px 30px #13294319}
.v61-nav-brand{display:flex;align-items:center;gap:12px;padding:14px 11px 20px;border-bottom:1px solid #48617c;margin:0 0 8px}
.v61-nav-brand>.v61-icon{width:28px;height:28px;flex:0 0 28px;color:#a9ceff}
.v61-nav-brand strong{font-size:15px;font-weight:660;color:#fff;line-height:1.35}.v61-nav-brand small{font-size:12px;color:#b8c8d9;margin-top:3px;line-height:1.3}
#hqNavigation button,#hqNavigation a{position:relative;display:flex;align-items:center;gap:11px;width:100%;min-height:43px;padding:10px 12px;border:1px solid transparent;border-radius:8px;font:550 13px/1.35 "Segoe UI",system-ui,sans-serif;text-align:left;white-space:normal;color:#d8e3ef;background:transparent;text-decoration:none;box-shadow:none}
#hqNavigation button .v61-icon,#hqNavigation a .v61-icon{width:19px;height:19px;flex:0 0 19px;color:#a9c3df}
#hqNavigation button.active,#hqNavigation button.active:hover{color:#fff;background:#315d91;border-color:#5b83b1;box-shadow:none}
#hqNavigation button.active .v61-icon{color:white}
#hqNavigation button:hover,#hqNavigation a:hover{background:#233f60;color:white;transform:none}
#hqNavigation button.active::after{content:"";width:3px;position:absolute;left:0;top:10px;bottom:10px;border-radius:3px;background:#b7dbff}
#hqNavigation #v7Nav{padding-left:42px}
#v7Nav::before{content:"";position:absolute;left:13px;top:50%;transform:translateY(-50%);width:16px;height:16px;border:1.5px solid currentColor;border-radius:3px;background:linear-gradient(currentColor,currentColor) center 5px/10px 1px no-repeat,linear-gradient(currentColor,currentColor) center 10px/10px 1px no-repeat}
#hqNavigation button:focus-visible,#hqNavigation a:focus-visible{outline:2px solid #c6e0ff;outline-offset:-2px}
.v61-icon{color:var(--blue);width:21px;height:21px;flex:0 0 21px;filter:none}
.card,.executive,.v60-panel,.workforce-panel,#platinumFleet{background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--soft-shadow);min-width:0}
.card{padding:24px}.pane{min-width:0}
h2,.section-head h2,.workforce-panel h2,.exec-heading h2,.detail-head h2{color:var(--ink);font-weight:680;font-size:21px;letter-spacing:-.025em;line-height:1.3}
h3{color:var(--ink);font-size:16px;font-weight:650;letter-spacing:-.01em;line-height:1.35}
p,.note,.subtle{color:var(--muted)}.note{font-size:12px;line-height:1.55}.subtle{font-size:12px}
#stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:0}
.stat,.exec-kpis .stat{--accent:var(--blue);--tint:#edf4fe;background:var(--paper);box-shadow:none;border:1px solid var(--line);border-radius:10px;color:var(--ink);transition:background .16s,border-color .16s,box-shadow .16s,transform .16s;min-width:0}
.stat.good,.exec-kpis .stat.good{--accent:var(--positive);--tint:#e6f5ee}
.stat.warn,.exec-kpis .stat.warn{--accent:var(--warning);--tint:#fff4de}
.stat.bad,.exec-kpis .stat.bad{--accent:var(--negative);--tint:#fdeef0}
.stat.break,.exec-kpis .stat.break{--accent:var(--break);--tint:#f1ebfc}
.stat.neutral,.exec-kpis .stat.neutral{--accent:#38689b;--tint:#eaf2fa}
.stat:before,.stat:after,#stats .stat:before{display:none}
#stats .stat{padding:15px 17px;min-height:106px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center}
#stats .stat span.stat-label{padding:0;margin:0 40px 0 0;color:#4c5f77;font-size:13px;line-height:1.35;min-height:20px;font-weight:600}
#stats .stat strong,#stats .stat.good strong,#stats .stat.bad strong,#stats .stat.warn strong{margin:8px 0 0;font-size:32px;font-weight:710;color:var(--accent);line-height:1.04;letter-spacing:-.045em;text-align:left}
#stats .stat .stat-icon{display:grid;place-items:center;position:absolute;left:auto;right:14px;top:14px;width:36px;height:36px;border-radius:10px;color:var(--accent);background:var(--tint);font-size:20px;border:0;box-shadow:none}
#stats .stat .stat-arrow{right:16px;bottom:10px;color:#778ba1;font-size:17px}
#stats .stat:hover,.stat:hover,.exec-kpis .stat:hover,.workforce-grid .stat:hover{background:#f9fbff;border-color:#9db9dd;box-shadow:0 6px 17px #284e8110;transform:translateY(-1px)}
.stat:active{transform:none}.stat[data-updated="true"]{animation:workspaceUpdate .9s ease-out}
@keyframes workspaceUpdate{from{box-shadow:0 0 0 3px #3282d640;background:#edf5ff}to{box-shadow:none;background:white}}
/* The same clickable workforce summary is retained on every view. On focused operational
   pages it uses compact, readable cards so the task-specific pane is visible sooner. */
#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(8,minmax(0,1fr))}
#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat{padding:12px;min-height:84px}
#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat span.stat-label{margin-right:0;font-size:12px;line-height:1.3;min-height:32px}
#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat strong{font-size:27px;margin-top:3px}
#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat .stat-icon{display:none}
.workforce-panel{padding:19px 22px;margin:0}
.workforce-panel h2{font-size:17px;margin:0 0 12px}
.workforce-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.workforce-grid .stat{padding:12px 14px;min-height:84px;background:#f7f9fc;border-color:#e6ecf3}
.workforce-grid .stat span.stat-label,.exec-kpis .stat span.stat-label,.analytics-kpis .stat span.stat-label{color:var(--muted);font-size:12px;line-height:1.35;font-weight:600;min-height:28px;margin:0;padding:0}
.workforce-grid .stat strong{font-size:25px;margin:5px 0 0;letter-spacing:-.03em;color:var(--accent)}
.workforce-grid .stat .stat-icon{display:none}
.workforce-panel .note{margin:10px 0 0;font-size:12px}
/* Dashboard graphs and action panels keep all existing data bindings and controls. */
.v61-dashboard{margin:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:stretch}
.v61-dashboard .v60-panel{padding:20px;min-height:235px;overflow:hidden}
.v61-dashboard .v60-panel h2{font-size:16px;color:var(--ink);font-weight:680;letter-spacing:-.01em;line-height:1.35;padding:0 0 12px;margin:0 0 14px;border-bottom:1px solid #e8eef5}
.v61-dashboard .v60-panel h2::before{display:none}
.v61-dashboard .v60-panel:nth-child(n){grid-row:auto;grid-column:auto}
.v61-dashboard .v60-panel:nth-child(4){grid-column:3;grid-row:1}
.v61-dashboard .v60-panel:nth-child(3){grid-column:1;grid-row:2}
.v61-dashboard .v60-panel:nth-child(5){grid-column:2;grid-row:2}
.v61-dashboard .v60-panel:nth-child(6){grid-column:3;grid-row:2}
#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:repeat(3,minmax(0,1fr))}
#app:has(#branches:not([hidden])) .v61-dashboard .v60-panel:nth-child(n){grid-column:auto;grid-row:auto}
.v61-overview-body{grid-template-columns:minmax(94px,.85fr) minmax(0,1fr);gap:14px;min-height:140px}
.v61-donut #v60Rate{width:min(100%,150px);background:radial-gradient(circle,#fff 0 62%,transparent 63%),conic-gradient(#18866f var(--v61-rate,0%),#e4ebf1 var(--v61-rate,0%));color:var(--ink);border:0;box-shadow:none;font-size:16px;line-height:1.15;padding:16px}
.v61-dashboard .v60-bars>div{grid-template-columns:minmax(74px,1fr) minmax(20px,.8fr) 25px;gap:6px;font-size:12px;color:var(--muted)}
.v61-dashboard .v60-bars progress,.platinum-branch-meter{accent-color:#3a78bf;height:7px;border:0}
.v61-dashboard .note{margin:12px 0 0;color:var(--muted);font-size:12px;line-height:1.5}
.v61-dashboard .v60-list{max-height:205px;overflow:auto;gap:3px;scrollbar-width:thin}
.v61-dashboard .v60-row{min-height:48px;padding:9px 6px;font-size:13px;font-weight:620;line-height:1.35;color:var(--ink);background:#fff;border-radius:5px;border:0;border-bottom:1px solid #e9eef4;box-shadow:none;transition:background .16s}
.v61-dashboard .v60-row:hover{background:#edf4fe}.v61-dashboard .v60-row small{font-size:12px;color:var(--muted);font-weight:400;margin:4px 0 0}
.v61-dashboard .v60-row img{border-radius:50%;object-fit:cover;box-shadow:0 0 0 1px var(--line)}
.v60-row[data-new="true"]{animation:workspaceActivity 1s ease-out;border-left:3px solid #18866f}
@keyframes workspaceActivity{from{background:#e0f3e9}to{background:white}}
.platinum-branch-meter{display:block;width:100%;margin:7px 0 1px}
#v60Trend{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;align-items:end;max-height:none;overflow:visible;padding-top:8px;min-height:126px}
#v60Trend .platinum-hour{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0;justify-content:flex-end;position:relative}
.platinum-hour-track{height:108px;min-height:108px;width:100%;max-width:16px;background:#eaf0f6;border-radius:4px;display:flex;align-items:end;overflow:hidden}
.platinum-hour-fill{height:var(--level);min-height:0;width:100%;background:#397dbe;border-radius:4px;transition:height .24s ease}
.platinum-hour-label{font-size:9px;color:#586d85;white-space:nowrap;line-height:1.2;min-height:11px}
#v60Trend>p{grid-column:1/-1}
.platinum-break-clock{display:block;color:var(--break);font-size:13px;font-weight:650;font-variant-numeric:tabular-nums;margin-top:6px}
.v61-quick-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.v61-quick-grid a,.v61-quick-grid button{min-height:54px;font:600 12px/1.3 "Segoe UI",system-ui,sans-serif;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px;padding:10px;text-align:left;background:#f7f9fc;color:var(--blue);border:1px solid var(--line);border-radius:8px;box-shadow:none}
.v61-quick-grid a:hover,.v61-quick-grid button:hover{background:var(--blue-tint);color:var(--blue-hover)}
.v61-quick-grid a .v61-icon,.v61-quick-grid button .v61-icon{color:var(--blue);width:18px;height:18px;flex-basis:18px}
#platinumFleet{padding:20px;min-width:0}
#app:has(#executive[hidden]) #platinumFleet{display:none}
.platinum-fleet-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:13px}
.platinum-fleet-head h2{font-size:18px;margin:0}.platinum-fleet-head p{font-size:12px;color:var(--muted);margin:5px 0 0}
#platinumFleetRows{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;max-height:224px;overflow:auto}
.platinum-fleet-row{display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-width:0;padding:12px;background:#f7f9fc;border:1px solid var(--line);border-radius:8px}
.platinum-fleet-row strong{font-size:13px;overflow-wrap:anywhere}.platinum-fleet-row small{color:var(--muted);font-size:12px;line-height:1.35}
.platinum-fleet-row[data-health="RECENT_HEARTBEAT"] small:first-of-type{color:var(--positive);font-weight:650}
.platinum-fleet-row[data-health="STALE_HEARTBEAT"] small:first-of-type{color:var(--warning);font-weight:650}
#platinumFleet .note{margin-bottom:0}#app[data-snapshot="stale"] .v60-panel{border-color:#d6b373}
/* Module headers, filters, tables and detail dialogs. */
.exec-heading{padding:0 0 17px;background:none;border:0;border-bottom:1px solid var(--line);box-shadow:none;border-radius:0;color:var(--ink)}
.exec-heading h2,.detail-head h2{font-size:21px;margin:0}.exec-heading p,.detail-head p{color:var(--muted);font-size:13px}
.exec-actions{gap:9px}.exec-filters,.filters{gap:14px;align-items:end}.exec-filters{margin:20px 0 16px}
.exec-kpis{gap:10px;grid-template-columns:repeat(auto-fit,minmax(115px,1fr))}
.exec-kpis .stat,.analytics-kpis .stat{padding:12px;min-height:85px}
.exec-kpis .stat strong,.analytics-kpis .stat strong{font-size:25px;color:var(--accent);margin:4px 0 0}
.exec-kpis .stat[aria-pressed=true]{outline:2px solid var(--blue);outline-offset:1px;background:var(--blue-tint);border-color:#a6c3e6}
#executive .exec-register{max-height:540px;margin-bottom:24px}
.section-head{margin:0 0 16px;align-items:center;gap:12px}.exec-list-head,.exec-register+.section-head{margin-top:22px}
#enterpriseV7 .section-head{padding:0 0 18px;border-bottom:1px solid var(--line);margin-bottom:18px}
#enterpriseV7 #v7Stamp{font-size:13px;margin:6px 0 0}
#enterpriseV7 .v7-metrics{margin:0 0 24px;gap:11px;grid-template-columns:repeat(5,minmax(0,1fr))}
#enterpriseV7 .v7-metric{position:relative;background:#f8faff;color:var(--ink);box-shadow:none;border:1px solid #dce6f2;border-radius:10px;padding:14px 16px;min-width:0}
#enterpriseV7 .v7-metric strong{color:var(--navy);font-size:29px;font-weight:700;letter-spacing:-.035em;line-height:1.25;font-variant-numeric:tabular-nums}
#enterpriseV7 .v7-metric span{display:block;margin-top:6px;color:var(--muted);font-size:13px;line-height:1.35}
#enterpriseV7 .v7-metric:nth-child(4) strong{color:var(--warning)}#enterpriseV7 .v7-metric:nth-child(3) strong{color:var(--positive)}
#enterpriseV7 h3{margin-top:20px;margin-bottom:12px}
#enterpriseV7 #v83Alerts{background:#f8fafc;border-color:var(--line);color:var(--muted)}
.scroll{border:1px solid var(--line);border-radius:9px;overflow-x:auto;scrollbar-color:#abbcd0 #f7f9fc;scrollbar-width:thin;background:white}
table{font-size:13px;border-spacing:0}
th{background:#f0f4f9;color:#405570;font-size:12px;font-weight:650;text-transform:none;letter-spacing:0;padding:12px 13px;border-bottom:1px solid #dce5ef;line-height:1.3}
td{color:#293c54;font-size:13px;padding:12px 13px;border-color:#e7edf4;line-height:1.45}
th:first-child,th:last-child{border-radius:0}
tbody tr:nth-child(2n) td{background:#fafbfd}
tbody tr:hover td{background:#eef5fd}
.report-total td{background:#e8f0fa;color:var(--navy)}
#enterpriseV7 table{min-width:1260px}
#enterpriseV7 th{white-space:normal;min-width:90px}
#enterpriseV7 td:first-child{font-weight:650;color:var(--navy);min-width:112px}
#enterpriseV7 td{font-size:13px}
.exec-register td:nth-child(9),.exec-register td:nth-child(10){font-size:12px}
.employee-link,.branch-link,.metric-link{color:#235e9f;border:0;background:transparent;box-shadow:none;font-size:inherit}
.employee-link:hover,.branch-link:hover,.metric-link:hover{color:#1b4c83;background:#e7f1fd;box-shadow:none}
.status-pill{padding:5px 9px;border-radius:20px;background:#e6edf5;color:#435b74;font-size:12px;font-weight:650}
.status-pill.on-break{background:#f1ebfc;color:#6747a8}.status-pill.clocked-in,.status-pill.clocked-out{background:#e5f5ed;color:#087654}.status-pill.absent{background:#fdecef;color:#ad3443}
.overbreak-text,.exec-compliance.short,.exec-compliance.review{color:var(--negative)}.exec-compliance.met{color:var(--positive)}
input,select,textarea{background:#fff;color:var(--ink);border:1px solid #cbd8e6;border-radius:8px;box-shadow:none;font:inherit;min-height:42px}
input::placeholder,textarea::placeholder{color:#73859b;opacity:1}
label{color:#30455e;font-size:13px;font-weight:620;line-height:1.4}
button{background:white;border:1px solid #cbd8e6;border-radius:8px;color:#29435f;box-shadow:none;font:600 13px/1.4 "Segoe UI",system-ui,sans-serif;padding:10px 14px;min-height:40px}
button:hover{background:#f1f6fc;border-color:#abc3df;color:#1c487b;box-shadow:none}
.primary,#refresh,.exec-actions button{background:var(--blue);border:1px solid var(--blue);color:white;font-weight:650;box-shadow:none}
.primary:hover,#refresh:hover,.exec-actions button:hover{background:var(--blue-hover);border-color:var(--blue-hover);color:white}
button:disabled{opacity:.5;cursor:not-allowed}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #2770c5;outline-offset:3px}
.check input{min-height:0;width:auto;accent-color:var(--blue)}
#message:not(:empty){background:#fff4df;border:1px solid #e8cc93;color:#79500e}
#deviceInfo,.punch-detail,#punchDetail{background:#f8faff;color:var(--ink);border-color:var(--line);box-shadow:none}
dialog{background:white;color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 24px 80px #13294335}
dialog::backdrop{background:#172d4970;backdrop-filter:blur(3px)}
.detail-head{background:#fff;color:var(--ink);border:0;border-bottom:1px solid var(--line);box-shadow:none;padding:20px 24px}
#closeDetail{background:#f1f5f9;color:var(--navy);border:1px solid var(--line);min-height:38px}
.detail-body{background:#fff;padding:22px 24px}
#detailCount{background:#eaf3fd;color:#255a94;border-radius:8px}
.v60-profile{background:#f6f9fd;color:var(--ink);border-color:var(--line);border-radius:12px}
.v61-profile-identity h3{color:var(--ink);font-size:20px}
.v61-avatar,.v61-login-emblem{background:#eaf2fd;color:var(--blue);border:1px solid #d3e3f5;box-shadow:none}
.v61-avatar .v61-icon{filter:none;color:var(--blue)}
.v60-profile-metrics>div,.timeline div,.punch-grid div{background:white;color:var(--ink);border-color:var(--line);box-shadow:none}
.v60-profile-metrics strong,.timeline strong,.punch-grid strong{color:var(--navy)}.punch-grid small,.punch-detail h4{color:var(--muted)}
.analytics-trend progress,.exec-meter progress{accent-color:var(--teal)}
/* Login uses a restrained branded panel, not the old gold glass effects. */
.login.card{max-width:1060px;min-height:0;grid-template-columns:1fr 1fr;gap:0;padding:0;margin:clamp(24px,8vh,72px) auto;background:white;border:1px solid var(--line);border-radius:18px;box-shadow:0 18px 50px #1b34551a;overflow:hidden;align-items:stretch}
.login .login-visual{min-height:510px;justify-content:center;align-items:center;padding:30px;background:#142b46;color:white;border-radius:0;overflow:hidden}
.login-visual:after{display:none}
.login .v61-art{max-width:390px;width:100%;height:auto;aspect-ratio:3/2;border-radius:12px;box-shadow:none}
.login-copy h2{font-size:34px;color:white;font-weight:670;letter-spacing:-.03em;line-height:1.15}
.login-copy p{color:#d0deed;font-size:14px;max-width:310px}
.login-content{align-self:center;text-align:left;background:#fff;border:0;border-radius:0;box-shadow:none;padding:42px clamp(25px,3vw,50px)}
.login-content .v61-login-emblem{margin:0 0 18px}
.login-content h1{color:var(--ink);font-size:29px;font-weight:700;margin-bottom:8px}
.login-content p{color:var(--muted);font-size:14px}
.login-content label{color:#30455e;font-size:14px}
.login-content input{background:white;color:var(--ink);border:1px solid #cbd8e6;font-size:15px}
.login-content #loginBtn{box-shadow:none;background:var(--blue);color:white}
.login-content .v61-secure{justify-content:flex-start;color:var(--muted);font-size:12px}
@media(min-width:1800px){#stats{grid-template-columns:repeat(8,minmax(0,1fr))}}
@media(max-width:1560px){#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(4,minmax(0,1fr))}#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat span.stat-label{min-height:18px}}
@media(max-width:1250px){#app{grid-template-columns:216px minmax(0,1fr);gap:16px 18px}#hqNavigation button,#hqNavigation a{padding:10px 9px;font-size:13px}.v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}.v61-dashboard .v60-panel:nth-child(n),#app:has(#branches:not([hidden])) .v61-dashboard .v60-panel:nth-child(n){grid-column:auto;grid-row:auto}.v61-dashboard .v60-panel{min-height:215px;padding:17px}#enterpriseV7 .v7-metrics{grid-template-columns:repeat(auto-fit,minmax(145px,1fr))}.workforce-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){header{position:static;min-height:66px;padding:13px 16px}main{padding:16px 14px 32px}#app{display:flex;flex-direction:column;gap:16px}#app>*{width:100%;margin:0}#hqNavigation{order:-1;position:static;flex-direction:row;flex-wrap:wrap;max-height:none;overflow:visible;border-radius:12px;padding:9px;gap:5px}#hqNavigation button,#hqNavigation a{width:auto;min-height:40px;padding:8px 10px;gap:7px;font-size:12px}#hqNavigation #v7Nav{padding-left:34px}#v7Nav::before{left:10px;width:15px;height:15px}.v61-nav-brand{display:none}#app[data-compact=true] #hqNavigation{display:flex}#app>.top{min-height:0}.v60-top-actions{padding:0}.card{padding:18px}.workforce-panel{padding:16px}.detail-head,.detail-body{padding:16px}}
@media(max-width:650px){header{gap:10px;flex-wrap:wrap;padding:12px 14px}.brand{gap:9px}.brand img{width:95px;padding:5px}.v60-brand-name strong{font-size:16px}.brand small{font-size:11px}.v60-header-tools{width:100%;justify-content:space-between}.v60-header-tools time,#hqClock{font-size:14px;border:0;padding:0}#app>.top{display:block}.top h1{font-size:26px}.v60-top-actions{justify-content:flex-start;margin-top:10px}#stats,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}#stats .stat{min-height:96px;padding:12px}.v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:minmax(0,1fr)}.v61-dashboard .v60-panel{min-height:0}.v61-overview-body{min-height:0;grid-template-columns:minmax(90px,.7fr) minmax(0,1fr)}.workforce-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.workforce-grid .stat{padding:10px;min-height:74px}.card{padding:15px}.section-head{align-items:flex-start;flex-wrap:wrap}.section-head h2,h2{font-size:18px}.exec-heading{gap:12px}.exec-kpis,.analytics-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#enterpriseV7 .v7-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.platinum-fleet-head{align-items:flex-start}.platinum-fleet-head button{flex-shrink:0}.login.card{grid-template-columns:1fr;gap:0;padding:0;margin:4px auto 28px}.login .login-visual{min-height:190px;padding:18px}.login .v61-art{width:min(100%,230px);margin-bottom:10px}.login-copy h2{font-size:26px}.login-copy p{max-width:100%;font-size:12px}.login-content{padding:25px}.login-content h1{font-size:25px}.detail-body{padding:13px}}
@media(max-width:380px){#stats .stat .stat-icon{width:28px;height:28px;right:9px;top:10px;font-size:16px}#stats .stat span.stat-label{margin-right:29px;font-size:12px}.v60-top-actions button{padding:9px 11px}.v61-dashboard .v60-panel{padding:14px}.v61-overview-body{gap:8px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
}
/* Operations console: quiet borders, compact information density, and ordinary controls. */
@media screen {
:root{--workspace:#f4f5f7;--paper:#fff;--ink:#202934;--muted:#5f6b78;--line:#d6dce3;--navy:#253b5b;--rail:#fafbfc;--blue:#24558d;--blue-hover:#193e6b;--blue-tint:#e9eff7;--radius:4px;--soft-shadow:none;font-size:14px;font-family:"Segoe UI",Arial,sans-serif}
body{background:var(--workspace)}
header{min-height:60px;padding:10px 22px;border-bottom:1px solid #cdd4de;box-shadow:none}
.brand img{width:108px;border:0;border-radius:0;padding:0;background:transparent}
.brand{gap:13px}.v60-brand-name strong{font-size:17px;font-weight:650;letter-spacing:0;color:#23334a}.brand small{font-size:11px;color:#697584;font-weight:400}
.v60-header-tools time,#hqClock{font-size:13px;font-weight:600;color:#384b63}
main{padding:0 22px 30px 0}
#app{grid-template-columns:214px minmax(0,1fr);gap:12px 22px}
#app>.top{min-height:0;margin-top:17px;padding:0 0 12px;align-items:center;gap:12px}
.top h1{font-size:24px;line-height:1.2;letter-spacing:-.015em;font-weight:650;margin:0 0 6px}
.top #stamp{font-size:12px}.top .freshness{font-size:11px;margin-top:4px;font-weight:500}
#hqNavigation{border-radius:0;box-shadow:none;border-right:1px solid #d6dce3;border-bottom:1px solid #d6dce3;position:sticky;top:60px;max-height:calc(100dvh - 60px);min-height:calc(100dvh - 60px);padding:14px 8px;gap:0;background:var(--rail);scrollbar-color:#b6c0cb transparent}
.v61-nav-brand{gap:9px;border-bottom:1px solid #dce1e6;padding:7px 9px 13px;margin:0 0 7px}
.v61-nav-brand>.v61-icon{width:22px;height:22px;flex:0 0 22px;color:#405b7c}
.v61-nav-brand strong{font-size:13px;color:#24354c;font-weight:650}.v61-nav-brand small{font-size:11px;color:#657181;font-weight:400}
#hqNavigation button,#hqNavigation a{min-height:36px;padding:8px 10px;gap:10px;font:500 13px/1.3 "Segoe UI",Arial,sans-serif;border:0;border-radius:3px;color:#35465b}
#hqNavigation button .v61-icon,#hqNavigation a .v61-icon{width:16px;height:16px;flex:0 0 16px;color:#62758b}
#hqNavigation button.active,#hqNavigation button.active:hover{background:#e4ebf5;color:#1e4e84;border:0;font-weight:650}
#hqNavigation button.active .v61-icon{color:#24558d}
#hqNavigation button.active::after{background:#24558d;top:4px;bottom:4px;width:3px;border-radius:0}
#hqNavigation button:hover,#hqNavigation a:hover{background:#edf0f4;color:#243e5d}
#hqNavigation button:focus-visible,#hqNavigation a:focus-visible{outline:2px solid #3970ab;outline-offset:-2px}
#hqNavigation #v7Nav{padding-left:36px}#v7Nav::before{width:14px;height:14px;left:10px}
#app[data-compact=true]{padding-left:22px}
.card,.executive,.v60-panel,.workforce-panel,#platinumFleet{border:1px solid var(--line);border-radius:4px;box-shadow:none;background:white}
.card{padding:16px}.section-head h2,h2,.detail-head h2,.exec-heading h2{font-size:17px;font-weight:650;letter-spacing:0}
h3{font-size:14px;letter-spacing:0}
.section-head{margin-bottom:12px}.section-head p,.note,.subtle{font-size:12px}
button,input,select,textarea{border-radius:3px;min-height:34px}
button{padding:7px 12px;font:550 13px/1.35 "Segoe UI",Arial,sans-serif}
.primary,#refresh,.exec-actions button{box-shadow:none}
#stats,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:0;border:1px solid var(--line);border-radius:4px;background:white;overflow:hidden}
#stats .stat,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat{padding:11px 12px;min-height:83px;border:0;border-right:1px solid var(--line);border-radius:0;box-shadow:none;justify-content:flex-start;position:relative;background:#fff}
#stats .stat:last-child{border-right:0}
#stats .stat span.stat-label,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat span.stat-label{font-size:12px;font-weight:550;margin:0;min-height:29px;line-height:1.25;color:#526071}
#stats .stat strong,#stats .stat.good strong,#stats .stat.bad strong,#stats .stat.warn strong,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat strong{font-size:25px;font-weight:650;letter-spacing:-.02em;line-height:1.05;margin:2px 0 0;font-variant-numeric:tabular-nums}
#stats .stat .stat-icon{display:none}#stats .stat .stat-arrow{font-size:13px;right:9px;bottom:9px;color:#73849a}
#stats .stat:hover,.stat:hover,.exec-kpis .stat:hover,.workforce-grid .stat:hover{background:#eef3f9;box-shadow:none;transform:none}
.stat,.exec-kpis .stat{border-radius:3px;box-shadow:none}
.workforce-panel{padding:14px 16px}.workforce-panel h2{font-size:15px;margin-bottom:11px}
.workforce-grid{gap:0;border:1px solid #dce1e6;border-radius:3px;overflow:hidden}
.workforce-grid .stat{border:0;border-right:1px solid #dce1e6;background:#f9fafb;min-height:64px;border-radius:0;padding:10px 12px}
.workforce-grid .stat:last-child{border-right:0}.workforce-grid .stat span.stat-label{font-size:12px;font-weight:500;min-height:20px}
.workforce-grid .stat strong{font-size:21px;letter-spacing:0;margin:3px 0 0}.workforce-panel .note{font-size:11px;margin-top:8px}
.v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{gap:0;background:#fff;border:1px solid var(--line);border-radius:4px;overflow:hidden;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr) minmax(0,1fr)}
.v61-dashboard .v60-panel{border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line);padding:14px 16px;min-height:190px;background:white;border-radius:0;box-shadow:none}
.v61-dashboard .v60-panel:nth-child(4),.v61-dashboard .v60-panel:nth-child(6){border-right:0}
.v61-dashboard .v60-panel:nth-child(3),.v61-dashboard .v60-panel:nth-child(5),.v61-dashboard .v60-panel:nth-child(6){border-bottom:0}
.v61-dashboard .v60-panel h2{font-size:14px;letter-spacing:0;font-weight:650;margin:0 0 9px;padding:0 0 9px;border-bottom:1px solid #e1e5ea}
.v61-overview-body{min-height:120px;gap:10px;grid-template-columns:minmax(86px,.8fr) minmax(0,1fr)}
.v61-donut #v60Rate{width:min(100%,112px);font-size:14px;line-height:1.2;padding:10px;box-shadow:none}
.v61-dashboard .v60-bars>div{font-size:11px;grid-template-columns:minmax(66px,1fr) minmax(20px,.75fr) 18px}
.v61-dashboard .v60-bars progress,.platinum-branch-meter,.analytics-trend progress,.exec-meter progress{appearance:none;border-radius:0;background:#e4e8ed;height:6px;overflow:hidden}
.v61-dashboard progress::-webkit-progress-bar,.platinum-branch-meter::-webkit-progress-bar,.analytics-trend progress::-webkit-progress-bar,.exec-meter progress::-webkit-progress-bar{background:#e4e8ed}
.v61-dashboard progress::-webkit-progress-value,.platinum-branch-meter::-webkit-progress-value,.analytics-trend progress::-webkit-progress-value,.exec-meter progress::-webkit-progress-value{background:#3c719d}
.v61-dashboard progress::-moz-progress-bar,.platinum-branch-meter::-moz-progress-bar,.analytics-trend progress::-moz-progress-bar,.exec-meter progress::-moz-progress-bar{background:#3c719d}
#v60Trend{min-height:105px;gap:3px;padding-top:7px}
.platinum-hour-track{height:88px;min-height:88px;max-width:14px;background:#e9edf2;border-radius:1px}
.platinum-hour-fill{background:#3b6d99;border-radius:1px}
.v61-dashboard .v60-row{min-height:38px;padding:7px 4px;border-radius:0;font:550 12px/1.35 "Segoe UI",Arial,sans-serif}
.v61-dashboard .v60-row small{font-size:11px;margin-top:2px}
.v61-dashboard .note{font-size:11px;margin-top:8px}
.platinum-break-clock{font-size:12px;margin-top:3px}
.v61-quick-grid{gap:0;grid-template-columns:repeat(2,minmax(0,1fr));border-top:1px solid #e1e5ea;border-left:1px solid #e1e5ea}
.v61-quick-grid a,.v61-quick-grid button{background:#fff;min-height:38px;border:0;border-right:1px solid #e1e5ea;border-bottom:1px solid #e1e5ea;border-radius:0;padding:7px;font-size:12px;box-shadow:none;gap:6px}
.v61-quick-grid a .v61-icon,.v61-quick-grid button .v61-icon{width:15px;height:15px;flex-basis:15px}
#platinumFleet{padding:14px 16px}.platinum-fleet-head{margin-bottom:10px}.platinum-fleet-head h2{font-size:15px}
#platinumFleetRows{gap:0;border:1px solid var(--line);border-radius:3px}
.platinum-fleet-row{gap:3px;background:#fff;border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line);border-radius:0;padding:9px 11px}
.platinum-fleet-row strong{font-size:12px;font-weight:650}.platinum-fleet-row small{font-size:11px}
#enterpriseV7 .section-head{padding-bottom:12px;margin-bottom:13px}
#enterpriseV7 .v7-metrics{gap:0;border:1px solid var(--line);border-radius:3px;margin:0 0 17px;background:#f9fafb;overflow:hidden}
#enterpriseV7 .v7-metric{padding:11px 13px;border:0;border-right:1px solid var(--line);border-radius:0;background:transparent}
#enterpriseV7 .v7-metric:last-child{border-right:0}
#enterpriseV7 .v7-metric strong{font-size:24px;letter-spacing:-.02em}
#enterpriseV7 .v7-metric span{font-size:12px;margin-top:3px}
#enterpriseV7 h3{margin:18px 0 9px}
#enterpriseV7 table{min-width:1110px}
.scroll{border-radius:3px;scrollbar-color:#aeb9c5 #eef1f4}
th{background:#edf0f4;color:#465365;font-size:12px;font-weight:650;padding:9px 10px}
td,#enterpriseV7 td{font-size:12px;padding:9px 10px;line-height:1.4}
#enterpriseV7 th{min-width:75px}#enterpriseV7 td:first-child{min-width:90px}
tbody tr:nth-child(2n) td{background:#f8f9fb}tbody tr:hover td{background:#eaf1f8}
.status-pill{border-radius:3px;padding:3px 6px;font-size:11px}
.exec-heading{padding-bottom:12px}.exec-filters{margin-top:14px}.exec-kpis .stat,.analytics-kpis .stat{min-height:68px;padding:10px}
.exec-kpis .stat strong,.analytics-kpis .stat strong{font-size:22px;font-weight:650}
dialog{border-radius:5px;box-shadow:0 6px 24px #15294324}dialog::backdrop{backdrop-filter:none;background:#15243a66}
.detail-head,.detail-body{padding:15px 18px}.v60-profile{border-radius:3px}
.v61-avatar,.v61-login-emblem{border-radius:4px}
.login.card{display:block;max-width:460px;margin:clamp(28px,8vh,80px) auto;padding:0;border-radius:5px;border-top:3px solid var(--blue);box-shadow:none;min-height:0}
.login .login-visual{display:flex;flex-direction:row;gap:13px;align-items:center;justify-content:flex-start;min-height:0;padding:20px 25px 15px;background:white;color:var(--ink);text-align:left;border-bottom:1px solid var(--line)}
.login .v61-art{position:relative;display:grid;place-items:center;flex:0 0 38px;width:38px;max-width:38px;height:38px;aspect-ratio:1;margin:0;background:#edf2f8;border:1px solid #dce4ee;border-radius:4px;box-shadow:none;perspective:none}
.login .v61-art .v61-glass-chip{visibility:visible;display:grid;place-items:center;width:100%;height:100%;background:none;border:0;border-radius:0;transform:none;box-shadow:none}
.login .v61-art .v61-glass-chip::before,.login .v61-art .v61-orbit,.login .v61-art .v61-plinth{display:none}
.login .v61-fingerprint{display:block;width:24px;height:24px;color:var(--blue);filter:none;transform:none}
.login .login-copy{margin:0}.login-copy h2{font-size:18px;line-height:1.25;font-weight:650;letter-spacing:0;color:var(--ink);margin:0 0 4px}
.login-copy p{font-size:11px;text-align:left;max-width:none;color:var(--muted);margin:0}
.login-content{padding:21px 25px 24px}
.login-content .v61-login-emblem{display:none}
.login-content h1{font-size:21px;font-weight:650;letter-spacing:0}
.login-content p,.login-content label{font-size:13px}
.login-content input{font-size:14px;min-height:36px;padding:9px 10px;border-radius:3px}
.login-content #loginBtn{font-size:14px;min-height:39px;border-radius:3px}
.login-content .v61-secure{font-size:11px;margin-bottom:0}
@media(max-width:1279px) and (min-width:901px){
 #app{grid-template-columns:196px minmax(0,1fr);gap:12px 18px}
 #stats,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(4,minmax(0,1fr))}
 #stats .stat:nth-child(-n+4){border-bottom:1px solid var(--line)}#stats .stat:nth-child(4){border-right:0}
 .v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}
 .v61-dashboard .v60-panel:nth-child(n){grid-row:auto;grid-column:auto;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
 .v61-dashboard .v60-panel:nth-child(2n){border-right:0}.v61-dashboard .v60-panel:nth-child(n+5){border-bottom:0}
}
@media(max-width:900px){
 header{position:static;padding:10px 14px;min-height:60px}
 main{padding:12px 14px 24px}#app{display:flex;gap:12px}#app>.top{margin-top:0}
 #hqNavigation{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;min-height:0;max-height:none;border:1px solid var(--line);border-radius:3px;padding:5px;background:white}
 #hqNavigation button,#hqNavigation a{width:100%;min-height:34px;font-size:12px;padding:7px 8px}
 #app[data-compact=true]{padding-left:0}#app[data-compact=true] #hqNavigation{display:grid}
 #stats,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(4,minmax(0,1fr))}
 #stats .stat:nth-child(-n+4){border-bottom:1px solid var(--line)}#stats .stat:nth-child(4){border-right:0}
 .v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}
 .v61-dashboard .v60-panel:nth-child(n){grid-row:auto;grid-column:auto;border-bottom:1px solid var(--line);border-right:1px solid var(--line)}
 .v61-dashboard .v60-panel:nth-child(2n){border-right:0}.v61-dashboard .v60-panel:nth-child(n+5){border-bottom:0}
}
@media(max-width:650px){
 header{padding:9px 12px}.brand img{width:90px}.v60-brand-name strong{font-size:15px}.top h1{font-size:22px}
 #hqNavigation{grid-template-columns:repeat(2,minmax(0,1fr))}#hqNavigation button,#hqNavigation a{padding:6px 7px;font-size:11px;gap:6px;min-height:34px}#hqNavigation #v7Nav{padding-left:30px}
 #stats,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats{grid-template-columns:repeat(2,minmax(0,1fr))}
 #stats .stat:nth-child(n){min-height:74px;border-bottom:1px solid var(--line);border-right:1px solid var(--line);padding:9px 11px}
 #stats .stat:nth-child(2n){border-right:0}#stats .stat:nth-child(n+7){border-bottom:0}
 #stats .stat span.stat-label,#app:not(:has(#executive:not([hidden]),#branches:not([hidden]))) #stats .stat span.stat-label{min-height:24px}
 .v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:minmax(0,1fr)}
 .v61-dashboard .v60-panel:nth-child(n){border-right:0;border-bottom:1px solid var(--line);min-height:0;padding:14px}.v61-dashboard .v60-panel:last-child{border-bottom:0}
 .workforce-grid .stat,.workforce-grid .stat:last-child{border-bottom:1px solid var(--line);min-height:62px}
 #enterpriseV7 .v7-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}#enterpriseV7 .v7-metric{border-bottom:1px solid var(--line)}
 .login.card{margin:24px auto 30px}.login .login-visual{padding:16px 19px}.login-content{padding:18px 19px 20px}
}
}

@media print{#platinumFleet{display:none!important}}
`;
