# HED2073 attendance live-write pilot

Disabled by default. No migration, no new tables. Review before deployment.
Install module in backend/src/attendance-pilot.js and call
installAttendancePilot(app, { authenticate, pool, challengeSecret: ACCESS_TOKEN_SECRET });
immediately after installEmployeeAttendanceMonthApi. This branch adds the pilot module and tests only. Add the import `import { installAttendancePilot } from './attendance-pilot.js';` to backend/src/server.js and mount as above before deploying. Review both changes before merging.

On the personal Samsung, link the device and use Copy pilot device public key.
Render environment:
- ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY = copied base64 public key (never private).
- ATTENDANCE_PILOT_ENABLED = 1 only after approval; set 0 to disable.
Do not use a shared device. The Android key gates signing on a strong enrolled
biometric, but the OS cannot identify which enrolled finger authenticated.
This is a pinned public key pilot, not remote hardware attestation.

Payroll admin must prepare today's existing normal, unsubmitted attendance row
for HED2073, matching the employee's active branch; do not edit existing punch
times. MAIN IN 05:00–13:00 exclusive, MAIN OUT 14:00–midnight MYT.
Live break IN then OUT requires active MAIN and no overlap.
Evening maps to overtime_in/out per payroll attendance dialog.
The endpoint uses server time, updates only one raw time column and never
overwrites; no calculated work/break/OT totals, payment, submission, or approvals
are automatically changed. The payroll admin must recalculate/review through
existing attendance workflow before payroll processing.
No local test records are uploaded. Never enable for other employees.
Run node --test backend/test/attendance-pilot.test.mjs (repository) or
node --test attendance-pilot.test.mjs (standalone directory).
Mock database tests only; use a controlled test row for end-to-end validation.
