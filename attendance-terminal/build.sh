#!/usr/bin/env bash
set -euo pipefail
# Required: API 35 android.jar, Android build-tools 35, Java + ECJ 3.38.0.
# Set ANDROID_JAR, BUILD_TOOLS, ECJ_JAR and optionally JAVA_HOME.
cd "$(dirname "$0")"
: "${ANDROID_JAR:?Set path to API 35 android.jar}"
: "${BUILD_TOOLS:?Set path to Android build-tools directory}"
: "${ECJ_JAR:?Set path to ecj.jar}"
rm -rf build/classes build/dex
mkdir -p build/classes build/dex
rm -f build/resources.zip build/unsigned.apk build/aligned.apk build/dex/classes.dex
rm -rf build/res
cp -R res build/res
mkdir -p build/res/drawable-nodpi
base64 -d hasani_books_logo.webp.b64 > build/res/drawable-nodpi/hasani_books_logo.webp
"$BUILD_TOOLS/aapt2" compile --dir build/res -o build/resources.zip
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest AndroidManifest.xml -o build/unsigned.apk build/resources.zip
java -jar "$ECJ_JAR" -source 8 -target 8 -classpath "$ANDROID_JAR" -d build/classes $(find src -name '*.java')
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
# The existing pilot signing key is required for an in-place upgrade.
: "${SIGNING_KEYSTORE:?Set path to the existing pilot signing keystore}"
: "${SIGNING_STORE_PASSWORD:?Set keystore password}"
: "${SIGNING_KEY_PASSWORD:?Set key password}"
"$BUILD_TOOLS/apksigner" sign --ks "$SIGNING_KEYSTORE" --ks-pass env:SIGNING_STORE_PASSWORD --key-pass env:SIGNING_KEY_PASSWORD --out Hasani-Smart-Attendance-V3.3-HED2073.apk build/aligned.apk
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs Hasani-Smart-Attendance-V3.3-HED2073.apk
