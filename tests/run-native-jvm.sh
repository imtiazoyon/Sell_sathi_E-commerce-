#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TOOLCHAIN:?Set TOOLCHAIN to installed Android 35 build tools}"
: "${KOTLIN_HOME:?Set KOTLIN_HOME to installed Kotlin compiler}"
: "${JSON_JAR:?Set JSON_JAR to local JVM JSON test dependency}"
mkdir -p build/jvm-policy-tests
CP="$JSON_JAR:build/classes:$KOTLIN_HOME/lib/kotlin-stdlib.jar:$TOOLCHAIN/sdk/platforms/android-35/android.jar:build/webrtc/classes.jar:build/websocket.jar:build/slf4j.jar"
java -jar "$TOOLCHAIN/downloads/ecj.jar" -source 1.8 -target 1.8 -proc:none -encoding UTF-8 -cp "$CP" -d build/jvm-policy-tests tests/*.java
for file in tests/*.java; do java -cp "build/jvm-policy-tests:$CP" "com.salessathi.market.qa.$(basename "$file" .java)"; done
