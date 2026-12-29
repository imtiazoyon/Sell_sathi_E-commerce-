# Current checkpoint: Phase 12 final local marketplace QA
This is the independent new MarketPro development candidate, not the live single-store SalesSathi. For one local test from source, run bash scripts/prepare-local.sh then bash scripts/preview-local.sh on Linux/WSL2. See docs/18-phase12-preview-runbook.md and Bangla docs/19-one-test-checklist.md. All 39 local full QA gates and actual populated DB dump/restore completed. Fresh source copy setup, generated Prisma, optimized builds and three-role boot/teardown also verified. Native actual Gradle build stopped at official SDK37.0 license acceptance after 28 tasks; no APK. See docs/20-phase12-final-qa.md; this source ZIP is not an APK. Real providers, signed physical runtime and production launch require separate verification and approval.

# Current checkpoint: Phase 11 integrated local hardening
See docs/16-phase11-hardening.md, docs/traceability-phase11.csv and qa/PHASE11-FINAL-QA.txt. All local acceptance flows exercised. Native Android project generation verified; signed APK/device, real gateway/courier/KYC and release deployment remain unverified. Phase12 packaging follows separately. Existing live SalesSathi untouched.

# Current checkpoint: Phase 4 local seller onboarding/verification and public storefront
See docs/09-phase4-seller-onboarding.md and qa/PHASE4-LOCAL-QA.txt. Previous phases are historical. No real KYC or live deployment/APK.

# Current checkpoint: Phase 3 local database/API/auth foundation
See docs/08-phase3-foundation.md and qa/PHASE3-LOCAL-QA.txt for actual PG/HTTP/browser results. Existing live projects untouched; no APK or production enable. Phase 1/2 notes below are historical.

# Current checkpoint: Phase 2 design prototype
See docs/07-phase2-prototype.md for actual app source/build/retest status. Phase 1 discovery notes below are historical. No production deployment or APK.

# SalesSathi MarketPro — isolated multi-vendor evolution
**Phase 1 discovery/design decision checkpoint only. No production migration, deployment or new APK.**
Source: user's 12-page Premium_Multi_Vendor_Marketplace_Project_Specification.docx (version 1.0, Dec 2026), all 649 extracted lines read. This project is a new development candidate, not a conversion or replacement of live SalesSathi Market/Controller. Existing QA v0.1.21 and disabled native Worker endpoints remain untouched.
## Documents
- docs/01-current-state.md: verified repo revisions, reuse and gaps, environment.
- docs/02-architecture.md: primary stack, boundaries, migration and tenancy, commerce invariants.
- docs/03-data-model.md and docs/erd.mmd: proposed relational model, keys, constraints, indexes, financial design.
- docs/04-screen-journeys.md, docs/sitemap.mmd, contracts/screens.csv: distinct shopper, seller, admin flows.
- design/tokens.json: initial design tokens and responsive targets from §2–4.
- contracts/api-v1.json: structured API operation/permission/request/response/idempotency contract, not deployed API.
- docs/05-api-contract.md: status, auth, error and snapshot conventions.
- contracts/requirements.csv and docs/06-roadmap-risk.md: spec traceability, 12 sequential phases, acceptance and launch risk.
- tests/check-phase1.mjs: deterministic completeness and contract cross-check. Run `node tests/check-phase1.mjs`.
No schema, API, mobile UI or pages are implemented yet; Phase 2 starts design system and verified responsive prototypes. The user wants one integrated test delivery; interim artifacts are development checkpoints, not user-facing final APKs.
