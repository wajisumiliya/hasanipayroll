# Hasani Smart Attendance V7.0 — Enterprise acceptance release

This release consolidates the Sapphire Executive terminal (V6.6.2), V6.6.3 verified
payroll status refresh, and existing V6.6 flexible workforce rules. It adds
operational HQ visibility and an isolated physical AS608 acceptance workflow.
It is not an approval to enable production multi-employee fingerprint posting.

## What is implemented

- Existing roster-based gross/net, actual break durations, decimal-safe working
  hours guidance, daily reconciliation, branch monitoring, audit, Excel/print reports,
  employee photos, security and payroll calculations remain intact.
- HQ / Attendance HQ / Enterprise fleet: existing unrestricted active payroll
  administrator authorization protects the new read-only endpoint. It reports
  the HED2073 status heartbeat, registration validity (not online status), today's
  committed pilot receipts, pending-review receipts, and rollout gates by active
  branch. Missing optional tables and unuploaded local events are unknown,
  never invented as zero. No new database objects or migrations.
- V7 dual-thumb classifier uses the existing V6.6 explicit-intent rules:
  RIGHT = MAIN, LEFT = BREAK, sequential break pairs and review-only fourth break.
  It is a pure function with no HTTP route or production activation.
- AS608 Reader Lab: after an authorized administrator explicitly enrolls two
  consenting synthetic test employees' right and left thumbs, start automatic
  1:N test scanning. Lifting the finger is required between scans. The lab
  classifies synthetic punches, checks 30-second protection per test employee,
  and records a bounded 128-event encrypted atomic local journal with a separate
  Android Keystore key. A second synthetic employee may immediately scan.
  No template bytes, actual employee identifier, production token, or payroll
  proof is written to the journal. No network sync from this test lab.
  Use Reset synthetic journal only when explicitly approved by the operator.
  Session enrollment labels are cleared if the reader changes or app is paused;
  sensor test templates remain. Follow controlled sensor test-template handling.

## Acceptance before production enrollment

1. Review all CI and approve the source PR. Back up current production data
   before any later migration (none is needed for this release).
2. Use original signing key with Sign-V70.cmd. APK package/signature unchanged.
   Do not uninstall or clear data from the existing HED2073 Android application.
3. Verify V6.6.3 status refresh and existing HED2073 actual payroll posting.
4. Verify AS608 physical wiring, compatible USB serial transport and power
   against actual module documentation; test probe/disconnect and sensor identity.
5. On a supervised isolated reader, use synthetic labels only. Right/left scans
   of both volunteers must match independently. Verify duplicate rejection, ordered
   pair sequence, bounded queue, restart, explicit reset and failure handling.
   Repeat mismatch, held finger, USB removal, corrupted journal and timeout tests.
6. Assess reader trust, enrollment identity and revocation, protected template
   lifecycle, reliable device authentication and spoof/replay resistance. AS608
   serial match results alone are not a trusted server authentication credential.
7. Design and approve a new server-side reader-bound enrollment and signed
   multi-employee queue protocol, compare payroll data and rehearse against an
   isolated database. No production multi-employee flag or upload path is added by V7.
8. After hardware and end-to-end acceptance, separately approve live posting and
   a gradual twelve-device rollout. This release provides only one monitored
   production fingerprint pilot, not twelve verified online terminals.

Remote OTA deployment, external alert delivery, production employee enrollment,
production multi-employee encrypted offline sync and a separate employee
self-service app remain follow-up work. The prior local durable single-pilot queue,
HQ alerts while open, renewal safeguards and reports are preserved.
