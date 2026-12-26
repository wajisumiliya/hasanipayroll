# Hasani Smart Attendance V6.0 Enterprise Ultra — design candidate

Based on the approved Image 6 midnight-navy/champagne-gold master theme, with the five related interface concepts. This is a presentation-only candidate; production merge and rollout require approval.

| Interface | Implementation |
| --- | --- |
| HQ dashboard | Compact sidebar, eight existing clickable KPI cards, current snapshot punch activity, attendance rates and time-of-day counts, branch comparison and current breaks |
| Tablet kiosk | Navy/gold styling, original logo, large gold clock with seconds, clear fingerprint tap target, verified green success card; same HED2073-only pilot and existing confirmation flow |
| Employee registration | Branch/employee directory, selected identity, method cards showing actual availability, existing PIN/NFC save and verification, QR issue/revoke controls |
| Employee profile | Existing drill-down dialog with branch, shift, recorded net/break durations, compliance and recorded punch timeline |
| Branch monitoring | Same branch-level drill-downs and filters, cohesive dark dashboard styling |
| Terminal management | Separate enrollment-console view, authorized device cards, true expiry/revocation counts, branch search and filters; existing authorize/revoke/token handling |

No mock employee portraits, fabricated real-time data, or simulated biometric success is shipped. The HQ API does not provide profile photos, terminal heartbeat/sync telemetry or remote-control endpoints; the design deliberately omits these unverified claims/actions. It does not integrate the unmerged V5.6 renewal experiment: 30-day authorization remains manual. Face and external dual-thumb enrollment still require validated hardware/SDK integrations. The separate staging-only Windows enrollment launcher is not changed.

No database migration, backend attendance policy, API authorization, credential verification, payroll calculation or Render flags changed. No signing key/package ID or Android preferences changed. Android version code moves from 27 to 28 for the candidate and existing release workflow builds an unsigned APK.

## Verification

- Existing HQ tests and new V6 presentation tests: run from the backend directory using `node --test test/attendance-hq-ui.test.mjs test/attendance-v60-enrollment-ui.test.mjs`.
- The dedicated PR-only browser workflow runs against a localhost synthetic fixture; screenshots contain fictional employee records. The browser script does not access real payroll or external endpoints and flags unexpected API mutation requests.
- Android PR workflow compiles and runs existing presentation and punch-policy assertions. Local environment lacks Android SDK/JDK compiler; unsigned artifact must pass CI and real-device testing before signing or release.
- The workspace Chromium binary was unavailable; actual browser validation and screenshot review are pending the PR workflow. No production deployment or merge performed.
