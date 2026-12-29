# MarketPro — final local QA preview, setup, rollback and production gate
**Separate development marketplace. Do not connect it to existing SalesSathi live database, repo, API or accounts. Fixtures are fictional. No real payments, courier bookings, KYC, email deliveries or transfers.** Native Android package status is recorded in final QA; JS export and project generation are not an APK.

## One local test setup
Requirements: Linux/cloud dev or WSL2 Linux on Windows; Node 24+, exact pnpm 11.25.0, PostgreSQL 17 server/client, normal non-root user. Install prerequisites using official trusted distributions; do not start or connect an existing business database. Extract in a new Linux home directory. Setup/preview refuse any unexpected .env file instead of reading or reusing it, and override ambient local-only origin/DB/provider configuration. The preview starts only 127.0.0.1, never a public or LAN address. If ports 3001,3002,3003,8081 are busy it exits without stopping unrelated software.

From extracted source folder:

    bash scripts/prepare-local.sh
    bash scripts/preview-local.sh

Install from the frozen lockfile with dependency lifecycle scripts disabled; invoke explicit Prisma generate and app builds. Build pinned apps and Prisma client; create fresh SCRAM PostgreSQL on randomized high port, generated owner/runtime/test secrets, migrations/seed, two published synthetic offers and one synthetic address, real Expo web and both Next apps, readiness and each role login/me/logout. Read the private temporary credentials.txt path printed locally (e.g. cat /tmp/marketpro-preview-XXXXXXXX/credentials.txt); do not send password in chat. No real Gmail/external service. Payment simulation OFF; explicit optional "--demo-payment" starts only local fake gateway in disposable database. Developer-only local mail sink captures fictional @example.invalid verification/recovery tokens; never publish it.

- Customer: http://127.0.0.1:8081
- Seller: http://127.0.0.1:3001
- Platform admin: http://127.0.0.1:3002
- Health: http://127.0.0.1:3003/v1/health
- Synthetic emails: buyer1@example.invalid, seller1@example.invalid, operator@example.invalid; random fixture password in private credentials file. Other fixture identities buyer2, seller2, pending, restricted and unverified use same local password for role denial tests.

Smoke-only after build: bash scripts/preview-local.sh --smoke. Custom portable PostgreSQL: set PG_BIN and PG_SHARE to version 17 binary/share paths. Full automated Linux/WSL harness: install independent pinned browser tools with (cd tests/browser-tools && pnpm install --ignore-workspace --frozen-lockfile --ignore-scripts), then set all MP_RUN_PHASE4 through MP_RUN_PHASE12 flags true and PG_BIN/PG_SHARE to local PostgreSQL17 server/client, run tests/run-phase3-local.sh. This uses standalone Playwright 1.66.1 and bundled Chromium 158.0.1, not old SalesSathi repositories. No external website requests during browser test. Test suite explicitly enables signed fake payment adapter; normal preview defaults OFF.

### Windows launcher
If WSL2 Linux distro and Linux prerequisites are already installed, from PowerShell:

    .\scripts\windows-local.ps1 -LinuxProjectDir /home/YOUR_USER/marketpro -Prepare -Mode web

Use actual extracted Linux path, omit -Prepare on repeat. PowerShell wrapper does not install WSL or modify Windows DB/system settings. Windows localhost forwarding must work; verify Invoke-WebRequest http://127.0.0.1:3003/v1/health. If unavailable, no public/LAN binding or firewall workaround. Windows PC/physical-device preparation is documented, not verified in cloud.

## Native Android local dev path
See docs/17-native-test-preparation.md and actual final build outcome.
1. Start bash scripts/preview-local.sh --native (or explicit --native-demo-payment for fake local payment). Tests all three web roles, then stops only its own customer web preview to reserve port8081 for Metro; same private API/DB and seller/admin browser remain running.
2. Separate terminal: bash scripts/start-mobile-local.sh verifies local API then starts Expo Metro on localhost:8081 with exact EXPO_PUBLIC_MARKETPRO_API_BASE=http://127.0.0.1:3003/v1, no tunnel. For authorized USB phone: adb reverse tcp:3003 tcp:3003 and adb reverse tcp:8081 tcp:8081. Verify localhost forwarding first if backend in WSL. Emulator alternative 10.0.2.2 only with explicit allowed dev config. Actual debug app requires Metro, not standalone; normal release has no configured endpoint by design.
3. Use synthetic buyer credentials. If API unavailable, stop/report, no real credentials, TLS weakening, live SalesSathi endpoint or public binding. Shutdown Metro and preview with Ctrl+C, remove both adb reverse mappings and disconnect USB.

## Monitoring, recovery and rollback
- Local health only ready/local-development/provider nonproduction. node scripts/status-local.mjs probes loopback status/latency without auth or private data. Local API structured logs request ID/status/duration only; no body/contact/token/error stack. Temporary logs private, removed on normal shutdown. Local response frame/referrer protection. Not production analytics/monitoring.
- Actual pg_dump -Fc / pg_restore --single-transaction --exit-on-error on populated synthetic checkout/payment/support DB into separate fresh marketpro_restore DB in same loopback cluster. Compare all table counts/content fingerprints, stock, payment per-currency, balanced journal and restored RLS/grant. Test cleans its own archive and fresh target. DB dump alone does not include separate object storage/provider secrets or cluster roles. Never restore test into production.
- Ctrl+C stops only tracked child processes, PostgreSQL cluster and its own temporary path; all synthetic changes discarded. Prior SalesSathi unchanged. Rollback code via previous checkpoint in separate folder and fresh local DB; never replace live data. Production encryption/storage/retention/restore and cutover need explicit separate approval.
- Port busy: separate environment, no unrelated kill. Build missing: prepare. Health 503: inspect only private local logs. Login: check correct role and sample address; do not weaken auth. Simulator OFF: explicitly choose synthetic demo mode. Unexpected errors: record exact screen/error, never include credentials.

## Launch gate — separate approval required
| Gate | Current state | Remaining actual proof/approval |
|---|---|---|
| Hosting/identity | Local-only | Compatible hosting and HTTPS, secure cookies/host allowlist, secret management, private staging, approved budget |
| Native | Official template/toolchain verified, final build outcome separate, no iOS physical test | Signed install/device, secure approved reachable endpoint, iOS signing/device, accessibility |
| Payment/settlement | Default-off local signed synthetic only | Licensed merchant/gateway/KYC/sandbox proof, split settlement/refund/webhook/reconciliation and approval for fees; no secrets in chat |
| Shipping/international | Synthetic BD/US quotes, exact currency only | Real courier approval/sandbox, real rates/tracking/returns, HS/duties/tax and consumer eligibility |
| Legal/privacy | Fictional records, no real KYC/provider | Entity/seller agreement/terms, refund/dispute/consumer policy, privacy/retention/export/deletion, consent, scanned private storage, jurisdiction-specific legal review |
| Security/ops | Local RBAC/RLS/BFF/restore, bounded metrics; tooling advisories remain | Independent penetration test, vendor-compatible security updates, production logging/alerts/SLO, encrypted backup restore, incident rollback and limited cohort |
| Scope | Core local dev workflows checked; 35-row traceability distinguishes partial features | Full localization/accessibility/SEO, real media upload, follow/seller rating, advanced analytics, actual carriers/KYC/providers/devices where specified |
No activation, cloud/public domain, real gateway, fee, customer contact, production data or legacy migration is authorized by this QA package.
