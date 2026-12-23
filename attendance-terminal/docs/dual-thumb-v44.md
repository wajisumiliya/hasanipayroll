# V4.4 Dual Thumb — hardware-gated foundation

## Hardware candidate
ZKTeco ZK9500 USB is the budget shortlist; manufacturer Android SDK lists the model.
https://www.zkteco.com.my/Biometrics_Module_SDK/ZKFinger-SDK-for-Android
Android SDK archive is gated by vendor membership. No matching library was received or tested.
Confirm Android 14/15 arm64-v8a support, USB host/OTG with simultaneous charging, capture and 1:N template identification (return unique template ID), licensing for 12 terminals, liveness, supported match threshold and reconnect behavior. Test one reader/tablet before purchasing the remaining 11. No unsupported USB/Windows-only reader substitutes.

## Enrollment and matching acceptance gate
- Authenticated HQ administrator selects an active employee and canonical branch. Two separately labeled templates: RIGHT_THUMB and LEFT_THUMB, with multiple quality-checked captures per vendor instructions. Reject ambiguous or duplicate enrollment (including same finger enrolled to both categories); audit enrollment, update and revocation.
- No raw images written to logs or payroll. Encrypt templates with restricted keys, access and retention; determine lawful basis and employee notice/consent as appropriate before any real enrollment. Branch-scoped gallery only; no public gallery export. Require device authentication and replay protection. Never trust thumb or employee ID supplied by an untrusted client; validate match evidence using approved deployment architecture, trusted matching component and server-side employee/branch/template mapping.
- Only after verified match, pass the resolved thumb and that employee's current attendance row to isolated policy. Right = MAIN only, left = BREAK only; actual time from server, no fabricated punches. Preserve V4.3 automatic classification including shift/departure policies, open-break return, same-employee 30s guard, and no locked/submitted edits. A distinct employee is independent. Revalidate under transaction lock before insert/update; success shown only after committed write.
- Android built-in pilot remains HED2073 only; no existing routes, signers, payroll permissions, live database schema, or APK changed in this foundation.
- Required physical tests: actual 1:N ID for two thumbs, reject wrong/ambiguous/unregistered/revoked template, two employees within 30s, same employee repeat, branch isolation, morning/afternoon/evening break, late MAIN IN and eligible MAIN OUT, unplug/reconnect, concurrent requests, offline fail-closed, device restart and template protection, verified payroll timestamp and photo, latency measurements.
- SDK adapter, secure enrollment storage, authenticated matching/punch endpoints and UI integration are blocked until licensed SDK, selected tablet and pilot reader are available. Do not deploy a mock matcher or widen HED2073 pilot.
