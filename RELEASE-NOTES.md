# Release notes and source provenance - December 29, 2026

Verified source archive: SalesSathi-MarketPro-Native-Compatible-Local-QA-Source.zip
SHA-256: bd95ccae9e2e920a0b10995e9b50dc27307f1b12f06c3f1a02f62626243a0441

- QA APK v0.0.2: Android debug ARM64-only, com.salessathi.marketpro.dev, minSdk24/target36/compile37; official SDK license accepted, Gradle assembleDebug passed; v2 signature and ZIP alignment verified.
- Released checkpoint APK SHA-256: 6fd1dbb48370ae8c92817df6d515638e395bf58be3e4ecc9987f65b7b49c3ac1.
- Corrected pinned Expo-native dependencies match SDK 58 recommendations; TypeScript and Android/web exports passed. Prior integrated local QA: 39 gates and synthetic PostgreSQL dump/restore of 78 tables.
- Debug APK requires matching local Metro/API and compatible physical ARM64 phone. Physical-device acceptance, real providers and production launch remain unverified.

## Repository organization
This new QA branch carries the verified archive source tree, not an alteration of the live main branch.
Original source files (application code, tests, dependency lockfiles, migration SQL and curated QA evidence) are retained byte-for-byte.
The top README is curated; the archive README is preserved as historical documentation. Added .gitignore, release notes and source checksum manifest.
Removed an internal source-storage identifier from docs/01-current-state.md; prior development QA logs are retained because historical source checks depend on them.
No production deployment file, generated build output, APK, signing material, private customer data or privileged/provider credentials are included. Historical QA evidence may refer to superseded phase statuses; the current status above takes precedence.

## Post-publication documentation clarification
The Bangla one-test checklist was updated to reflect the already delivered ARM64 debug APK and matching local API/Metro setup; the historical Phase 12 license-gate evidence and all application code, tests, dependency lockfiles and SQL remain unchanged. No APK rebuild or new release is implied.
