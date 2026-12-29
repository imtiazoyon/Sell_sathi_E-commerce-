#!/usr/bin/env bash
set -euo pipefail
# Point TOOLCHAIN to installed SDK 35/platform and r35 build tools used here.
T="${TOOLCHAIN:?Set TOOLCHAIN to the JDK/SDK toolchain directory}"
B="$T/sdk/build-tools/android-15"; P="$T/sdk/platforms/android-35/android.jar"
mkdir -p build/generated build/classes build/dex build/webrtc
AAR=dependencies/webrtc.aar
if [ ! -f "$AAR" ]; then mkdir -p dependencies; curl -fsSL --max-time 120 https://repo.maven.apache.org/maven2/io/github/webrtc-sdk/android/150.7871.10/android-150.7871.10.aar -o "$AAR"; fi
echo "a7fce0bd117e52e7dcf5f89a8a706ff4b7c03fb54f496fb404a03f87b215e343  $AAR" | sha256sum -c -
unzip -oq "$AAR" -d build/webrtc
for pair in "websocket.jar https://repo.maven.apache.org/maven2/org/java-websocket/Java-WebSocket/1.6.0/Java-WebSocket-1.6.0.jar eae29213e4f16515639c28957200f011b3967fffcada1962cf0255d24919c22f" "slf4j.jar https://repo.maven.apache.org/maven2/org/slf4j/slf4j-api/2.0.13/slf4j-api-2.0.13.jar e7c2a48e8515ba1f49fa637d57b4e2f590b3f5bd97407ac699c3aa5efb1204a9"; do
 read -r file url hash <<< "$pair"; if [ ! -f dependencies/"$file" ]; then curl -fsSL --max-time 120 "$url" -o dependencies/"$file"; fi
 echo "$hash  dependencies/$file" | sha256sum -c -
 cp dependencies/"$file" build/"$file"; zip -q -d build/"$file" 'META-INF/versions/*' >/dev/null || true
done
mkdir -p build/pack/lib build/pack/assets
cp -r build/webrtc/jni/* build/pack/lib/
cp dependencies/LICENSE* build/pack/assets/
"$B/aapt2" compile --dir res -o build/resources.zip
"$B/aapt2" link -I "$P" --manifest AndroidManifest.xml --java build/generated -o build/base.apk build/resources.zip
java -jar "$T/downloads/ecj.jar" -source 1.8 -target 1.8 -proc:none -bootclasspath "$B/core-lambda-stubs.jar:$P" -classpath "build/webrtc/classes.jar:build/websocket.jar:build/slf4j.jar" -encoding UTF-8 -d build/classes $(find src build/generated -name '*.java')
(cd build/classes && zip -q -r ../classes.jar .)
"$B/d8" --lib "$P" --min-api 26 --output build/dex build/classes.jar build/webrtc/classes.jar build/websocket.jar build/slf4j.jar
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q -u ../unsigned.apk classes*.dex)
(cd build/pack && zip -q -r ../unsigned.apk lib assets)
"$B/zipalign" -p -f 4 build/unsigned.apk build/aligned.apk
# Use the already-generated QA signer for in-place updates; generate a new one
# only if no previous key is intended. Signing key is NOT packaged in this source ZIP.
: "${QA_KEYSTORE:?Set QA_KEYSTORE to existing test keystore}"
: "${QA_ALIAS:?Set QA_ALIAS to that test key alias}"
: "${QA_PASSWORD:?Set QA_PASSWORD securely for Android QA signer}"
"$B/apksigner" sign --ks "$QA_KEYSTORE" --ks-pass env:QA_PASSWORD --key-pass env:QA_PASSWORD --ks-key-alias "$QA_ALIAS" --out SalesSathi-Market-Native-QA-v0.1.21-Audio-Hotfix.apk build/aligned.apk
"$B/apksigner" verify --verbose --print-certs SalesSathi-Market-Native-QA-v0.1.21-Audio-Hotfix.apk
"$B/zipalign" -c 4 SalesSathi-Market-Native-QA-v0.1.21-Audio-Hotfix.apk
