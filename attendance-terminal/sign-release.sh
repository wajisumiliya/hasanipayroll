#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${BUILD_TOOLS:?Set path to Android build-tools 35}"
: "${SIGNING_KEYSTORE:?Set path to existing permanent attendance signing keystore}"
: "${PREVIOUS_SIGNED_APK:?Set absolute path to the trusted installed attendance APK}"
input="${1:?Usage: bash sign-release.sh /absolute/path/to/aligned-unsigned.apk}"
output="Hasani-Smart-Attendance-V4.4-HED2073.apk"
test -f "$input"
test -f "$PREVIOUS_SIGNED_APK"
test ! -e "$output" || { echo "Remove or archive the existing output first." >&2; exit 1; }
signer() {
  "$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$1" |
    sed -n 's/^Signer #[0-9][0-9]* certificate SHA-256 digest: //p'
}
old="$(signer "$PREVIOUS_SIGNED_APK")"
[[ "$old" =~ ^[a-fA-F0-9]{64}$ ]] || { echo "Expected exactly one trusted APK signer." >&2; exit 1; }
"$BUILD_TOOLS/aapt" dump badging "$PREVIOUS_SIGNED_APK" | grep -F "package: name='com.hasani.attendance.test'" >/dev/null
"$BUILD_TOOLS/aapt" dump badging "$input" | grep -F "package: name='com.hasani.attendance.test' versionCode='24' versionName='4.4'" >/dev/null
"$BUILD_TOOLS/zipalign" -c -p 4 "$input"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
args=()
if [[ -n "${SIGNING_STORE_PASSWORD:-}" ]]; then args+=(--ks-pass env:SIGNING_STORE_PASSWORD); fi
if [[ -n "${SIGNING_KEY_PASSWORD:-}" ]]; then args+=(--key-pass env:SIGNING_KEY_PASSWORD); fi
if [[ -n "${SIGNING_KEY_ALIAS:-}" ]]; then args+=(--ks-key-alias "$SIGNING_KEY_ALIAS"); fi
"$BUILD_TOOLS/apksigner" sign --ks "$SIGNING_KEYSTORE" "${args[@]}" --out "$tmp/signed.apk" "$input"
new="$(signer "$tmp/signed.apk")"
[[ "$new" == "$old" ]] || { echo "Signing certificate changed; refusing release." >&2; exit 1; }
"$BUILD_TOOLS/zipalign" -c -p 4 "$tmp/signed.apk"
mv "$tmp/signed.apk" "$output"
sha256sum "$output" > "$output.sha256"
echo "Verified matching signer: $new"
cat "$output.sha256"
