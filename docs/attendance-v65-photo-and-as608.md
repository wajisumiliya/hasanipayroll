# V6.5 — instant punch and photo; AS608 hardware readiness

Scope: HED2073 remains the single built-in Android biometric pilot. The Android
system biometric prompt does not identify which employee touched the phone.
The AS608 external scanner is a distinct future shared-terminal identification
path. Existing payroll rules, flags, 30-second repeat guard, V6.3 encrypted
pending store, receipt ledger and 10-second foreground sync stay unchanged.

## Photo preload
The new no-store read-only pilot endpoint requires a valid administrator-
registered device bearer, current branch and HQ policy, enabled V6.3 queue
gate, and fresh HMAC-signed capture grant bound to that exact token, key and
MYT day. It can return only HED2073's current name and bounded payroll photo.
This explicitly extends scoped terminal photo access before a punch; ordinary
receipt-only photo retrieval remains unchanged. Do not distribute terminal tokens.
No employee selector, attendance update or new DB migration is introduced.
The decoded photo is cached in memory for up to 120 seconds, refreshed after 60
seconds while a capture grant is ready; cleared on background, token change,
sign-out, expiration and denial. It is displayed only after the biometric
punch proof is durably captured or a live save confirmed. Missing payroll
photos remain unavailable. Network fetching and image decoding never run on
the biometric or capture worker. First punch without a warmed photo is not
blocked, and may receive its photo while the pending card is visible.

## AS608 hardware gate
AS608 variants have different capacities and electrical requirements. Use the
actual seller's pinout and approved voltage/interface; never guess cable colors,
use PC RS-232 voltage, or connect an unverified 5 V logic adapter. Many variants
use TTL UART at 57600 baud. A compatible USB-to-TTL adapter (or vendor-supported
USB connection), suitable power and physically protected wiring are needed.
The included Windows read-only probe uses the EF01 protocol at 57600, reads
system parameters and template count, verifies packet checksums and does not
capture an image, retrieve a template, enroll, erase, reset or change password.
Run only against the confirmed AS608 COM port. If the module rejects the reads,
obtain its vendor documentation; do not guess password or send write commands.
Probe code has not been exercised against delivered hardware.

A shared fingerprint pipeline requires confirmed capacity (two templates per
employee plus reserved slots), one-to-many matching and exact slot/employee/
branch/hand mappings, admin-authorized enrollment, protected transport and
terminal key, independent per-employee queues, replay-resistant server grants,
and per-employee 30-second duplicate protection. AS608 UART responses are not
cryptographic identity attestations; exposed serial wiring can be spoofed, so
validate physical tamper protections and trust boundaries before production.
Do not repurpose the HED2073 grant or single-employee ledger for shared
fingerprints. No AS608 punch, enrollment or payroll writes are enabled here.

## Validation
Run existing Android and backend tests, confirm CI APK versionCode 33 and
versionName 6.5, inspect photo on test employee after local durable capture, and
measure latency on physical device. No main merge without approval.
