# Hasani Payroll Corporate Email V1.0 — controlled rollout

## Scope and safety posture

This is a separate, additive corporate email module. It does not change payroll computations, release schedules, attendance punches, existing inbox/push messages, account roles, or the Android attendance projects. The UI uses the existing authenticated Neon API session. Only full payroll administrators (not branch users, employees, reviewer accounts or scoped administrators) can use it.

The Cloudflare adapter uses HTTPS rather than SMTP. The sender is fixed to **Hasani Group Payroll <payroll@hasanione.com>**. All sends individually verify the destination against the account's Email Routing destination list; no local flag can bypass verification. The Workers Free plan only supports verified destinations; no paid plan is requested or assumed. The sender address is outbound-only; changing it does not provision an inbox or a reply-to route. Confirm delivery using the administrator pilot before wider rollout.

Official documentation:
- https://developers.cloudflare.com/email-service/
- https://developers.cloudflare.com/email-service/api/send-emails/rest-api/
- https://developers.cloudflare.com/api/email-sending/methods/send/
- https://developers.cloudflare.com/api/email-routing/addresses/methods/list/

The code has no default live credentials, performs no automatic database migration, and does not contact Cloudflare in the default configuration.

## Preferred provider for Hasani: Brevo (administrator confirmation)

Use the already established Brevo account. Its free plan includes 300 message sends per day (unused quota does not roll over), subject to account status and transactional service limits. Brevo authenticates the company sending domain/sender, not each employee inbox. The administrator confirms the employee address against internal HR records; no employee verification link is sent and this is not proof of mailbox ownership.

The API uses `POST https://api.brevo.com/v3/smtp/email`, one recipient per request, the existing Hasani Group Payroll sender, and the existing personalized HTML/text templates. A 201 with a message ID is recorded as queued, not delivered. No contact uploads, marketing campaigns, or OTP routing changes are included. Free-plan provider branding or delivery behavior may differ; check the received pilot email. No paid upgrade is requested.

- https://developers.brevo.com/docs/send-a-transactional-email
- https://developers.brevo.com/reference/send-transac-email
- https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan

**Brevo cutover (not executed by the PR):**

1. Confirm the existing Brevo account has transactional sending enabled and that `hasanione.com` and `payroll@hasanione.com` are authorized. Preserve DNS and other mail providers. Use a private Brevo API key, not the SMTP password or client-side credential.
2. Stop corporate sending and staging; reconcile previous queued/unknown records and cancel any approved/retry rows before provider switch. Never replay already accepted or ambiguous rows. Approvals from another provider are blocked by the new provider's worker.
3. Set the following server-side environment values only after approved code deployment. Existing Cloudflare settings may remain for rollback. No additional database migration is needed beyond the existing corporate email schema.

| Variable | Initial value |
|---|---|
| EMAIL_PROVIDER | brevo |
| BREVO_API_KEY | Secret, enter only in the backend environment |
| EMAIL_TEST_RECIPIENT | Authorized administrator inbox |
| EMAIL_ENABLED | false |
| EMAIL_TEST_MODE | true |
| EMAIL_BULK_ENABLED | false |
| EMAIL_EVENT_STAGING | false |

4. Keep existing password reset/OTP configuration unchanged. Once the setup is reviewed and explicitly enabled, run one connectivity test in test mode. Check the administrator inbox and Brevo transactional logs. Then separately approve an employee pilot, with the employee address confirmed using the existing confirmation action. Confirm preferences, access and payroll release safeguards; do not activate mass sending without approval.
5. Monitor account quota and provider activity. The provider may queue excess transactional messages or refuse them. Do not count acceptance as delivery or assume an unlimited plan. Existing admin confirmation and provider-specific approval controls are shared with the optional SMTP2GO adapter below.

## Alternative provider: SMTP2GO (administrator confirmation)

SMTP2GO's free plan publishes limits of 200 messages per day and 1,000 per month. Verify the company sending domain in SMTP2GO; employee destinations do not need to click a provider verification link. Payroll administrator confirmation is an internal record check, not proof of mailbox ownership. Only send necessary, authorized transactional alerts to employee addresses independently validated against HR records. Do not use this feature for unsolicited mail. Review the provider's current limits and policies before switching; no paid plan or automatic upgrade is required by this integration.

- https://www.smtp2go.com/pricing/
- https://support.smtp2go.com/hc/en-gb/articles/223087047-Verified-Senders
- https://developers.smtp2go.com/reference/send-an-email

**Cutover checklist (not executed by this PR):**

