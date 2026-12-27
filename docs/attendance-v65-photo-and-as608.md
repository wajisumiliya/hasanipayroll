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

## Android reader lab implementation (second V6.5 development step)

The administrator's External reader mode now opens a non-exported AS608 Reader
Lab. It deliberately leaves production enrollment and payroll integration
disabled. The transport supports a single CP2102-style USB UART presenting
VID 10C4 / PID EA60 and one bulk IN/OUT interface. It uses the documented
Silicon Labs AN571 interface requests (57600 baud, 8N1, no flow control).
Other adapters, nondefault baud/address, password-protected sensors and
unsupported index formats fail closed; physical support is not yet verified.

Use a dedicated new lab reader, not a populated production reader. Confirm
seller-approved wiring, power voltage/current and UART logic before connecting.
In the Android administrator console: sign in, choose External reader, open
AS608 reader lab, grant USB permission, and tap Check AS608 connection again.
The read-only probe verifies a bounded EF01 response checksum, capacity and
stored count. The lab supports two synthetic employees (TEST-001/002), each
right MAIN and left BREAK, using the final four slots only. Never use an actual
employee ID. Enroll only with the test volunteer's explicit consent: two
impressions of the same thumb with full release between them. The driver
searches for duplicates, checks the complete slot bitmap against the count
before and immediately before the single STORE, verifies post-store inventory,
and never overwrites a reported occupied slot or automatically retries a
possibly successful STORE. Rejecting a write does not delete existing data.
The test template stays on the reader; only its synthetic label is kept in
memory. If the screen is paused, re-probed, disconnected, or encounters an
error, labels are discarded; pre-existing template slots remain unmapped and
cannot become identities. Complete enrollment and matching tests in one
supervised lab session. Template removal requires a separately approved,
reader-specific cleanup plan. The lab does not implement delete or clear.

Identification uses fresh finger release, capture, feature conversion and
1:N local search. Only a slot enrolled and confirmed in the current lab
session can display a synthetic identity; no match or unknown slot is never
accepted. Distinct test employees have independent monotonic 30-second
cooldowns, including both thumbs of the same person. A test capture never
calls any server, creates a payroll record, or purports to have synchronized.
Timing displayed includes finger placement; actual hardware latency has not
been measured. There is no production multi-employee queue, employee-photo
binding, credential migration or new flag activation in this change.

Protocol references: Silicon Labs AN571 (CP210x Virtual COM Port Interface)
https://www.silabs.com/documents/public/application-notes/AN571.pdf ;
common EF01 optical module protocol reference
https://3v3.com.ua/data/files/JM-101-OPTICAL-FINGERPRINT-MODULE-USER-MANUAL-V1.8A.PDF .
AS608 variants must be qualified against their delivered vendor documentation.
305 JVM assertions against a simulated reader cover exact frames, invalid
responses, cancellation, duplicate fingers, occupied slots, changed inventory,
uncertain STORE, unmapped matches and independent per-employee cooldown.
Android CI must compile the app; no actual sensor is attached here.
