# Hasani Smart Attendance V6.1 — Ultimate Executive Edition

Presentation upgrade of the approved six designs. The existing Hasani Books logo is reused exactly; new original 3D fingerprint artwork is compressed and embedded in the two existing stylesheets. No additional third-party asset request is needed.

- Administrator login: two-column 3D biometric artwork, midnight navy and glass sign-in panel; existing login requirements remain.
- Executive HQ: icon navigation, compact luminous KPI cards, recorded-presence ring, recorded hourly punch trend, recent punches, branch performance, current breaks and functional quick actions.
- Employee registration studio: selected employee identity and honest credential availability, existing branch filter and enroll/verify/QR/revoke operations.
- Employee profile: actual employee name, ID, branch, shift, duration metrics and recorded punches (no invented photo or payroll values).
- Branch monitoring: branch command heading and live snapshot panels with the existing branch counts and drill-down.
- Terminal management: compact list displaying actual authorization, expiry, ID and revoke controls; authorization validity does not imply online connectivity.

Mockup-only data and features (sample headshots, example locations, illustrative 7-day trend, simulated device presence, and biometric quality percentages) are deliberately not represented as real data. Actual present counts include employees on break, so the present ring depicts recorded presence rather than mutually exclusive status totals. The hourly chart uses existing recorded timestamps, not invented history. Unsupported biometric SDK methods remain clearly marked; auto-renewal must not be shown enabled until its device integration is proven. The existing gated V6.1 server renewal work is separate from this design change.

No database migration, feature flag, authentication or payroll calculation changes are included in this UI implementation. Existing print/export controls remain. Existing browser fixture and unit regressions cover snapshot counts, employee selection, credential controls, terminal status, navigation, logout, mobile overflow, and no mutation requests. The V6.1 browser fixture adds the login screenshot, ring, branch heading and real quick action checks. Keep the PR unmerged until review and CI acceptance.
