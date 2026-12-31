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

## Stage 8 — Market native shopping and identity policy

Eight additional pure policy classes now use Kotlin objects while preserving
the Java caller method names, JVM static APIs, constant fields and JSON
exception signatures: AuthPolicy, AddressPolicy, EngagementPolicy,
CatalogPolicy, ProductPolicy, CartPolicy, CheckoutPolicy and DraftPolicy.
Their existing Java callers, XML, server authentication, native-device
and call implementations have not been replaced by this stage.

The Kotlin implementation retains Java String.trim boundaries, NFC catalog
matching, Unicode code-point length, the same 64 districts and preview fees,
exact variant/stock/quote selection, nullable JSON handling, mutable detached
collections, role/owner checks, coupon and sample COD policy, and the
frozen AI draft confirmation allowlist. It does not create an order or
enable native AI. An added Java interoperability suite is exercised against
both the preceding Stage 4 compiled Java policies and the Kotlin version,
with the existing full JVM regression suite and unsigned APK build.
No test asserts real phone/audio, signing, payment or provider connectivity.

## Stage 13 — remaining buyer-order and seller policies

Seven remaining pure Java policy implementations now use Kotlin objects:
`InboxPolicy`, `OrderPolicy`, `SellerPolicy`, `SellerCatalogPolicy`,
`SellerInboxPolicy`, `SellerOrderPolicy`, and `SellerSettingsPolicy`.
Java-facing static names, method descriptors, JSON checked exceptions,
arrays, sets and nested mutable accounting fields are retained. Java callers
and XML screens continue to work without a second rendering or policy path.

The conversion preserves exact receipt and UUID validation, private call
metadata, ordering and trusted active-SKU links, historic sample COD
invoice and totals, revision/expected-stock comparisons, variant/size/photo
limits, visible inbound read watermark, five Inbox filters, action eligibility,
explicit return restock choice, exact order receipts, bounded coupon dates and
usage limits, Java trim semantics, Bangla digits, and Dhaka dated analytics.
The seller accounting structures retain unknown-date isolation, separate
delivery/discount/refund values and the existing low-stock/top-sales sort.
Native AI remains default-off; no provider or customer data was accessed.

The added `SellerPolicyInteropTest.java` is exercised against both the
preceding Stage 8 compiled classes and the new Kotlin classes. JVM field and
method descriptors for all seven policies and the three nested Seller
analytics classes were checked against Stage 8. The complete existing JVM
suite and a clean unsigned SDK 35 build with pinned Kotlin/R8 tooling remain
the acceptance gates. No signing, installation, hardware/microphone test,
payment, courier, backend migration or production change is part of this slice.
Runtime transport, Activity, audio and WebRTC classes remain Java until their
own coordinated conversion.

## Stage 46 — native Market API and encrypted session
- The actual Api transport, auth/refresh/logout, Android Keystore AES-GCM session and checkout reservation implementation are Kotlin. The original fixed Market project, public publishable key, exact RPC allowlist, HTTP limits and native AI default-off guard remain intact.
- Kotlin keeps the Java-facing fields, methods and checked exception signatures. Existing Java UI and native call runtime continue to call it. The actual static API interop test verifies the allowlist, JSON/error behavior and disabled AI without contacting a provider.
- The fresh unsigned Android 35 build passed the 23 JVM suites using final class output, DEX, permissions, four ABI, and zipalign checks. No production change, signing, installation or physical phone validation.
- To run the policy/interop suites after an unsigned build, set JSON_JAR to the existing JSON test dependency, then run `bash tests/run-native-jvm.sh` with TOOLCHAIN and KOTLIN_HOME as in the build recipe.

## Stage 47 — actual Android audio routing
- Kotlin implements NativeAudioRoute, retaining the Java-facing API, confirmed earpiece gating for proximity, foreground active-call restrictions, modern device routing, honest legacy selection and cleanup.
- Controller additionally migrates bounded JPEG photo compression; Market migrates local fixed-code call diagnostics. Existing WebRTC call state machine and XML remain unchanged; native AI remains disabled.
- Fresh unsigned SDK35 APK, JVM tests including direct Kotlin route classification, original nonprivate JVM descriptor comparison, DEX, microphone/network permissions, four ABIs and zip alignment pass. Physical microphone, speaker/earpiece, proximity and image capture still require handset QA. No signing, installation or production change.

## Stage 55 — default-off native voice runtime
- NativeAiVoice is a Kotlin implementation behind the unchanged explicit false approval gate and existing endpoint restrictions. Existing lifecycle, bounded provider frames/PCM queue, token, tool consent, call end, silence/hold, local buffers and privacy safeguards remain; temporary PCM is zeroed on failure paths too.
- Full unsigned SDK35 build, JVM policy and API default-off tests, exact nonprivate JVM ABI, DEX, four ABIs, permissions and alignment pass. No live Gemini call, microphone capture, device install or signing was performed. Native AI stays disabled.

