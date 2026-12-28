// Isolated presentation layer. No backend routes, data, or print-report rules.
export const PLATINUM_CSS = `
@media screen {
:root{font-size:14px;--platinum-bg:#08121f;--platinum-surface:#111f30;--platinum-border:#2b4056;--platinum-text:#edf3fa;--platinum-muted:#a9bbce;--platinum-gold:#e9c88b;--platinum-green:#4cd6aa}
body{color:var(--platinum-text);background:radial-gradient(ellipse at 30% 0,#17324a44,transparent 40%),var(--platinum-bg)}
header{position:sticky;top:0;z-index:20;min-height:74px;padding:12px clamp(16px,2vw,36px);background:#0a1726;border-bottom:1px solid #364a60;box-shadow:0 7px 30px #0003}
header::after{height:1px;background:linear-gradient(90deg,#d4ae6e66,transparent 60%)}
.brand img{width:138px;border-radius:4px;box-shadow:none}.brand small{color:var(--platinum-gold);font-size:12px}.v60-brand-name strong{font-size:22px;letter-spacing:-.02em}
#hqClock{font-size:21px;color:#f3d49c}.v60-header-tools button{padding:10px 15px}
main{width:100%;max-width:none;margin:0;padding:22px clamp(16px,1.75vw,36px) 36px}
#app{grid-template-columns:220px minmax(0,1fr);gap:18px}
#app[data-compact=true]{grid-template-columns:minmax(0,1fr)}
#app>.top{padding:3px 0 4px;gap:12px}.top h1{font-size:clamp(24px,2vw,32px);letter-spacing:-.03em;line-height:1.15;color:#f5f8fc}
.top p{font-size:13px;margin-top:6px}.top #stamp{color:var(--platinum-muted)}.top .freshness{font-size:12px;display:inline-flex;align-items:center;gap:8px;color:#a8dcca}
#freshness::before{content:"";width:7px;height:7px;flex:0 0 7px;background:#51d5a6;border-radius:50%}
#app[data-snapshot="stale"] #freshness{color:#f4c78c}#app[data-snapshot="stale"] #freshness::before{background:#e4b36b}
#app[data-snapshot="loading"] #freshness::before{background:#91a8be}
#hqNavigation{grid-row:1/span 8;min-height:0;top:92px;gap:3px;padding:10px;border-radius:14px;background:#0e1d2c;border:1px solid #2a3d51;box-shadow:0 8px 20px #0002}
.v61-nav-brand{padding:12px 9px 18px;margin-bottom:7px}.v61-nav-brand strong{font-size:15px}.v61-nav-brand small{font-size:11px;color:#9fb3c7}
#hqNavigation button,#hqNavigation a{padding:11px 10px;font-size:13px;min-height:44px;gap:10px;border-radius:8px;color:#bdcce0}
#hqNavigation button.active,#hqNavigation button.active:hover{background:#e9c88b;color:#142235;border-color:#e9c88b;box-shadow:none}
#hqNavigation button:hover,#hqNavigation a:hover{background:#1d3349}
.card,.executive,.v60-panel,.workforce-panel,#platinumFleet{background:linear-gradient(145deg,#14263a,#0f1d2e 78%);border:1px solid var(--platinum-border);border-radius:14px;box-shadow:0 9px 28px #0002}
.card{padding:18px}.v61-dashboard{gap:16px;grid-template-columns:1.05fr 1.15fr 1fr}
.v61-dashboard .v60-panel{min-height:212px;padding:17px;overflow:hidden}
.v61-dashboard .v60-panel h2{font-size:15px;letter-spacing:0;line-height:1.4;border-bottom:1px solid #2d4257;margin-bottom:13px;padding-bottom:10px}
.v61-dashboard .v60-panel h2::before{width:3px;height:13px;background:#dbbd86;box-shadow:none}
.v61-dashboard .v60-panel:nth-child(4){grid-column:3;grid-row:1}
.v61-dashboard .v60-panel:nth-child(3){grid-column:1;grid-row:2}
.v61-dashboard .v60-panel:nth-child(5){grid-column:2;grid-row:2}
.v61-dashboard .v60-panel:nth-child(6){grid-column:3;grid-row:2}
#app:has(#branches:not([hidden])) .v61-dashboard .v60-panel:nth-child(4){grid-column:3;grid-row:1}
#stats{gap:11px;grid-template-columns:repeat(8,minmax(0,1fr))}
#stats .stat,.workforce-grid .stat,.exec-kpis .stat{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 9%,#172a40),#102032);border:1px solid #334b61;border-radius:11px;box-shadow:0 4px 12px #0002;transition:transform .16s,background .18s,border-color .18s}
#stats .stat{min-height:111px;padding:13px 10px}
#stats .stat:before{left:0;top:14px;width:3px;height:26px;bottom:auto;background:var(--accent);box-shadow:none;border-radius:0 3px 3px 0}
#stats .stat .stat-icon{left:12px;top:13px;width:22px;height:22px;font-size:20px;font-weight:600}
#stats .stat span.stat-label{font-size:11px;padding-left:28px;min-height:34px;line-height:1.35;color:#c7d5e5}
#stats .stat strong{font-size:32px;text-align:left;margin:6px 0 0 3px;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
#stats .stat .stat-arrow{right:9px;bottom:10px;color:#9ab1c7}
#stats .stat:hover,.workforce-grid .stat:hover,.exec-kpis .stat:hover{transform:translateY(-2px);border-color:var(--accent);background:#213951}
.stat[data-updated="true"]{animation:platinumUpdate 1.2s ease-out}
@keyframes platinumUpdate{0%{box-shadow:0 0 0 2px #e6c788bb,0 0 26px #e6c78845}100%{box-shadow:0 4px 12px #0002}}
.v61-overview-body{grid-template-columns:minmax(94px,.75fr) minmax(0,1fr);gap:16px;min-height:136px}
.v61-donut #v60Rate{width:min(100%,142px);background:radial-gradient(circle,#112337 0 60%,transparent 61%),conic-gradient(#53d8a7 var(--v61-rate,0%),#42566e var(--v61-rate,0%));border:1px solid #8194a8;box-shadow:none;font-size:15px;padding:16px;color:#f1f7ff}
.v61-dashboard .v60-bars>div{grid-template-columns:minmax(67px,1fr) minmax(20px,.75fr) 26px;gap:6px;font-size:11px}
.v61-dashboard .v60-bars progress,.platinum-branch-meter{accent-color:#59d0af;height:7px}
.v61-dashboard .note{font-size:11px;line-height:1.45;color:#a7b8ca;margin-top:10px}
.v61-dashboard .v60-list{max-height:210px;overflow:auto;gap:4px}
.v61-dashboard .v60-row{padding:9px 8px;min-height:47px;line-height:1.35;font-size:12px;letter-spacing:.005em;font-weight:650;background:transparent;border-bottom:1px solid #2e4155;border-radius:7px;color:#e6eef8;box-shadow:none}
.v61-dashboard .v60-row small{font-size:11px;color:#a9bdcf;margin-top:5px}
.v61-dashboard .v60-row:hover{background:#213950}
.v60-row[data-new="true"]{animation:platinumActivity 1.4s ease-out;border-left:3px solid #50d5a9}
@keyframes platinumActivity{from{background:#1c655244}to{background:transparent}}
.platinum-branch-meter{width:100%;margin:7px 0 1px;display:block}
#v60Trend{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;align-items:end;max-height:none;overflow:visible;padding-top:6px;min-height:113px}
#v60Trend .platinum-hour{display:flex;flex-direction:column;align-items:center;gap:5px;min-width:0;justify-content:flex-end;position:relative}
.platinum-hour-track{height:90px;min-height:90px;width:100%;max-width:13px;background:#26394a;border-radius:5px;display:flex;align-items:end;overflow:hidden}
.platinum-hour-fill{height:var(--level);min-height:0;width:100%;background:linear-gradient(0deg,#168e80,#6ae5b9);border-radius:4px;transition:height .25s ease}
.platinum-hour-label{font-size:9px;color:#9fb4c8;white-space:nowrap;line-height:1.2;min-height:11px}
#v60Trend>p{grid-column:1/-1}
.platinum-break-clock{display:block;font-size:12px;color:#e0c490;font-variant-numeric:tabular-nums;margin-top:7px;font-weight:650}
.v61-quick-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.v61-quick-grid a,.v61-quick-grid button{min-height:50px;font-size:11px;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px;padding:9px;background:#152a3e;border-color:#36536a;box-shadow:none;text-align:left}
.v61-quick-grid .v61-icon{width:18px;height:18px;flex-basis:18px}
.workforce-panel{padding:16px}.workforce-panel h2{font-size:16px}.workforce-grid .stat{min-height:76px;padding:12px}.workforce-grid .stat strong{font-size:24px}
.exec-heading,.detail-head{padding:16px 18px;border:0;background:#14283c;border-radius:10px;box-shadow:none}
.exec-heading h2,.detail-head h2{font-size:19px}.exec-filters{gap:14px}
.exec-kpis{gap:8px;grid-template-columns:repeat(auto-fit,minmax(105px,1fr))}.exec-kpis .stat{min-height:76px;padding:9px}.exec-kpis .stat strong{font-size:23px}
.exec-kpis .stat[aria-pressed=true]{border-color:#dfbe85;background:#293747}
#executive .exec-register{max-height:560px;margin-bottom:20px}.section-head{margin-top:18px}
.scroll{border:1px solid #32485f;border-radius:9px}table{font-size:13px}
th{background:#172d43;color:#c1d0e2;font-size:11px;letter-spacing:.025em;padding:11px 10px}
td{padding:12px 10px;color:#dce6f2;border-color:#2a4055}tbody tr:nth-child(2n) td{background:#14273a55}tbody tr:hover td{background:#233c53}
.employee-link,.branch-link,.metric-link{color:#e7c98f}.status-pill{padding:5px 8px;border-radius:6px}
input,select,textarea,button{border-radius:8px}input,select,textarea{background:#0a1828;border-color:#3c5269;color:#eff4fa}
.primary,.exec-actions button,#refresh{background:#e9c88b;color:#132235;border:1px solid #e9c88b;box-shadow:none;font-weight:700}
#platinumFleet{padding:16px;min-width:0}
#app:has(#executive[hidden]) #platinumFleet{display:none}
.platinum-fleet-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
.platinum-fleet-head h2{font-size:16px;margin:0}.platinum-fleet-head p{font-size:12px;color:#aebfd2;margin:5px 0 0}
#platinumFleetRows{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;max-height:204px;overflow:auto}
.platinum-fleet-row{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:10px;background:#14283b;border:1px solid #344a60;border-radius:8px;min-width:0}
.platinum-fleet-row strong{font-size:12px;overflow-wrap:anywhere}.platinum-fleet-row small{color:#aebed0;font-size:11px;line-height:1.35}.platinum-fleet-row[data-health="RECENT_HEARTBEAT"] small{color:#74dfb9}.platinum-fleet-row[data-health="STALE_HEARTBEAT"] small{color:#f0c78d}
#enterpriseV7 .v7-metric{background:#14283b;color:#eef4fb;border-color:#3a536d;box-shadow:none}#enterpriseV7 .v7-metric span{color:#bccde0}
#platinumFleet .note{margin-bottom:0;color:#aabed1}
#app[data-snapshot="stale"] .v60-panel{border-color:#805f40}
@media(max-width:1350px){#app{grid-template-columns:206px minmax(0,1fr);gap:15px}#stats{grid-template-columns:repeat(4,minmax(0,1fr))}#stats .stat{min-height:94px}.v61-dashboard{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:1200px){#app{grid-template-columns:182px minmax(0,1fr)}#hqNavigation button,#hqNavigation a{font-size:12px;padding:9px 7px}.v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}.v61-dashboard .v60-panel:nth-child(n),#app:has(#branches:not([hidden])) .v61-dashboard .v60-panel:nth-child(4){grid-column:auto;grid-row:auto}.v61-dashboard .v60-panel{padding:14px}}
@media(max-width:900px){main{padding:14px 12px 30px}header{position:static}#app{display:block}#app>*{margin-bottom:14px}#hqNavigation{position:static;padding:8px;gap:5px;min-height:0}#hqNavigation button,#hqNavigation a{min-height:35px;width:auto}#stats .stat{min-height:88px}.v61-dashboard{gap:12px}.card{padding:14px}}
@media(max-width:650px){header{padding:10px 12px}.brand img{width:92px}.v60-brand-name strong{font-size:16px}.brand small{font-size:10px}#hqClock{font-size:16px}#app>.top{display:block}.v60-top-actions{justify-content:flex-start;margin-top:9px}.top h1{font-size:23px}#stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.v61-dashboard,#app:has(#branches:not([hidden])) .v61-dashboard{grid-template-columns:1fr}.v61-dashboard .v60-panel{min-height:0}.workforce-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.platinum-fleet-head{align-items:flex-start}.platinum-fleet-head button{flex-shrink:0}.login.card{padding:0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
}
@media print{#platinumFleet{display:none!important}}

/* Executive Diamond: screen-only visual refinement. */
@media screen {
:root{--platinum-bg:#0a1422;--platinum-surface:#132236;--platinum-border:#34475c;--platinum-gold:#e4c99b}
body{background:radial-gradient(ellipse at 80% 0,#29445c55,transparent 48%),var(--platinum-bg)}
header{background:linear-gradient(110deg,#101f31,#0b1726);box-shadow:0 5px 22px #0003}
#hqNavigation{background:linear-gradient(160deg,#17283b,#101c2c);border-radius:12px}
#hqNavigation button.active,#hqNavigation button.active:hover{background:linear-gradient(110deg,#f0dbb4,#d4b27b);color:#142235}
.card,.executive,.v60-panel,.workforce-panel,#platinumFleet{background:linear-gradient(145deg,#1b2d41,#122033 80%);border-color:#34475c;box-shadow:inset 0 1px 0 #ffffff0c,0 8px 24px #0003}
#stats .stat,.workforce-grid .stat,.exec-kpis .stat{background:linear-gradient(145deg,#24384c,#152437 75%);box-shadow:inset 0 1px 0 #ffffff15,0 5px 12px #0003}
#stats .stat strong{color:#f4f7fb;font-weight:700}
#stats .stat span.stat-label{color:#d1dce8}
#stats .stat:hover,.workforce-grid .stat:hover,.exec-kpis .stat:hover{background:linear-gradient(145deg,#30485f,#1a2d42)}
.v61-dashboard .v60-panel h2{color:#f0f4f9;font-weight:650}
.v61-dashboard .v60-row{transition:background .18s ease}
.v61-dashboard .v60-row img{border-radius:50%;object-fit:cover;box-shadow:0 0 0 1px #d4b27b88}
.platinum-hour-fill{background:linear-gradient(0deg,#268e80,#8cdec6)}
.platinum-fleet-row{background:linear-gradient(145deg,#20364a,#152538)}
.primary,.exec-actions button,#refresh{background:linear-gradient(110deg,#f0dbb4,#d4b27b);color:#142235;border-color:#e4c99b}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #f0dbb4;outline-offset:3px}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
}
`;
