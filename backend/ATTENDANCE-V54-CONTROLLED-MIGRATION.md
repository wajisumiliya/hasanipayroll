# V5.4 — Controlled database migration and enrollment
## Current production state and limits
V5.3 is deployed (PR #253); new attendance is disabled. V5.4 preparation is not permission to merge, apply schema changes, activate flags, create real credentials or authorize real devices. No employee records are exported. No secrets, connection strings, PINs or card identifiers should be pasted in chat or GitHub.
The existing four private-table definitions are preserved, bundled in a single manual PostgreSQL transaction. Migration is **fresh-install only**: any existing or partial object stops it. Nothing modifies existing payroll tables, authentication, branch ACLs, roster rules, HED2073 pilot, data or payroll calculations. Use the exact existing backend effective role as owner. No automatic grant or privilege escalation.

## Stage A — stop until production recovery and permissions are verified
1. Authorized administrator identifies the production Neon project, branch, database and actual effective role used by Hasani Payroll on Render (do not disclose connection string). Confirm env flags `ATTENDANCE_CREDENTIALS_V5_ENABLED`, `ATTENDANCE_ENROLLMENT_V54_ENABLED`, `ATTENDANCE_PAYROLL_V53_ENABLED` are unset or 0 and method list empty. Existing HED2073 pilot configuration is untouched.
2. Verify a current recoverable backup/restore point of the same production branch, including schema, data, roles/permissions and application compatibility. Obtain backup timestamp, reference, retention and a successful recovery rehearsal to an isolated branch/database (not production). If policy permits, a secure DBA-managed logical dump and test restore is another option. Merely seeing the service health/database connected or pg_dump listing is not recovery verification. Record actual successful restore evidence; do not export payroll data to chat or GitHub. Confirm restoration security, restricted access and deletion/retention of synthetic or sensitive copies.
3. Run the read-only catalog preflight as the verified effective backend role, using secure PostgreSQL connection configuration (e.g. PGSERVICE=hasani-payroll-verified; keep passwords out of command line/history). Review role membership, schema access and ownership against the authorized DBA/service role allowlist. The SQL reports role names, schema permissions, required tables/columns, existing attendance unique constraint and privileges, and refuses partial migrations. If anything is absent, broader than approved or uncertain, stop. Never automatically grant privileges or create a replacement app_private schema.

From repository root, with psql installed and securely configured:
```bash
psql -X -v expected_database='<verified database>' -v expected_role='<verified backend role>' -f backend/scripts/attendance-v54-preflight.sql
```
PowerShell users may use the same one-line command after setting PGSERVICE locally. The placeholders must be replaced with exact verified values. Do not copy a production credential into a command or share it. The Neon SQL editor does not support psql backslash metacommands; an authorized DBA can use the equivalent SQL in a controlled transaction instead. The tool requires read-only preflight and human backup/role review regardless of execution method.

## Stage B — separately approved manual DDL
Only after A is confirmed, review and merge V5.4 code separately (no flag changes). Obtain explicit approval for the migration itself. Recheck backup freshness, target and gates immediately before running. The approval literal and recovery reference are operator safeguards, **not a verification of the backup by SQL**. Set a verified recovery-point reference; do not use dummy values.
```bash
psql -X -v expected_database='<verified database>' -v expected_role='<verified backend role>' -v approval='V54-MIGRATION-APPROVED' -v backup_ref='<verified recovery reference>' -f backend/scripts/attendance-v54-migrate.sql
```
A single transaction with lock/statement timeouts and advisory lock creates the four named private tables. It fails closed and rolls back on wrong target, missing privileges or required schema, existing objects, unexpected table ownership/default grants, SQL error or concurrent migration. No startup migration or CI path runs it on production. Do not retry an uncertain outcome: inspect catalog state and reconcile through the DBA. Do not run older separate V5.0/V5.3 scripts after this combined migration.
Verify immediately:
```bash
psql -X -v expected_database='<verified database>' -v expected_role='<verified backend role>' -f backend/scripts/attendance-v54-verify.sql
```
For a fresh migration all four counts should be zero. Verify no unintended effective access (owners' role membership and provider/admin roles require separate review), compare existing payroll record and schema checks using DBA-approved aggregates or recovery-copy checks, and recheck health and disabled endpoints. Leave tables in place and flags off if any failure is uncertain; do not DROP tables or restore over production without separately approved DBA recovery.

## Stage C — enrollment only (separate approval)
- Generate independently protected 32-byte hex `ATTENDANCE_CREDENTIALS_V5_SECRET` in Render if not already provisioned; never rotate an existing live key without planning credential/terminal invalidation.
- Set `ATTENDANCE_CREDENTIALS_V5_ENABLED=1` for the existing administrator-only credential console. Set `ATTENDANCE_ENROLLMENT_V54_ENABLED=1` only after V5.4 is deployed and enrollment is separately approved. This second gate specifically allows authorized terminal provisioning/revocation and QR issue/revoke **without enabling production punches**. Ensure `ATTENDANCE_PAYROLL_V53_ENABLED=0` and `ATTENDANCE_PAYROLL_V53_METHODS` empty.
- Existing unrestricted payroll admin signs into /attendance-enrollment-v5, selects approved employee and branch, records unique non-obvious PIN and optionally NFC card / QR. Do not bulk enroll 186 employees until one-employee acceptance succeeds. Treat QR and NFC UID as copyable identifiers; PIN mandatory. Terminal token shown once, valid for 30 days; enter privately on managed devices.
- Confirm admin verification returns acceptanceOnly/payrollSaved=false and branch scope protections. Confirm live device-status and punch endpoints still return 503 disabled, with no employee attendance changed. Face/external thumb SDK remain unavailable; no raw biometric collection.

## Stage D — separately approved real attendance pilot
Only after enrollment acceptance, physical device tests, roster and reconciliation review, and separate activation approval: enable PIN first, one approved employee and one authorized device. Keep NFC and QR progressively gated. Do not enable face or external fingerprints via unverified client claims. Emergency stop: set `ATTENDANCE_PAYROLL_V53_ENABLED=0` and empty methods; do not delete saved attendance or restore production indiscriminately.

## Test scope
The GitHub Actions V5.4 migration workflow uses only disposable PostgreSQL 16 service and synthetic records, performs dump/restore rehearsal, read-only preflight, wrong-target/unprivileged/approval/ACL failure tests, atomic migration and post-verification, duplicate guard and schema/data fingerprints. This does not verify production backup or permissions. Node tests check the separate enrollment-only switch, unauthorized enrollment and refusal to write punches. No real flags or database credentials are used.
