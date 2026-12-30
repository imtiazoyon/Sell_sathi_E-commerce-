# SalesSathi modernization — Native Android stage 4 (QA only)

This is a mixed Java/Kotlin source migration, not a converted full app or a released APK.
The old QA version and production web branches stay unchanged. XML layouts and permissions are retained.

## What's converted
- AudioRoutePolicy is a Kotlin object using `const val` and `@JvmStatic` for compatibility with all existing Java callers: verified route selection, active/foreground proximity checks and truthful route labels.
- Kotlin 2.1.21 standalone compiler is used by the Linux manual build; on the Controller Gradle project the Kotlin Android plugin is pinned to the same version and JVM target remains Java 8.
- Existing JVM policy tests validate the Kotlin class through Java. Manual APK builds use separate unsigned outputs for technical acceptance. No signer or real account data is included.

## Stage 4 — call policy migration
- HumanCallPolicy is now Kotlin, preserving the Java static API, server deadline, caller/winner identity, exact thread scope and audio-only SDP guard.
- CallDiagnosticPolicy and AiVoicePolicy are also Kotlin, preserving diagnostic whitelist, inbound/outbound packet semantics, route-bound tokens, consent/tool checks, PCM encoding and synchronized silence/hold state. Native AI remains disabled; no provider call or native audio-device behavior was changed.
- Existing Java screen callers and XML stay intact; mixed Kotlin/Java compilation resolves source-level Java dependencies before ECJ emits Java classes.

## Build
Download the standalone compiler from the official JetBrains release and set `KOTLIN_HOME` to its extracted `kotlinc` directory. Set R8_JAR to the pinned compatible [Google Maven R8 8.6.17 jar](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.6.17/r8-8.6.17.jar). The SDK 35 bundled D8 8.6.2-dev produced Kotlin 2.1 metadata warnings, so the migration build intentionally uses D8 from the pinned R8 jar instead. Retain the existing SDK 35 toolchain and approved QA signer setup from the README. Market manual build additionally supports `QA_UNSIGNED_ONLY=1` for validation without signing.

## Regression tests
After the unsigned build, run the existing Java policy tests against its Kotlin and Java class output:

```bash
C="$TOOLCHAIN/downloads/json.jar:$PWD/build/classes:$KOTLIN_HOME/lib/kotlin-stdlib.jar"
mkdir -p build/kotlin-all-tests
java -jar "$TOOLCHAIN/downloads/ecj.jar" -source 1.8 -target 1.8 -proc:none -classpath "$C" -d build/kotlin-all-tests tests/*.java
for file in tests/*Test.java; do
  java -cp "$PWD/build/kotlin-all-tests:$C" "com.salessathi.market.qa.$(basename "$file" .java)" || exit 1
done
```

These are JVM tests, not a physical connectivity or microphone test.

## Next gates
Convert pure policies and data classes first, then transport/session/repository, navigation, XML-backed screens, lifecycle and WebRTC audio with hardware tests. Native AI remains disabled until its separate safety/backend review. An unsigned build is not the installable, delivered QA app. Keep the existing package and signing compatibility until the final coordinated release.
