#!/usr/bin/env bash
set -euo pipefail
# Required: API 35 android.jar, Android build-tools 35, Java + ECJ 3.38.0, and ZXing 3.5.3 core (verify its published digest).
# Set ANDROID_JAR, BUILD_TOOLS, ECJ_JAR and optionally JAVA_HOME.
cd "$(dirname "$0")"
: "${ANDROID_JAR:?Set path to API 35 android.jar}"
: "${BUILD_TOOLS:?Set path to Android build-tools directory}"
: "${ECJ_JAR:?Set path to ecj.jar}"
: "${ZXING_JAR:?Set path to verified ZXing 3.5.3 core jar}"
rm -rf build/classes build/dex
mkdir -p build/classes build/dex
rm -f build/resources.zip build/unsigned.apk build/aligned.apk build/dex/classes.dex
rm -rf build/res
cp -R res build/res
mkdir -p build/res/drawable-nodpi
base64 -d hasani_books_logo.webp.b64 > build/res/drawable-nodpi/hasani_books_logo.webp
"$BUILD_TOOLS/aapt2" compile --dir build/res -o build/resources.zip
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest AndroidManifest.xml -o build/unsigned.apk build/resources.zip
java -jar "$ECJ_JAR" -source 8 -target 8 -classpath "$ANDROID_JAR:$ZXING_JAR" -d build/classes $(find src -name '*.java')
"$BUILD_TOOLS/d8" --min-api 28 --lib "$ANDROID_JAR" --output build/dex $(find build/classes -name '*.class') "$ZXING_JAR"
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
# Verify the existing pilot signing identity before producing an installable APK.
bash sign-release.sh build/aligned.apk

