V1.9.1 Samsung pilot: after admin login the active directory is searched for HED2073, the assigned branch and employee are selected automatically, and only HED2073 is shown. Built-in biometric registration uses the same V1.9 server and existing device key. The version is visible on the clock screen.

Hasani Smart Attendance V1.9 — HED2073 personal Samsung pilot

Install the signed APK over V1.8 (same package and certificate); do not uninstall.
1. Keep only HED2073's biometrics enrolled on the Samsung S24 Ultra.
2. Setup / Management > ADMIN LOGIN. Use existing unrestricted payroll admin credentials.
3. Select the employee's active branch, then HED2073. Register fingerprint.
4. Confirm the personal-device notice and verify using Android's biometric prompt.
5. On success the server returns a limited 30-day device registration credential. The admin session is discarded and the app returns to the clock.
6. MAIN and BREAK actions require an individual strong biometric signature and a server challenge. Confirm saved time before leaving. No employee login and no offline punch fallback.
7. Review the saved raw times in existing payroll. MAIN IN 05:00–13:00; MAIN OUT 14:00–midnight; breaks require active MAIN attendance and correct order.

Existing HED2073 Android Keystore key and Render ATTENDANCE_PILOT_DEVICE_PUBLIC_KEY are reused. If the key differs, select HED2073 in admin setup, copy the public key and update that Render setting, then retry. A changed biometric enrollment can invalidate the key; administrator must arrange re-registration and update the pinned key. Admin registration expires after 30 days; register again if needed. Disable pilot or rotate the pinned key on Render to invalidate device access. No fingerprint images/templates or admin/employee passwords stored. Android cannot distinguish multiple enrolled fingerprints; do not use this pilot on a shared terminal.

Backend uses existing payroll attendance rows and existing pilot feature flag. No schema changes. Existing V1.7 employee-authenticated endpoint remains compatible; the V1.9 app uses device-specific endpoints only. The V1.9 device card is restricted to today's record. Local test history from older APKs remains in app storage, not uploaded. The backend records raw times, not payroll approval or salary calculation.

Build: use Android API 35, ECJ 3.38.0 and Android build tools 35. build.sh requires existing signing keystore and password environment variables. Signing private key not included. Automated mocked backend/punch tests are not a live payroll punch or Samsung physical test.

V1.9.2: one-day live acceptance test on 20 December 2026 MYT only, for registered HED2073 device. MAIN IN and OUT time restrictions bypassed for this date; existing active branch, unsubmitted, special-day, duplicate and biometric proof protections remain. Do MAIN IN, MORNING IN/OUT, AFTERNOON IN/OUT, EVENING IN/OUT, MAIN OUT. MAIN OUT requires all six break punches in this test. The real unsubmitted payroll row receives server timestamps; review/correct or remove test entries in payroll before processing salary. Normal time windows return on 21 December 2026. No changes to the employee registration credential. After confirmed saved punch, display actual payroll name and stored Neon employee photo if available, then return to clock after five seconds. Photo is not persisted by this app. If unavailable, only name/ID and message appear.

V2.0 — Smart Hybrid single-button pilot (HED2073):
- First valid morning scan records MAIN IN automatically; normal 05:00–13:00 window remains. Existing one-day test exception expires as previously specified.
- Terminal fetches fresh server smart plan, auto-selects exactly one eligible punch, asks for confirmation when multiple actions are possible. A currently open break is recommended; suggested break bands (before noon, noon–16:00, after 16:00) are not configured break schedules. Existing assigned roster shift end, when available, helps suggest MAIN OUT. No invented missing punches.
- Smart challenge and transactional punch validate a 30-second repeat-scan cooldown. Every actual action remains signed biometrically, timestamped by server, and written once to the existing unsubmitted payroll record.
- Name/photo and minute-only punch time appear after success. Voice announcement uses installed Android TTS; no external service or biometric image transmission. Returns to clock after 5 seconds.
- Administrator setup, existing device key, registration and database protections unchanged. Dedicated branch-wide device support, per-employee break schedule configuration and external admin notifications are not yet implemented. Physical Samsung testing still required.

