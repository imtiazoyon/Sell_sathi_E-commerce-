# SalesSathi Market - Native Android QA v0.1.21

> **Migration development branch (stage 1):** mixed Java/Kotlin, existing XML; see [Migration build and scope](docs/LANGUAGE-MIGRATION.md). Prior QA reports and delivered APK links refer to the immutable baseline, not this uninstalled candidate.

Independent native Java/XML customer and seller app for the existing single-store Market.
This is the audio-hotfix QA source, not the production web branch. No deployment configuration is included.

## Start here
- [Audio hotfix QA and two-phone retest](AUDIO-HOTFIX-QA.md)
- [Prior feature coverage and limitations](FINAL-QA-REPORT.md)
- [20-part implementation record](PARTS.md)
- [Pinned build dependencies](dependencies/README.md)
- [Release notes and source provenance](RELEASE-NOTES.md)

## Source layout
- src/: Java Android app and native audio/WebRTC policies.
- res/: XML layouts, resources and local artwork.
- tests/: JVM policy scenarios.
- candidate/: proposed Worker and SQL changes, NOT applied. Do not deploy these from this branch.
- dependencies/: licenses and download instructions; binaries are downloaded with checksum checks.

## Build and test
Use Linux or WSL with Java, ECJ, Android SDK 35 and the build tools layout specified in build-qa.sh.
Provide TOOLCHAIN and QA_KEYSTORE/QA_ALIAS/QA_PASSWORD securely outside Git. Run bash build-qa.sh from the project root.
Use your existing authorized QA signer for an update; otherwise a different signer cannot replace the existing test installation.
The build script checks pinned Maven artifacts. See the audio hotfix report for signature and device-test guidance.
The 20 JVM classes and isolated reference checks were run on the shipped checkpoint; a physical two-phone Android audio test is still required.
Native Gemini voice stays disabled. COD/payment/courier flows remain QA/simulation, not real fulfillment.
