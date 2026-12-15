#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# This is an opt-in artifact build. Do not modify Render's existing root site.
# Deploy only after confirming the /payroll/ files are served by the origin.
flutter pub get --enforce-lockfile
flutter build web --release --no-pub --pwa-strategy none \
  --base-href /payroll/ \
  --output build/web/payroll \
  --dart-define="API_BASE_URL=${API_BASE_URL:-https://hasaniworkhub.onrender.com}"
test -s build/web/payroll/main.dart.js
HASANI_WEB_OUTPUT_DIR=payroll node scripts/version-web-bundle.mjs
test -s build/web/payroll/web-version.json
grep -Fq '<base href="/payroll/">' build/web/payroll/index.html
echo "Hasani ONE payroll subpath artifact ready (not deployed)."
