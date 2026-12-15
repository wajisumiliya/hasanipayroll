#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
flutter_version=3.47.0
flutter_sdk_dir="${FLUTTER_SDK_DIR:-/tmp/hasani-flutter-${flutter_version}}"
if ! command -v flutter >/dev/null 2>&1; then
  if [ ! -x "$flutter_sdk_dir/bin/flutter" ]; then
    git clone --depth 1 --branch "$flutter_version" https://github.com/flutter/flutter.git "$flutter_sdk_dir"
  fi
  export PATH="$flutter_sdk_dir/bin:$PATH"
fi
flutter config --enable-web --no-analytics
flutter pub get --enforce-lockfile
flutter build web --release --no-pub --pwa-strategy none \
  --dart-define="API_BASE_URL=${API_BASE_URL:-https://hasaniworkhub.onrender.com}"
test -s build/web/main.dart.js
mkdir -p build/web/.well-known
cp web/.well-known/assetlinks.json build/web/.well-known/assetlinks.json
node scripts/version-web-bundle.mjs

# Preserve the root build; compile the workspace edition separately.
flutter build web --release --no-pub --pwa-strategy none \
  --base-href /payroll/ --output build/hasanione-payroll \
  --dart-define="API_BASE_URL=${API_BASE_URL:-https://hasaniworkhub.onrender.com}"
mkdir -p build/web/payroll
cp -a build/hasanione-payroll/. build/web/payroll/
HASANI_WEB_OUTPUT_DIR=payroll node scripts/version-web-bundle.mjs
grep -Fq '<base href="/payroll/">' build/web/payroll/index.html
test -s build/web/payroll/web-version.json