## Stage 60 — actual native Market human-call runtime
- Kotlin owns foreground permission, caller/receiver identity, ringing and ringback, WebRTC audio-only SDP/ICE and audio statistics, scoped signaling, mute/routes and teardown. Existing 10-second human wait and explicit default-off AI guard remain unchanged; the UI reports connection and packet observations, not unverified handset audibility.
- Full unsigned SDK35 build, JVM suites, original Java-facing field/method and nested callback descriptors, DEX, four ABIs, permissions and alignment pass. No actual phone call, microphone/earpiece/proximity or cross-network hardware verification, signing or install was performed.

## Stage 66 — native Market UI shell
- Kotlin now implements the actual shared Android screen shell, role-aware navigation, insets, theme, accessible buttons, inputs, status and progress state; existing Java feature screens inherit it as the next incremental migration boundary. Native call controls reference the same palette.
- Actual Kotlin/Java compilation, all existing native JVM suites, inherited prior Activity member descriptors, call ABI, DEX, four native ABIs, microphone/network permissions and alignment pass. No physical UI/call, signing or install; AI remains disabled.

## Stage 69 — Market native lifecycle and scoped tasks
- Actual Kotlin orchestrates foreground native calls, poll intervals and route back, exited Activity checks, epoch-safe asynchronous callbacks and revoked-session handling. Java Activity composition retains platform superclass ordering and existing feature screens.
- Complete unsigned SDK35 build, existing JVM suite, original MainActivity/Done/NativeHumanCalls member ABI, DEX, four ABIs, media permissions and alignment verified. No physical call, hosted authentication or AI activation.

## Stage 71 — native Market account runtime
- Kotlin owns actual scoped account reset, role/email validation, account snapshot and public catalog loading, transient session recovery, and signed-in navigation. Private checkout and invoice state is cleared through the existing Activity boundary.
- Existing native JVM suites, full unsigned SDK35 build, previous MainActivity/Done/NativeHumanCalls ABI, DEX, four ABIs, media permissions and alignment passed. No hosted login or physical device test.

## Stage 73

Actual Kotlin login/signup/verification/reset, password mask, explicit logout, verified customer/admin route and account UI. All JVM tests, previous Activity and call ABI, full unsigned SDK35, DEX, 4 ABIs, media permissions and alignment passed. No real account or physical test.

## Stage 75 — native product detail

Kotlin implements actual product detail UI, route and scroll preservation, share and question, SKU quantity/stock/price, reviews/spec/recommendations and cart/checkout guards. Existing JVM tests, MainActivity/Done/call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. Physical UI testing pending.

## Stage 77

Actual Kotlin storefront, search, filter, category, deal, product tiles and paging. All JVM, previous Activity/call ABI, unsigned SDK35, DEX, four ABIs, permissions and alignment passed. Physical UI test pending.

## Stage 79

Actual Kotlin buyer-scoped reviews and wishlist screen, fresh eligibility and acknowledgment checks, verified delivered sample review confirmation. JVM, original Activity and call ABI, unsigned SDK35, DEX, four ABIs, permissions and alignment passed. No live customer data.

## Stage 81 — native seller dashboard

Actual Kotlin verified seller snapshot, tabs, overview metrics, dated sales chart and restock/paid SKU reports. Native JVM suite, original Activity and call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No hosted seller write or physical test.

## Stage 82 — native seller coupon and settings

Actual Kotlin sample coupon list/editor, revision and replay guards, local website settings preview and explicit rule-based proposals. Native JVM suite, original Activity and call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No live coupon or website changes.

## Stage 83 — seller catalog and image lifecycle

Actual Kotlin product list/editor, photo replacement guards and bounded selected-image compression, variant and visibility confirmation, revision/idempotency checks and restricted CDN loader. JVM, original Activity/call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment pass. No live catalog or image mutations.

## Stage 84 — buyer cart and private addresses

Actual Kotlin buyer catalog refresh, cart validation and quantities, saved-address editing and deletion and autofill-disabled fields. Java AddressFields inherits actual Kotlin implementation during migration; old inherited ABI and MainActivity/call ABI verified. JVM, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No actual buyer address or checkout changes.

## Stage 85 — native checkout and draft confirmation

Actual Kotlin preview checkout/draft, address selection/refresh, sample COD and simulation, coupon quote, fresh buyer and catalog recheck, stable request key, explicit confirmation and uncertain-result recovery. Existing native JVM, original Activity/exception/call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No actual orders, payments or deliveries.

## Stage 86 — native order screens

Actual Kotlin buyer/seller order history, tracking and sample fulfillment, role-scoped approval with fresh expected status and idempotency guards. JVM, original Activity/call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No hosted order writes.

## Stage 87 — native Market Inbox

Actual Kotlin buyer/seller thread views, search/filter, per-thread draft and unread watermark, role-scoped retry-safe messages, call metadata and direction, AI order draft and history pagination. JVM, original Activity/call ABI, unsigned SDK35, DEX, four ABIs, microphone/network permissions and alignment passed. No live customer messages or audio sent.

## Stage 88 — all handwritten Market Android production Kotlin

Actual Activity composition, initialized service access, permission and SAF callbacks, bounded invoice PDF, route and role state; nullable Android view lifecycle handled explicitly. All 41 handwritten app source files are Kotlin (zero Java in src), XML remains intact, tests/generated R still intentionally Java. Existing full JVM, original Activity/Done/exception/call ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment pass. No signing, installation or physical-device/live provider test.
