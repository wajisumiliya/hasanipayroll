# Hasani Smart Attendance V4.0 — Final Production Edition
Release candidate, not a production approval. Baseline: main 5d92396a4ae997d8c3c96d3e7d8325957eb59f (V3.3 / PR #249).

## Audit and release scope
- Preserve the approved navy/gold clock-and-fingerprint terminal, original logo, success photo/name, admin flow and HQ premium dashboard with KPI drill-down, branch comparison, shift/break monitoring, timelines, exceptions, reconciliation and reports.
- Existing server-validated HED2073 personal Android enrollment, device proof, limited capability, branch permissions, raw attendance, authentication, payroll calculations and schema are unchanged. VersionCode 20, versionName 4.0, package com.hasani.attendance.test. The prior V3.3 fallback is provisional 720 elapsed minutes from actual MAIN IN, 90 total break minutes, 630 nominal net, only for the authenticated pilot branch; assigned roster takes priority, never infer a closing time or fabricate punches.
- Baseline backend CI run 51035907405 counted 317 passes and 3 failures (two causes): forced disposal of birthday fixture DB can terminate closing pool connections; stale JOIN eligibility assertion conflicts with existing unit tests and pending-versus-comparison policy. Use normal fixture cleanup and verify eligibility before, after and following correction. Nothing is skipped or loosened. Payroll runtime unchanged. First V4.0 CI run 51314849853 verified both original fixes pass, but other fixture failures exposed forced cleanup in admin-read-queries and concurrent role creation across disposable databases. Use normal cleanup and serialize CI test files sharing the PostgreSQL cluster; no tests removed.
- Automated test evidence is not production or hardware acceptance. Phase 2 external enrollment is directory/USB inspection preparation, not a scanner SDK, biometric matching or branch-wide enrollment.

## Automated gates
On the exact reviewed commit: backend full CI including disposable PostgreSQL integrations; admin browser CI; security CI; Flutter Android CI; dedicated terminal Java punch/presentation/enrollment and API 35 compile. Review logs and require all applicable checks green. Existing test skips need documented reasons. Confirm no changed payroll runtime, app permissions, auth or schema. Compare release artifact SHA256 to CI file; sign on trusted workstation with the original signer and compare previous APK certificate. Archive commit, version, artifact hashes and signer fingerprint (not keys/passwords). Do not merge or deploy without owner approval.

## Physical end-to-end acceptance (all pending until executed)
Use Samsung S24 Ultra with only HED2073's fingerprint enrolled. Install signed upgrade over current app, never uninstall. For destructive/negative cases use an isolated staging fixture, not a live employee record. The Dec 20 time bypass expired: do not simulate time or add false payroll punches in production. For actual working-day acceptance obtain permission and use actual timestamps, only on open working-day record. Record expected vs observed, UTC/MYT date, device/commit, pass/fail, reviewer, redacted screenshots. No fingerprint templates, passwords, or tokens in evidence.

| ID | Action | Expected |
|---|---|---|
| A01 | Verify signed APK, upgrade and relaunch | Same package and certificate; version 4.0 code 20; existing registration, local history and settings intact |
| A02 | Admin login; choose current active branch and HED2073 | Existing unrestricted administrator checks; unauthorized/scoped roles denied; no other local employee enrolled |
| A03 | Actual first biometric scan 05:00–before 13:00 MYT | MAIN IN saved once to check_in; confirmation with real name/photo if present, HH:MM; return to clock |
| A04 | Morning break start and return, before noon | Actual morning_in and morning_out saved once; HQ On break shows employee, ID/branch, start and duration; clears after return |
| A05 | Afternoon break start and return, noon–before 16:00 | Actual afternoon_in and afternoon_out saved once; KPI employee detail, payroll row and timeline agree |
| A06 | Evening break start and return, 16:00 onward | Actual overtime_in and overtime_out (existing evening field names); no fabricated punches |
| A07 | Actual final scan after 14:00 and assigned shift end or eligible fallback threshold | check_out recorded once; completed state; raw fields retained. An open break is returned before departure. Do not force every break if not taken |
| A08 | Staging duplicate, replay, canceled fingerprint, wrong employee/branch, missing or locked row, expired proof and paused device | No unauthorized update; duplicate/cooldown handled; no false success; resume only via audited admin action |
| A09 | Staging loss of internet before and during save; restore | No local phantom punch; refresh server status before retrying uncertain request; exactly one committed event |
| A10 | Staging roster absent, then assign real roster | Fallback guide 12h elapsed/90m breaks, actual net computed from raw punches; later roster supersedes guide; no raw rewrite or automatic pay |
| A11 | HQ login, each KPI and branch figure, filter/search, shift comparison, break and timeline view | Real data scoped to authorized access; employee detail totals reconcile; unavailable data not shown as zero |
| A12 | HQ exception, correction, device pause/resume | Audit reason recorded; submitted rows and existing raw times protected; no unauthorized write |
| A13 | Existing reconciliation, Excel/PDF exports, normal payroll review | Report filters/date/source rows agree, existing gross/net/OT unchanged on fixed baseline, no automatic approval/payment |
| A14 | Android rotation, restart, screen size, offline recovery, local biometric failure and accessibility | UI remains approved, valid registered device only; no loss of actual saved records |

Server and payroll cross-check: authorized reviewer compares all eight raw columns (check_in, morning_in, morning_out, afternoon_in, afternoon_out, overtime_in, overtime_out, check_out), employee ID, canonical branch, date, submitted status and audit evidence; never overwrite or normalize raw punches for testing. Check actual break duration, warnings and roster reconciliation. Payroll reviewer validates salary against pre-release fixed baseline.

## 12-device rollout (conditional)
1. Existing personal Samsung pilot is a pre-rollout gate, not one of the 12 shared tablets. Complete A01–A14 and obtain IT and payroll sign-off.
2. Procure/borrow one candidate tablet and one external reader only. Verify Android API compatibility, USB OTG/power, vendor SDK license and supported 1:N identity matching; built-in Android biometric cannot identify different enrolled individuals. Confirm branch roster, network, security controls, identity enrollment and revocation, template protection/retention/deletion and vendor reliability. Design and implement a separately reviewed shared-terminal trust model, using branch-bound device credentials and per-employee identity proof. This capability is not supplied by V4.0. Do not buy remaining hardware or enable live multi-employee writes until this gate passes.
3. After separate shared-terminal acceptance, one selected branch tablet (1 of 12), authorized enrollment, independent punch vs payroll reconciliation and admin sign-off over a full payroll review cycle.
4. Expand to two additional devices (3 of 12 cumulative) only after zero unresolved identity, lost or duplicate punch, branch-scope and payroll discrepancy blockers.
5. Roll out remaining nine (12 of 12 total), in approved branch waves; confirm exact branch-to-device allocation and inventory before procurement. Each device has named custodian, approved asset ID, version/checksum, power/connection test, enrollment audit, signed attendance acceptance, support contact and approved fallback procedure.
6. Monitor HQ exceptions, reconnect behavior, device status and raw payroll consistency daily; keep existing attendance procedure until accepted. Stop wave on mismatches, unauthorized writes or outage. Pause affected pilot via audited HQ control or disable pilot feature flag; preserve data and registration, use approved manual procedure, investigate with IT/payroll. Avoid uninstall/downgrade; if rollback is necessary, review server rollback and build a same-signer higher-version corrective APK. No database restore or payroll edits without authorized review.

## Sign-off
IT: ______  Payroll/HQ: ______  Branch owner: ______  Release owner: ______
CI links / commit: ______  Signed APK SHA256 / signer: ______
Physical acceptance evidence: ______  Shared-device readiness: ______
Approval to merge: ______  Deployment verification: ______
