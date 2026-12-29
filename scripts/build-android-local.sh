#!/usr/bin/env bash
# Actual debug-only build, run only after installing official exact Android SDK and JDK.
set -euo pipefail
bash "$(dirname "$0")/guard-local-source.sh"
cd "$(dirname "$0")/../apps/customer-mobile"
test ! -e android || { echo 'Existing generated Android folder found. Use a fresh copy; no automatic overwrite.' >&2; exit 1; }
test -n "${ANDROID_HOME:-}" && test -d "$ANDROID_HOME/platforms/android-37.0" && test -d "$ANDROID_HOME/build-tools/37.0.0" && test -d "$ANDROID_HOME/ndk/27.1.12297006" && test -d "$ANDROID_HOME/cmake/3.30.5" || { echo 'Install exact official Android SDK37.0, tools37.0.0, NDK27b and CMake3.30.5. See docs/17-native-test-preparation.md.' >&2; exit 1; }
test -f node_modules/expo/bin/cli || { echo 'Run prepare-local.sh first.' >&2; exit 1; }
temp=$(mktemp -d "${TMPDIR:-/tmp}/marketpro-android-template-XXXXXXXX");trap 'rm -rf -- "$temp"' EXIT
curl -fsSL --max-time 90 https://registry.npmjs.org/expo-template-bare-minimum/-/expo-template-bare-minimum-58.0.41.tgz -o "$temp/template.tgz"
node - "$temp/template.tgz" <<'JS'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');assert.equal(crypto.createHash('sha512').update(fs.readFileSync(process.argv[2])).digest('base64'),'mtc8V9y+CtAGnTvLpJYhsRCt7nHqT8RlFknOGTqmWge2lJyz60WGaAaLQM97KyKhD4yy63qEnfGIok8EyEBj5g==');
JS
export CI=1 EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_MARKETPRO_API_BASE=http://127.0.0.1:3003/v1
node node_modules/expo/bin/cli prebuild --platform android --no-install --template "$temp/template.tgz"
cd android
grep -q 'gradle-9.4.1-bin.zip' gradle/wrapper/gradle-wrapper.properties
printf '\ndistributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb\n' >>gradle/wrapper/gradle-wrapper.properties
# Prebuild just created this disposable template debug key. Create distinct dev identity;
# never process an existing user keystore. Standard debug pass is not a production secret.
rm -f app/debug.keystore
keytool -genkeypair -keystore app/debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=MarketPro Local QA,O=Development Only,C=BD"
chmod 600 app/debug.keystore
./gradlew --no-daemon :app:assembleDebug
apk=app/build/outputs/apk/debug/app-debug.apk
test -f "$apk"
"$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --verbose --print-certs "$apk"
"$ANDROID_HOME/build-tools/37.0.0/aapt2" dump badging "$apk" | grep -E '^(package:|sdkVersion:|targetSdkVersion:|native-code:|application-debuggable)'
echo 'Debug-only APK; local backend and Metro required. No physical-device claim.'
