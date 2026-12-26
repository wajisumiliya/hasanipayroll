# Hasani HQ Enrollment V6.1 — Ultimate Executive Windows companion

Portable 64-bit Windows GUI application using the approved Royal Gold artwork. It offers a separate, confirmed fixed official Hasani production portal and a staging HTTPS origin validator. Both open the default browser. The staging input still blocks production origins. Login, directory, and PIN/NFC enrollment remain in the V5.0 server console. It does not collect or store passwords, employee credentials, card UIDs or biometric templates. Browser session/auth is managed by the existing server. It is not a standalone biometric engine.

## Staging only
Use a separately deployed staging service and isolated database with synthetic employees. Known production hosts are blocked, but host validation cannot establish database isolation or certify the site's trustworthiness. Verify the staging service and its DB configuration independently. Enter only the HTTPS origin (no path, query, credentials, or port). The console must be deployed and enabled in staging; a successful browser launch does not establish service availability. Do not enter live payroll secrets in acceptance.

The optional NFC reader check enumerates Windows PC/SC smart-card readers, not card UIDs. A reader being present does not prove contactless NFC compatibility or security. Face and fingerprint matching engines are still pending, and no attendance records are submitted by this EXE.

## Build (Linux GNU binutils with PE linker support)
Requires gcc, as, ld with i386pep support, nm, Python 3, Pillow, and Inter or DejaVu fonts.
From the repository root:
```
gcc -O2 -Wall -Wextra attendance-windows/endpoint_test.c -o /tmp/hasani-endpoint-test
/tmp/hasani-endpoint-test
python3 attendance-windows/art.py
python3 attendance-windows/build.py
```
The output is attendance-windows/Hasani-HQ-Enrollment-V6.1-Windows.exe. Use Windows x64 for runtime testing; no Windows signing certificate was supplied.

## Staging setup checklist
1. Configure a separate Render or other HTTPS staging service from the V5.0/V5.1 draft branch. Confirm the DB and authentication accounts are test-only; do not copy production biometric data, actual employee PINs or production credentials.
2. On the isolated database only, review and apply backend/scripts/attendance-credentials-v5.sql under an authorized role and verify effective grants; do not grant end users direct access. Keep new methods off in production.
3. Configure an independent random 32-byte hex ATTENDANCE_CREDENTIALS_V5_SECRET and ATTENDANCE_CREDENTIALS_V5_ENABLED=1 for staging only. Do not expose secrets in shell output/public logs. Preserve the existing staging auth configuration.
4. Open the companion, enter the verified staging HTTPS origin, and confirm the exact URL. Use a staging administrator to select a synthetic active employee. Test PIN enrollment, optional pre-read test NFC UID, verify, five failed-attempt lockout, duplicate card rejection, branch restriction and revocation.
5. Use the V5.0 APK's separate local PIN/NFC acceptance screen on Android hardware. It does not yet synchronize with staging; next milestone is registered-device proof and server-backed verification. Never treat the test screen as an actual payroll punch.
6. No production merge/migration until explicit approval and completed hardware, security and end-to-end acceptance.
