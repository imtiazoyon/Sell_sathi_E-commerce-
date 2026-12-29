# Release notes and source provenance - December 29, 2026

Verified source archive: SalesSathi-Market-Native-QA-v0.1.21-Audio-Hotfix-source.zip
SHA-256: 437e3a1f03f0a900463b9fe2f5db1f9be54d903d9c05278b71b323a6fc02e1af

- QA APK: com.salessathi.market.qa, versionCode 22, versionName 0.1.21-qa-audio-hotfix, Android 8+, target 35; four ABIs.
- Released checkpoint APK SHA-256: 04666d1c21b62067bed70589b700491fda6889d9a04e01a7f9da891cccad7d35.
- Added ACCESS_NETWORK_STATE and hardened foreground call audio/signaling and diagnostic stages. 20 JVM scenario classes and 27 isolated reference suites passed; physical crash root cause and audible two-phone calling remain unverified.
- Existing native Gemini gate remains off. Unapplied Worker/SQL candidates are review material. No live code/database/provider change.
- Supabase client publishable (not privileged) keys in native/candidate source match keys already present in the public live repositories; no service-role/provider secret or signer is included.

## Repository organization
This new QA branch carries the verified archive source tree, not an alteration of the live main branch.
Original source files (application code, tests, dependency lockfiles, migration SQL and curated QA evidence) are retained byte-for-byte.
The top README is curated; the archive README is preserved as historical documentation. Added .gitignore, release notes and source checksum manifest.
Added missing dependency README. The source-tree test logs are retained as audited QA evidence.
No production deployment file, generated build output, APK, signing material, private customer data or privileged/provider credentials are included. Historical QA evidence may refer to superseded phase statuses; the current status above takes precedence.