1. Create a free SMTP2GO account, complete the administrator's account checks, and verify the sending domain `hasanione.com` using only the exact DNS records supplied by SMTP2GO. Preserve all existing DNS, MX, website, and other mail provider records. Do not use unverified sender spoofing.
2. Create an API key limited to sending email. Disable tracking, automatic BCC, archiving and provider footers where configurable. Keep the key solely in the private backend environment; never paste it into code, the repository, or client UI.
3. Maintain the existing private email schema. No additional migration is needed: administrator confirmations and revocations are appended to the existing audit table, tied to the exact employee ID and normalized address (hashed), with the existing authenticated administrator identity and timestamp.
4. Stop sending and event staging. Reconcile any old queued/unknown records manually and cancel old approved/retry notifications before changing providers. Never resend ambiguous or already accepted records. The SMTP2GO worker blocks old approvals made before the switch. Do not switch back while SMTP2GO approvals are pending.
5. Set the following environment configuration only after approved deployment. Initially keep sending off. The existing OTP code path is unchanged; SMTP2GO cannot be used for password-reset OTPs by this module.

| Variable | Initial value |
|---|---|
| EMAIL_PROVIDER | smtp2go |
| SMTP2GO_API_KEY | Secret generated in SMTP2GO |
| EMAIL_TEST_RECIPIENT | Authorized administrator inbox |
| EMAIL_ENABLED | false |
| EMAIL_TEST_MODE | true |
| EMAIL_BULK_ENABLED | false |
| EMAIL_EVENT_STAGING | false |
| EMAIL_OTP_ENABLED | false (keep separate OTP configuration intact) |

6. In Email Centre → Recipients, find an employee, verify the current unique email in HR records and click Confirm. This records the administrator decision without sending any link. Revoke at any time; changed addresses require new confirmation. Existing preferences and approval requirements still apply. Both approval and the worker recheck the current address and confirmation.
7. After explicit approval, enable sending with test mode still enabled, draft and approve one connectivity test to the configured administrator. SMTP2GO acceptance is displayed as queued, never delivered. Check the administrator inbox and provider activity, not just HTTP success. Provider 5xx, malformed replies and connection failures are ambiguous; do not silently retry.
8. After a successful administrative pilot and separate employee pilot authorization, disable test mode and approve individual notifications. Monitor the free-plan daily/monthly quota; limit categories and planned batches. This integration does not enforce an independent quota counter or guarantee provider delivery.

Cloudflare behavior, templates, employee details, permission checks, queue policies, and existing opt-in preferences remain in place. SMTP2GO mode never calls the Cloudflare destination verification API. The sender branding and original template logo are unchanged.

## Phase sequence

1. Confirm Cloudflare zone **Active**. Review current DNS export and Render custom-domain configuration. Onboard hasanione.com for Email Sending, without changing existing website records or buying an upgrade.
2. Review the draft PR and all CI results. Rehearse on an isolated copy of the database. Confirm schema roles, grants, indexes, no public access and rollback.
3. Apply `backend/migrations/20261230_corporate_email_v1.sql` only after approval and a verified backup. It creates four private tables, not any payroll or employee data changes. It does not change existing triggers. The settings row records an event start time; historical notifications are not automatically imported.
4. Use Cloudflare's dashboard to add and verify a single destination (the administrator's email). The API token should be scoped to the specific account, with Email Sending: Edit and destination-address read permission. Do not share tokens, use DNS-wide/global keys, or enter a token into a browser frontend.
5. Configure server-side Render environment with the values below **after the approved deployment**. Keep `EMAIL_ENABLED=false` and `EMAIL_TEST_MODE=true`.
6. Open Payroll → Email Centre. Verify status, select the test template, preview, and create a draft. No network sending is done by creating drafts.
7. Explicitly approve test activation. Set `EMAIL_ENABLED=true` while holding `EMAIL_TEST_MODE=true`; approve exactly the test draft and wait for the queue worker. Confirm the status in Cloudflare and the administrator inbox.
8. Review employee email data and opt-in preferences in the Email Centre. Employee email changes remain in the existing employee profile (no duplicate identity field). Confirm addresses in Cloudflare; the UI can read verification, never locally mark addresses verified. Shared employee addresses are blocked. Verify employee ID / email correspondence and approval scope.
9. Rehearse real payroll releases and notification staging, then obtain separate approval before `EMAIL_TEST_MODE=false` and any wider employee pilot. Keep bulk approval and OTP off until separately tested. A rollout requires verified employee destinations; if a destination cannot be verified, skip it, do not upgrade automatically.
10. Verify production payroll, attendance, authentication, inbox and push flow, worker health, notification records, and audit history.

## Render variables (proposed, not set by the PR)

| Variable | Initial setting | Notes |
|---|---|---|
| EMAIL_PROVIDER | cloudflare | Explicit cutover from legacy notification SMTP worker. Do not set until planned; without it existing behavior is preserved. |
| EMAIL_ENABLED | false | Emergency stop; must be exactly true to send. |
| EMAIL_TEST_MODE | true | Default true unless explicitly set false. Pilot may only target the configured test address. |
| EMAIL_TEST_RECIPIENT | administrator's verified address | Never enter an employee's address for a generic test. |
| EMAIL_BULK_ENABLED | false | Allows one approval at a time; true permits up to 100 selected drafts. |
| EMAIL_EVENT_STAGING | false | Enables staging new supported inbox events as drafts, never auto-approval. |
| EMAIL_OTP_ENABLED | false | Separate switch for password recovery; requires enabled live mode and verified destination. Otherwise existing recovery providers unchanged. |
| CLOUDFLARE_ACCOUNT_ID | account ID | 32 hex characters. |
| CLOUDFLARE_EMAIL_API_TOKEN | restricted token | Secret server-side only. |

