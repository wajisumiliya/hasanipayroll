# V6.6 Flexible Workforce — controlled HED2073 pilot

This release builds on V6.5.2. It remains restricted to the pinned HED2073
device/branch; AS608 lab integration and production multi-employee switches
are unchanged. The Android biometric verifies the registered device owner,
not which thumb/person touched it.

## Configuration and operator flow

- Configure each person's actual roster shift start/end and daily break_minutes.
  Examples: 09:00–17:30 / 60 min = 450 min net; 09:00–18:00 / 90 min =
  450 min net; 09:00–21:00 / 90 min = 630 min net. These are examples, not
  defaults based on nationality. The existing branch fallback remains required
  when a roster is positively absent; its durations are provisional only.
- Choose MAIN for attendance arrival or departure, BREAK for either start or
  return. The server selects the exact permitted action and issues a signed,
  bound, short-lived queue grant. The terminal displays that action before scan.
  No online guessing/fallback is available in this version.
- Breaks are assigned to the next unoccupied payroll pair, independent of clock
  bands: MORNING, AFTERNOON, EVENING. They display as BREAK 1, 2, 3. No unused
  break is filled. A fourth break is captured only as pending review, never
  an invented payroll field, if the existing flexible review ledger is ready.
- Existing MAIN IN/OUT windows (05:00 and 14:00 respectively), 30-second
  duplicate rule, protected day restrictions, no overwrite, same-day normal
  upload limits, authentication, signed proof and receipt transaction remain.
  Open/missing/overlapping breaks or inconsistent legacy slot order require
  review rather than silently rewriting history. No overnight auto-classification.
- Actual gross and net hours are informational from recorded timestamps;
  planned net is roster span less configured allowance. No fixed deduction,
  rounding, wage calculation, or approved-payroll policy is changed.

## Safe release order

1. Verify all CI runs, including Android 35 unsigned build and existing payroll
   and AS608 protocol tests. Approve the merge only after review.
2. Deploy backend first. The feature is disabled by default:
   ATTENDANCE_PILOT_INTENT_V66_ENABLED=1 is required in addition to existing
   pilot, queue and device configuration. Fourth-break pending review also
   requires the existing V6.5.1 flag and verified ledger constraints.
   No new database migration or permissions are introduced.
3. Sign the CI artifact using Sign-V66.cmd and the original local keystore.
   Preserve package and signature. Do not uninstall the existing app.
4. Verify on HED2073 only: arrival, two or three arbitrarily-timed break
   start/returns, final MAIN OUT, duplicate refusal and pending review.
   Confirm the exact payroll fields against actual capture times.
5. Keep shared multi-employee posting disabled until hardware acceptance and
   separate approval. To disable V6.6, unset its flag; outstanding local
   captures are retained and committed receipts remain recoverable (do not
   clear app data). Old clients retain their existing behavior.