V2.1 — Shift guidance and break timer
- Reads daily assignment first, then the payroll monthly weekly roster. Shows assigned shift and configured total daily break allowance, if available. No invented defaults.
- Break usage includes current open break; remaining/exceeded time updates each second on the clock screen using the latest server snapshot and monotonic elapsed time. Status refreshes every minute. Missing, inconsistent or overlapping breaks are shown for review.
- Late arrival, early departure, missing MAIN punches and potential extra time are advisory only. No automatic pay, OT approval, changes to existing time windows or generated missing punches. Overnight and non-working rosters are flagged for review rather than guessed.
- Connection loss prevents saving a punch; retry when online. Secure offline queue and remote HQ alerts are not included in this release.
- Install over V2.0 without uninstalling. Existing package, signer, local history, pilot key and credential remain unchanged. Live Samsung validation is still required.

V2.2 — HQ Attendance Control Centre
Open https://hasaniworkhub.onrender.com/attendance-hq on a desktop or through Setup / Management > HQ Attendance Control Centre in the Android app. Sign in with an unrestricted active payroll administrator. No passwords or tokens are stored in the browser; sign out after use. Dashboard reads today's Malaysian time, active branches/employees and actual attendance/rosters. No punch does not automatically mean absent, and no unknown shift is guessed. Alerts refresh each minute while the page is open; no remote push notification.
Device management is limited to the existing HED2073 pinned device. First use: select Device > Initialize isolated audit and device controls. This explicitly creates two isolated app_private tables (no existing payroll table schema changes); requires database owner permissions. Pause/resume requires a reason and audit. A paused device cannot send live punches, including earlier app versions, and registration/key persist. Last seen is an authenticated status request, not proof of physical fingerprint or network online state.
Corrections fill a missing raw punch on today's existing active-branch unsubmitted ordinary working-day record only. Existing times, submitted records, previously calculated totals, approved OT and special days are protected. Reason, confirmation and audit are mandatory; raw time and audit write are atomic. Review and recalculate via existing payroll editor before submission. Missing rows, previous dates and other cases use current payroll editor. No automatic approval, pay calculation, attendance insertion, offline queue or multi-employee fingerprint support.
Backend installation script: backend-pilot/install-hq.ps1 (on V2.1 source clone only; review git diff before commit). Production route has no new external dependencies. Existing package/signing key and employee registration preserved when installed over V2.1; no uninstall. Unit tests exercise authorization, status, correction guards, transaction rollback and pause policy; first signed-in production use still requires verification.

V3.0 — Luxury Corporate Edition (frontend only)
This standalone project was imported from the previously delivered V2.2 source archive.
The existing payroll Android/Flutter project and all backend sources are unchanged.
- Navy/gold raised panels, original logo, live MYT clock, responsive two-column
  landscape and stacked narrow layouts. Existing administrator setup retained.
- All eight punch controls, chronological actual recorded punch timeline, shift and
  break allowance, warnings and countdown. A button is enabled only when a fresh
  authenticated server smart plan includes the action. Tapping explicitly selects
  that operation, fetches a new smart plan, and then uses the existing biometric
  signed challenge/punch flow with smart=true. The general smart scan still
  auto-selects a unique eligible action or prompts to confirm several choices.
- Payroll status verified is not a physical scanner connection indicator. Name and
  photo remain visible only briefly after confirmed punch, never persisted. No
  branch name is fabricated: the existing device status does not return one.
- This is still the registered HED2073 PERSONAL Android pilot, NOT a shared
  terminal/multi-employee or external USB fingerprint integration. Chromebook
  hardware compatibility has not been established.
- Install over V2.2 using the original signing key. Package name, keystore alias,
  preference keys and backend API unchanged; versionCode 16, versionName 3.0.
- Build using build.sh and existing signing configuration; never commit passwords,
  signing keys, APKs, device tokens or generated build output.
- Local presentation and PunchRules tests can run using plain javac:
  mkdir -p build/test
  javac -d build/test src/com/hasani/attendance/test/{PunchRules,TerminalPresentation}.java test/{PunchRulesTest,TerminalPresentationTest}.java
  java -cp build/test com.hasani.attendance.test.PunchRulesTest
  java -cp build/test com.hasani.attendance.test.TerminalPresentationTest
- Android SDK build and physical Samsung validation are required before release.
  Do not record live test punches simply to verify appearance.