The caller cannot override the sender, provider endpoint, HTML content, or recipient via a request. Test and staff notices use the configured administrator address. No salary amounts, attachments, or arbitrary message bodies are copied into queued emails. At delivery, the employee name, employee ID, branch and validated payroll period (when present) are resolved for the same eligible and verified recipient. No name or personal context is stored as message content in the queue, audit or provider metadata. Existing notification source bodies are never sent. Secure links point at the authenticated payroll portal.

## Template presentation

The templates and admin preview use the existing Hasani Books logo artwork (`assets/hasani_books_logo_card.jpg`). Delivered HTML uses a responsive table layout, a fixed HTTPS logo URL on the established payroll frontend, descriptive alternative text, and a fixed authenticated portal link. Some email clients block remote images until a recipient allows them. Plain-text delivery remains available. Test messages and OTP messages have no portal call-to-action; OTP code formatting remains separate. For employee notifications, the worker resolves the current name, ID and branch only after eligibility and recipient checks. Released payroll event months come from the validated source record; manually entered references are never placed in email content. The admin preview can show the first selected employee or a queued record; it is a current preview, not a historical delivery receipt. Test/management emails have an administrator greeting and no employee details. No employee-specific information is included in remote image URLs.

## Templates and actual event coverage

Fourteen categories are implemented: payslip, salary payment, late attendance, missing punch, excess break, leave approval/rejection, overtime approval, employee registration, password recovery, payroll amendment, management report, device offline alert, announcement.

- Automatic **draft staging** consumes the existing notification outbox for released payslips / increments (valid publication record required), existing exact leave / OT approval/rejection titles, general announcements, and explicitly typed matching events when emitted by the existing system. New stages require enabled employee preferences.
- Categories without confirmed existing event producers are **manual drafts** requiring admin confirmation and source-event reference (salary payment, attendance exceptions, registration, management reports, device alerts). Do not claim those events are automatically observed. No change to attendance or payroll event semantics is attempted. Management/device drafts only target the configured verified management recipient; they do not include report data.
- Password recovery uses the existing OTP route only when its separate flag is explicitly enabled; no code enters the queue, no pilot redirect, and no new fallback on Cloudflare rejection. Do not enable before verifying recipient coverage and rehearsing recovery.
- Individual or selected recipients can create manual drafts. Branch filtering and search are available in the directory. Duplicate source-event IDs and published employee/month are uniquely deduped; manual drafts use category + employee + admin reference. Each is created, reviewed, then approved. Scheduling supports up to 30 days ahead.

## Queue and failure handling

Each recipient receives one message; no CC/BCC lists, credentials, or salary details. Preference, current registered address, employee active status, source publication, and Cloudflare verification are checked again before sending. Claims use row locks and a short lease. Rate-limit responses with explicit rejection are retried (maximum 5 attempts). Timeout, interrupted in-flight claims, provider errors without definitive response, and missing outcome data become unknown; never automatically resend. Reconcile unknown outcomes against Cloudflare dashboard manually.

Provider delivered is the provider's delivered response, not proof of reading. Provider queued is not confirmed delivery. No webhook/polling lifecycle reconciliation is implemented in V1; don't count queued as delivered. The administrator may cancel draft/approved/retry rows, not in-flight messages.

For an existing source notification, the corporate worker atomically reserves the legacy delivery record just before sending, preventing replay when reverting providers. Do not run parallel legacy SMTP and corporate workers during rollout; verify all instances have the intended environment before activating. The legacy reservation remains if an outcome is uncertain, to avoid sending twice.

## Stop / rollback

Set `EMAIL_ENABLED=false` then `EMAIL_EVENT_STAGING=false` and `EMAIL_OTP_ENABLED=false` to stop the new worker and preserve queued records. A request already submitted to Cloudflare cannot be recalled. Do not revert to legacy SMTP blindly; reconcile reservations/unknown statuses first. Revert the application via approved Git/Render rollback if needed, leave private tables intact for audit, and do not delete or reopen recipient records en masse. Never restore a full production DB just to revert an additive email migration.

## Tests and production approval

Run `node --test test/corporate-email.test.js` inside backend (zero external dependencies or real emails). Backend CI also runs `corporate-email-postgres.test.js` with the existing isolated PostgreSQL bootstrap service; it refuses a non-local database. Run existing backend CI and Flutter web CI before merge. Perform the visual check and actual single-recipient pilot after approval; mocked delivery is not physical receipt proof.
