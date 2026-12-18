#!/usr/bin/env bash
# Builds the KIDSTube Android test app (android/build/kidstube.apk) without Gradle.
#   bash android/build.sh https://your-link.trycloudflare.com
# Needs a JDK (17+) and an Android SDK with platforms;android-35 and build-tools;35.0.0.
# Set JAVA_HOME and ANDROID_HOME, or keep them in C:/Users/<you>/android-tools as set up the first time.
set -euo pipefail

SITE_URL="${1:?Usage: build.sh <site url>}"
cd "$(dirname "$0")"

TOOLS="${ANDROID_TOOLS:-$HOME/android-tools}"
JAVA_HOME="${JAVA_HOME:-$(ls -d "$TOOLS"/jdk-* 2>/dev/null | head -1)}"
ANDROID_HOME="${ANDROID_HOME:-$TOOLS/sdk}"
BT="$ANDROID_HOME/build-tools/35.0.0"
JAR="$ANDROID_HOME/platforms/android-35/android.jar"
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"

rm -rf build && mkdir -p build/gen/com/kidstube/app build/classes build/dex

# The link the app opens first (it can be changed in the app when the link stops working).
cat > build/gen/com/kidstube/app/Config.java <<EOF
package com.kidstube.app;
final class Config { static final String SITE_URL = "${SITE_URL}"; }
EOF

"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o build/unsigned.apk build/res.zip \
  --java build/gen --min-sdk-version 24 --target-sdk-version 35 --version-code 2 --version-name 1.1

javac --release 17 -nowarn -classpath "$JAR" -d build/classes $(find src build/gen -name '*.java')
"$BT/d8.bat" --release --min-api 24 --lib "$JAR" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && "$BT/aapt" add ../unsigned.apk classes.dex >/dev/null)

"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk

# Test signing key, made once and kept so updates install over the previous version.
KEY=test-key.jks
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -alias kidstube -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass kidstube -keypass kidstube -dname "CN=KIDSTube Test" >/dev/null 2>&1
"$BT/apksigner.bat" sign --ks "$KEY" --ks-pass pass:kidstube --key-pass pass:kidstube --out build/kidstube.apk build/aligned.apk
"$BT/apksigner.bat" verify build/kidstube.apk
echo "Built android/build/kidstube.apk for $SITE_URL"