The tracked base64 logo decodes to the original V2.2 WebP byte-for-byte during
build; this allows review and transfer through text-only repository tooling.

V3.1 — Instant Auto Punch Edition
- Employee idle screen: MYT clock and one fingerprint button, no manual punch
  selection, cards, or timeline. Long-press the clock for existing administrator
  setup; unregistered devices show an administrator registration button.
- Requires new backend automatic challenge support before installing. Selects
  MAIN IN first, returns from an open break, then MAIN OUT at assigned shift end;
  between punches uses existing MYT bands (before 12:00, 12:00–16:00, after
  16:00). Existing payroll labels: break IN starts, break OUT ends. Missing
  roster, completed time band, ambiguous open breaks and early departure need
  admin review; never fabricate a missing punch. Existing lock, time window,
  signed challenge and duplicate protections (30 seconds) remain in force.
- One challenge request, then fingerprint signature and immediate server save.
  Show confirmed name/photo if available and exact saved server time for 2.5s.
  Schedule non-blocking status refresh after 10 seconds while foreground.
  Network or save failure is not a success; no offline punch or raw fingerprint
  storage. HQ refresh cadence is independent of terminal refresh.
- HED2073 personal device only; no multi-employee fingerprint identification.
- Version 3.1 (17). Sign locally using the permanent attendance certificate
  used on V3.0. Never upload signing secrets. If currently installed APK has
  a different signer, coordinate migration before uninstalling.

V3.2 — Dual-phase enrollment readiness
- Phase 1 remains the sole active attendance mode. Admin login defaults to
  Android built-in HED2073 pilot; that account is the only local enrollment
  target, with active employee/branch and same-branch checks plus original
  server-side authorization and challenge proof. No punch changes.
- Phase 2 is an admin-only preparation mode. Select branch, search and select
  active payroll employees. This reads the existing admin directory only.
  Directory results at the existing 500-record cap are explicitly flagged.
  USB host inspection reports VID/PID without requesting USB permissions,
  collecting fingerprints, reading hardware serials or retaining new data.
  An attached USB device is NOT evidence of a fingerprint-compatible reader.
  No external enrollment or automatic mode switch is enabled. Returning to
  the clock always uses the existing personal HED2073 pilot.
- Activation prerequisites: identify the actual device model and USB IDs,
  confirm Android/OTG and vendor SDK licensing, secure enrollment and 1:N
  matching support, and validate spoof/liveness resistance where available.
  Design the shared-terminal device authentication and server enrollment/
  revocation/audit authorization against the SDK's trust model before adding
  production writes. Define biometric template protection, retention and
  deletion with the organization; never use the built-in Android biometric
  prompt to assert the identity of a different payroll employee. No external
  templates, device tokens or private signing keys in the repository.
- VersionCode 18; versionName 3.2. Same existing app package, persistent
  preferences, signing key, pilot device key and unchanged backend.

V3.3 — Flexible Attendance (unassigned shifts)
- Backend must deploy first. V3.2 clients can also use this server behavior.
- Approved pilot-only fallback when neither daily nor weekly shift is assigned:
  720 minutes elapsed from actual MAIN IN, 90 minutes provisional total break
  allowance (630 minutes nominal net). Any existing assigned shift wins.
  HED2073's server-authenticated current active branch is the only default scope;
  this follows that employee's branch only after authorized re-registration.
  No other employees or shared terminals are enabled.
- Until departure threshold, a break begins in the existing MYT morning
  (before 12), afternoon (12–16) or evening (16 onward) field. An open break
  returns first, even after threshold. No forced break, truncation, generated
  punches, overwrite, or wage calculation. Existing one pair per named period,
  duplicate cooldown, first-IN and MAIN-OUT windows remain. Repeated breaks
  within one period, early departure, overnight, incomplete/duplicate or
  non-working rosters need administrator review. Actual overbreak is retained.
