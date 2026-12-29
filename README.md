# SalesSathi MarketPro - Independent multi-vendor local QA (v0.0.2)

A separate local development candidate, not a migration/replacement of the live single-store Market or Controller.
This branch is source-only. No live deployment, payment, identity verification, payout or courier provider is configured.

## Structure
- apps/customer-mobile/: Expo/React Native shopper app.
- apps/seller-web/ and apps/admin-web/: Next.js workspace interfaces.
- apps/api/: scoped HTTP API.
- packages/: shared contracts, design, i18n, UI and Prisma/PostgreSQL schema/migrations.
- contracts/, design/, docs/: architecture, requirement traceability and operational runbooks.
- scripts/, tests/, qa/: local preview and reproducible synthetic regression evidence.

## Local run
Use Linux/WSL2, the documented Node/pnpm and PostgreSQL prerequisites. From the project root:
1. Run bash scripts/prepare-local.sh (frozen lockfile and explicit generation).
2. Run bash scripts/preview-local.sh for the loopback-only synthetic preview.
3. Read [setup/runbook](docs/18-phase12-preview-runbook.md) and [Bangla one-test checklist](docs/19-one-test-checklist.md).
4. For native debug, follow the [Expo compatibility checkpoint](docs/19-native-compatibility-checkpoint.md) and use the matching source/Metro and local API.

Android QA APK v0.0.2 ARM64-only debug assembly passed after the user accepted the official SDK license and Expo-compatible dependency pins were applied. It requires matching Metro and API over authorized USB reverse at 8081 and 3003. No embedded bundled release or physical-device test is claimed.
The original Phase 12 evidence includes a historical Android license-gate failure; see [release notes](RELEASE-NOTES.md) for later build status.
39 integrated local QA checks and 78-table synthetic database restore passed earlier. These are not proof of production readiness or live payments.
