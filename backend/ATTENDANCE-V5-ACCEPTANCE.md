# Hasani Smart Attendance V5.0 — acceptance only

Stacked on V4.4 draft. The production HED2073 cryptographic fingerprint flow and payroll tables are not modified.

## What's implemented
- Windows PC browser-based central credential console at /attendance-enrollment-v5. Existing unrestricted admin auth and live active branch/employee directory. PIN enrollment, optional NFC UID association, verify, revoke; no payroll writes. NFC UID is clonable and must never independently authorize a punch.
- Android APK: existing Royal Gold fingerprint pilot plus separate device acceptance screen. Temporary local PIN setup/lockout, NFC reader-mode pairing + PIN verification, front camera capability check. All temporary credential data cleared on pause/exit; no employee identity assertions or new payroll writes.
- External dual-thumb enrollment and face recognition remain gated. No camera images, biometric templates or matching engine are present. No production biometric enrollment is claimed.
- PIN acceptance uses per-record random salt, scrypt with server-keyed prehash; keyed NFC digest; branch check, global duplicate-card rejection, transactional five-attempt temporary lockout, existing authentication and scoped admin restrictions. No PIN or UID in response/logging. Secret must be protected. Credential migration is isolated and manually applied to a staging DB only.

## Staging gate
Do not set the enable flag or apply SQL on production without sign-off. On an isolated staging DB apply backend/scripts/attendance-credentials-v5.sql using an authorized DB administrator. Restrict app_private schema and table to backend role, verify effective grants. Generate a random independent 32-byte hex server secret and set ATTENDANCE_CREDENTIALS_V5_SECRET; set ATTENDANCE_CREDENTIALS_V5_ENABLED=1 only in staging. Open staging /attendance-enrollment-v5 via HTTPS; existing admin login needed. Do not use live employee secrets in acceptance. No device punch endpoint for these methods exists.

## Acceptance
1. Existing fingerprint pilot: sign-in, device key and actual payroll punch remain unchanged.
2. APK: create temporary test PIN; test correct/incorrect PIN, five failed attempts lock for 5 min; pause clears test; pair card if NFC supported; unknown card rejected; paired card + PIN verifies; no payroll changes.
3. PC staging: sign in, browse active branch, enroll test employee with PIN and optionally UID. Verify correct/wrong PIN; five failures lock, duplicate card rejected; wrong branch/scoped user denied; revoke and verify rejection.
4. Test real NFC hardware; PC UID input requires reader or pre-read test UID. Validate card security and choose challenge-response NFC hardware before live use.
5. Face SDK and liveness assessment; privacy review, lawful authorization, retention and deletion; independent test before enabling. No silent camera scanning.
6. Real fingerprint SDK and cross-platform thumb matching pending hardware.
7. Before enabling real payroll paths: separate device provisioning, challenge binding/replay defense, per-employee repeat protection, transactional reuse of payroll attendance policy, security and end-to-end tests, explicit deployment approval.
