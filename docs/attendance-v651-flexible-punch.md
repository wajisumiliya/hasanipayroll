# V6.5.1 Flexible Punch (HED2073 pilot only)

Root cause: an unassigned shift with an explicit branch fallback can return no action outside configured break/departure windows. Existing classifier and normal payroll writing rules are unchanged.

The opted-in v6.5.1 Android client receives a signed, queued-only PENDING REVIEW grant for that exact rejection. It uses the existing encrypted atomic single-event store, photo preload, 10-second retry timer and exact acknowledgement. On sync, only the private receipt ledger is written; no payroll attendance fields are changed. The server checks the same active registered branch, signed capture, duplicate interval and exact grant. A review-only grant cannot become a normal payroll challenge. Retry may upload a review-only event for up to seven days if the original registration token is still valid; expired, changed-registration or conflicting proofs remain on the terminal for administrator reconciliation. Ordinary auto-post upload restrictions are unchanged. Other protected or ambiguous cases continue to fail closed.

## Deployment gate
1. Keep ATTENDANCE_PILOT_FLEX_V651_ENABLED unset/0. Existing queue and pilot gates remain mandatory.
2. Test full Android release build and existing regression suites.
3. Back up the production database, then rehearse backend/scripts/attendance-v651-migrate.sql against an isolated database containing the existing V6.3 ledger. Supply psql variables approval=V651-MIGRATION-APPROVED, backup_ref, expected_database and expected_role. Verify receipt row counts, constraints, private ACL and unchanged payroll tables. Never run on production before operator approval.
4. Deploy backend with new gate off. Sign/install the candidate APK with the original signing key. After separate authorization for production migration, run the migration, verify constraints/ACL and enable the new flag only for the existing pinned HED2073 pilot.
5. Test actual out-of-window scan, encrypted persistence through restart, profile, 10-second sync, 30-second duplicate, and all eight ordinary punch actions before any expansion. No AS608 shared employee activation.

## Administrator review
An unrestricted active payroll administrator may GET /api/attendance-pilot/flex-review/pending with existing payroll authorization (oldest 200 pending events; no biometric proof or employee photo returned). Check each raw time against payroll and use the existing authorized manual attendance correction workflow if appropriate. Then POST /api/attendance-pilot/flex-review with JSON grantId and acknowledge=REVIEWED_IN_PAYROLL. This records only acknowledgement; it never modifies attendance or approves pay. Existing proof-based queue reconciliation remains available for unresolved local events. No new HQ web inbox UI is included in this candidate.

Rollback: disable the flag and keep the ledger and encrypted local queue intact; reconcile any pending entries before rolling back backend/client. Do not delete review records or reverse the ledger constraint change while review events exist.
