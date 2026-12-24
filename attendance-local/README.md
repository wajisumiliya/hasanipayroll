# Hasani HQ Local V5.2 — test-only edition

No staging account, Render, or live payroll database is required. This is a separate synthetic test lab. Do not enter real employee records, real PINs or real access cards.

1. Launch `Hasani-HQ-Local-V5.2-Windows.exe` on Windows. Keep its console open. A local browser opens. If Windows requests a firewall exception, allow only on a trusted private network; do not expose port 8766 to the Internet.
2. Select TEST-001 (or create another TEST- employee), choose a new non-obvious 6–8 digit test PIN, optionally enter a dedicated test NFC card UID, and save. A PIN is mandatory for both methods.
3. Connect the Android device and PC to the same trusted Wi-Fi. Install the V5.2 APK signed using the original signing key. In the APK open Setup / Management → credential testing → Connect to local PC testing lab.
4. Copy the PC connection URL, certificate fingerprint, and temporary token into the Android test screen privately. The certificate and token change whenever the PC process restarts. If the detected IP is the wrong Wi-Fi adapter, restart the EXE with `--ip 192.168.x.x` using the actual private PC IPv4 address.
5. Enter the TEST employee ID and test PIN, then choose MAIN or BREAK to test state transitions. For NFC+PIN, scan a dedicated test card on a compatible Android device and register its UID on the PC first. A new test employee can punch immediately after another; the 30-second protection applies per employee.
6. See the test timeline in the browser. Close the PC console when finished. Synthetic records persist in `%LOCALAPPDATA%\HasaniAttendanceLabV52\test-only.sqlite3`.

No live payroll save is performed by the local lab. Face is readiness only; true external fingerprint recognition remains pending hardware/SDK. Windows and Android physical device verification is still required. The existing production pilot remains separate.

Developer: decode the existing terminal logo into logo.webp, install cryptography and run `python -m unittest -v test_lab.py` followed by `python local_hq.py --self-test`.

## V5.3 live payroll access
The Windows build adds an explicit link to the authenticated production payroll enrollment console. The test database and LAN test endpoint are unchanged, and no local credentials are synchronized to payroll. The live console is available only after the V5.3 deployment and activation gates are approved. See backend/ATTENDANCE-V53-ROLLOUT.md.
