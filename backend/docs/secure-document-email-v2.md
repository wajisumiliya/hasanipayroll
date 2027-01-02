# Hasani Payroll Secure Document Email V2.0

## Scope
Additive server-side delivery for new payslip publication notices and explicitly published EA forms. The existing payroll/attendance calculations, original Flutter PDF downloads, app push/inbox, account and notification workflows remain unchanged. The existing Brevo sender is used, one confirmed employee destination per request. No employee verification links, paid plan or provider switch.

The email payslip is a PDFKit rendering of the same saved monetary components and final five-sen net payment rule. It uses the existing corporate logo but is not a pixel-identical copy of the Flutter print layout. Where approved OT/unpaid time is saved in remarks it is displayed; other attendance-time detail stays available in the portal rather than being inferred. EA uses the original C.P.8A background, field coordinates, and section E1+E2 total, with a separate server PDF renderer. Verify visual alignment and all amounts against the existing in-app PDFs during the pilot.

PDFKit provides AES-256 revision 6 document-open encryption (PDF 1.7 extension level 8). A random owner password is discarded. Malaysian IC: 12 digits without separators; foreign passport: uppercase alphanumeric without spaces/hyphens; legacy foreign passports stored in `new_ic_no` are supported. Ambiguous or invalid data is blocked. IC/passport numbers are predictable, so PDF encryption is not equivalent to portal access control and cannot revoke a downloaded file. A separate random password delivered inside the authenticated portal would be stronger.

## Safety gates
- No runtime migration, no data export or send by default. No bulk activation without separate approval.
- Existing corporate email schema and new private schema must both exist. New queue/audit tables revoke public, anon and authenticated access.
- Only events at or after the migration install timestamp AND explicit UTC start timestamp are eligible. No historical backfill, no EA drafts, no future/scheduled payslips before actual release.
- Employee must be active, have an existing payslip email preference, unique HR email, a matching active employee login, and latest admin confirmation of that exact address. EA uses the same existing payroll-document preference. Resigned/inactive employees are skipped for manual handling; never automatically address former staff.
- Before sending, the exact current published source revision and recipient are rechecked. Changed source, recipient/identity, missing account/preference/confirmation or ambiguous identity blocks delivery. Do not silently send another employee's file.
- Queue stores document references, a recipient binding hash, statuses and provider acceptance ID; never the PDF, identity/password or salary amounts. PDF bytes are generated only in server memory. No file is written to disk by the worker, no public file URL, no CC/BCC, no password in message body, no redirect to pilot inbox.
- One row per employee/month or employee/tax-year. Database claims serialize the rolling quota and lock rows, including concurrent workers. Explicit rate-limit rejection gets bounded retry; accepted/unknown outcomes cannot be replayed. Provider acceptance is **queued**, not proof of mailbox delivery. No provider webhook is included.
- The old Corporate Email Centre plain-notification drafts are a separate manual workflow. Do not approve a plain payslip draft for a release already using document delivery; no duplicate PDF can be staged automatically. App notifications remain independent.
- A conservative rolling 24h document attempt budget defaults to 200; other Brevo mail also consumes the provider quota. The platform does not know all external sends. Review Brevo activity and keep under account limits.
- The new Document delivery tab shows recent records, aggregated status counts and individually confirmed blocked/failed retry. Unknown or queued is not retryable. Changed published documents require manual review; no automatic replacement email.

## Controlled migration and pilot
1. CI must pass including isolated PostgreSQL and independent PDF reader fixture tests. Review the draft PR first. Verify the backup/recovery branch, rehearse `backend/migrations/20270102_secure_document_email.sql` on an isolated DB, check private grants and payroll row counts. Apply in production only with separate explicit approval.
2. Deploy code with `DOCUMENT_EMAIL_ENABLED=false`, `DOCUMENT_EMAIL_BULK_ENABLED=false`. Leave existing corporate email and OTP controls untouched.
3. Confirm one consenting/authorized employee's payroll login email and current HR address; set their existing payslip preference and use the existing administrator-only confirmation. Verify IC/passport is correct through normal HR processes; never share it in chat or logs.
4. After separate activation approval, set server environment values:
   - `EMAIL_PROVIDER=brevo`, existing private `BREVO_API_KEY`
   - `EMAIL_ENABLED=true`, `EMAIL_TEST_MODE=false` (review any existing approved ordinary email queue before switching; this is NOT the generic connectivity test)
   - `DOCUMENT_EMAIL_ENABLED=true`
   - `DOCUMENT_EMAIL_BULK_ENABLED=false`
   - `DOCUMENT_EMAIL_PILOT_EMPLOYEE_ID=<authorized exact employee ID>`
   - `DOCUMENT_EMAIL_PILOT_RECIPIENT=<same employee's confirmed login email>`
   - `DOCUMENT_EMAIL_START_AT=<explicit current UTC ISO timestamp>`
   - `DOCUMENT_EMAIL_DAILY_LIMIT=200`
5. Publish an authorized new payslip/EA form for pilot, check app notification, verify Brevo acceptance and actual receipt. On a current PDF reader test no password, wrong password and correct employee IC/passport, compare actual document, totals and EA section E, inspect delivery/audit, confirm no other recipient and no repeat sends.
6. Only after separate bulk approval, enable `DOCUMENT_EMAIL_BULK_ENABLED=true` and set a deliberate new cutoff for the approved rollout, after reconciling pilot records. The exact same confirmation, preference, account and identity checks still apply; missing or duplicate addresses stay blocked.
7. Emergency stop: `DOCUMENT_EMAIL_ENABLED=false`. In-flight network submissions may already have been accepted. Keep queue/audit, reconcile provider activity, and never blindly replay an unknown send.

This PR does not change the Render environment, apply the database migration, send real emails or modify existing payroll records.


## V2.1 — Administrator review of an updated source
A blocked or definitively failed unsent record may be opened with **Review & retry**. Full administrators receive a private, no-store PDF preview of the current uniquely published and released source. The preview is intentionally not open-password encrypted so the existing in-app PDF viewer can render it; it is never sent to Brevo, and the normal email renderer remains encrypted. The preview controls disable printing and sharing but are not DRM. The confirmation binds the original queue, exact current source revision, recipient and HR profile; changes before confirmation require a new review. Existing recipient, pilot scope, source cutoff, account and identity checks remain. Only the same queue row is updated, with the old and new source references retained in the existing audit table; attempts and rolling quota are not reset. Queued, unknown and in-flight outcomes cannot be reviewed or resent. No migration, provider change, bulk activation or payroll modification is required.


## V2.2 — Distinct employee login accounts
An employee may have several login accounts with different email addresses. The registered HR destination is accepted only if exactly one account claims that address in its username or email (trimmed and case-normalized), and that account is active, belongs to the exact employee, has the employee role, and satisfies the existing username/email consistency checks. Additional different-address accounts do not disqualify that destination. Any second account claiming the address, including an inactive account or one belonging to a different employee, blocks delivery. No account is altered, the notification preference and administrator confirmation remain required, and current ownership is rechecked during review and delivery. This requires no migration or environment changes.
