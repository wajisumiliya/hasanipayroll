# HED2073 attendance live-write pilot V1.7

Disabled unless ATTENDANCE_PILOT_ENABLED=1. No migration or new tables.
The existing server mount installAttendancePilot(app, { authenticate, pool, challengeSecret: ACCESS_TOKEN_SECRET }) is unchanged.

On the personal Samsung, keep the existing device link and Render public key.
- ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY = public key copied from the app.
- ATTENDANCE_PILOT_ENABLED = 1 (set 0 to disable).

The Android key gates signing on strong enrolled biometrics; Android does not identify a specific finger. Do not use a shared device. This is a pinned public key pilot, not remote hardware attestation.

V1.7 reports canCreateRow=true for an eligible empty day. A signed MAIN IN during 05:00–13:00 MYT, with active HED2073 and active canonical branch, creates today's Present row and stores actual server time. It is unsubmitted. The database unique employee/date constraint prevents overwriting, including when a simultaneous admin write wins. Existing records from another branch, submitted records or special-day status remain protected. Status/challenge never insert. No new rows from break/OUT. MAIN OUT 14:00–midnight; breaks require active MAIN and ordered IN then OUT without overlap. Evening maps to overtime_in/out as in current payroll.

Raw times only: payroll admin must review status (including holidays, roster or leave), recalculate work/break/OT totals and submit through existing workflow before payroll processing. V1.7 does not approve leave, OT, salary, submission or calculate payroll. No local test records uploaded.

The V1.7 APK is required for an empty day; install over V1.6 using the same APK signer. An unauthenticated status request remains 401 and returns X-Hasani-Attendance-Pilot: 1.7 to confirm release, not authenticated readiness.

Tests: node --test backend/test/attendance-pilot.test.mjs in payroll repository, or node --test attendance-pilot.test.mjs here. Mock/unit tests, not a production punch.