- Optional Render ATTENDANCE_PILOT_BRANCH_FALLBACKS JSON overrides pilot default.
  Example placeholder (replace BRANCH_ID with canonical ID):
  {"BRANCH_ID":{"durationMinutes":720,"breakAllowanceMinutes":90}}
  Explicit map without matching key disables fallback for that branch; {} disables
  entirely. Optional "*" applies only inside this existing restricted pilot API;
  never bypasses device employee/branch authorization. Alternative fixed-hours
  rule accepts {"start":"08:00","end":"20:00","breaks":{"MORNING":["09:00","12:00"],"AFTERNOON":["12:00","16:00"],"EVENING":["16:00","19:00"]}}.
  Invalid configuration fails closed. No default shift is written.
- Status reports pending actual-punch reconciliation if shift is not assigned;
  actual roster later replaces provisional guidance. HQ existing monthly
  reconciliation uses the original punch columns and freshly loaded rosters.
  Existing payroll calculation, submission and payment require normal HQ review.
- VersionCode 19 / name 3.3, original permanent signing certificate required.

V4.0 — Final Production Edition (release candidate)
- VersionCode 20 / name 4.0; same package, visuals, biometric key, registration,
  punch policy and payroll code. No shared employee biometric mode is enabled.
- CI builds an aligned UNSIGNED artifact. It is not installable. On a trusted
  signing workstation, set BUILD_TOOLS, SIGNING_KEYSTORE and PREVIOUS_SIGNED_APK
  (absolute path of the trusted installed APK), then run:
  bash sign-release.sh /absolute/path/to/Hasani-Smart-Attendance-V4.0-UNSIGNED.apk
  The script verifies package/version, alignment and matching signing certificate
  before publishing the signed APK and SHA256. Passwords are prompted unless
  supplied via existing environment variables. No secrets in source or CI.
- See ../docs/attendance-v4-production-acceptance.md for release gates, physical
  test cases, evidence, phased 12-device rollout and rollback. Approval required
  before merging or deploying; shared USB matching remains a separate gate.

V4.1 — 11.6-inch Tablet Edition (release candidate)
- Adapts at landscape window width >=640dp and height >=360dp. Uses actual
  inset-adjusted width, max 1120dp, two raised navy/gold panels; clock and
  fingerprint side by side, original Hasani logo and compact brand header.
  Phone/portrait retains centered compact layout; overflow scrolls.
- Display clock and confirmation use 24-hour HH:mm. Actual raw server
  timestamps, punch validation, biometric callbacks, employee key and
  payroll/authentication logic remain unchanged.
- Verify visually on actual 11.6-inch device (1366x768 or its scaled dp
  equivalent), rotated phone, display/font scaling, unregistered setup,
  enabled/disabled scan, success card and management. No shared-terminal
  biometric activation or external reader integration.
- VersionCode 21 / versionName 4.1. Sign with the existing certificate only.
  bash sign-release.sh /absolute/path/to/Hasani-Smart-Attendance-V4.1-UNSIGNED.apk

V4.2 Royal Gold Edition — approved landscape terminal
- Native midnight/gold welcome screen and circular fingerprint control for 11.6-inch displays.
- Live MYT clock in 24-hour HH:mm:ss; confirmed punch time uses server-returned seconds.
- Existing authenticated HED2073 automatic punch workflow remains unchanged. Confirmation appears only after matching successful payroll response; photo is taken from that response (or unavailable notice), then cleared on exit/pause. Return after three seconds; deferred refresh remains ten seconds.
- Acceptance on actual tablet: check welcome at 1366x768 and smaller landscape dp, clock tick, long-press clock for management, registration preserved after in-place upgrade, valid MAIN/BREAK action with real photo and timestamp, compare server payroll row, reject a failed or unconfirmed write, verify no employee photo persists after return, and test portrait fallback. Do not roll out until verified with original signing certificate.

V4.4 Dual Thumb Design Preview (versionCode 24)
- Royal Gold welcome shows left BREAK and right MAIN future external-reader roles. These cards are display-only, not fingerprint validation controls.
- Existing automatic Android built-in HED2073 pilot scan, server rules, signer and confirmed-payroll success remain intact. Either enrolled Android biometric may authenticate the pilot, not identify a specific thumb.
- Authenticated external-reader employee selection displays both pending enrollment slots. Existing USB enumeration is diagnostic only. No SDK, biometric templates, production routes or database changes are activated.
- Real dual-thumb recognition requires supported external reader, licensed SDK and physical acceptance. Do not treat this APK as completed hardware integration.
