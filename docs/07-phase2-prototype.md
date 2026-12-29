# Phase 2: design system and working local prototypes
**Scope:** implementation of design system, navigation/screen prototype, not marketplace business logic. All sample storefronts, artwork, numbers and interactions are illustrative. No authentication, seller approval, stock/order/payment changes, provider access, external data or deployment. Existing SalesSathi single-store Market, Controller, native hotfix and disabled AI routes untouched.
## Monorepo
- `apps/customer-mobile`: Expo Router TypeScript React Native components (View, Text, Pressable, Image, ScrollView, safe-area); no application WebView. Five native tabs, sample cart badge, local-only product variant/wishlist/cart presentation, categories/discover search/filter, product detail, storefront, Account, onboarding and auth-design routes. Checkout/order/payment/privacy/support/notifications etc route to explicit non-mutating design templates. No onboarding persistence or actual account workflow. All financial amounts are whole-BDT illustrative labels only, not server quote or domain calculations.
- `apps/seller-web`: independent Next App Router + TypeScript + Tailwind web shell, 12 named section routes plus root. Verification, profile, products/inventory, assigned orders, analytics, wallet, withdrawals/payout and support navigation. Real role/tenant isolation is Phase3, current preview not production auth.
- `apps/admin-web`: independent Next + TS + Tailwind web shell, 15 named module routes plus root, operator seller/product moderation, order, finance, payout/reconciliation, marketing/support/disputes/reviews/settings/security/audit navigation. Representative non-mutating forms and tables. No operator privilege grant. 
- `packages/design` typed source from `design/tokens.json`; React Native primitives and owned web components (Button/Card/Pill/Empty/Loading/Shell/field/table); Tailwind CSS and accessible component conventions. shadcn-style source ownership, no shadcn CLI/registry-generated components claimed. SVG web nav icons and Expo Ionicons. `packages/i18n` extensible English/Bangla dictionary with localized core home and navigation; not full bilingual screen/content parity until later phases. `packages/prototype` clearly static sample data only, no actual business metrics. Original generated vector-like product placeholder raster illustrations created locally, not real SKU photographs. 
- `contracts/screens.csv` remains complete planned 58-screen map; not a count of completed UI. Mapped implemented prototype routes: customer root and categories/discover/wishlist/account, product/[id], store/[slug], cart, onboarding, auth/[mode], preview/[section]. Seller/admin route registry present in packages/prototype and their dynamic section routers. Deeper per-record editor, order/refund, support, detailed moderation/payout forms, real state and role flows remain later phases.
## Dependency decisions
Validated public Expo 58.1.5 package bundledNativeModules matrix: RN 0.88.2, React/React DOM19.3.0, Expo Router58.1.2, RN web0.21.4, screens4.31.0, safe-area5.11.1, Expo linking/constants/metro runtime compatible pins. Fixed mismatched RN Metro peer by pinning 0.88.2. Next16.5.3, Tailwind4.3.5, TypeScript5.9.3. PNPM 11.25.0 lockfile with integrity hashes; no peer issues after fix; no package postinstall scripts intentionally invoked in original isolated install. Actual Next and Expo builds verified; dependency install may require public registry. Prisma/postgres/auth/API are intentionally not installed or implemented yet.
## Reproduction
Run from checkpoint root with Node24 and pinned pnpm11.25:
```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm peers check
pnpm -r typecheck
node tests/check-phase1.mjs
node tests/check-phase2.mjs
# Build via local pinned binaries, avoid concurrent package installs/auto relink
(cd apps/customer-mobile && EXPO_NO_TELEMETRY=1 node node_modules/expo/bin/cli export --platform web)
(cd apps/seller-web && NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build)
(cd apps/admin-web && NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build)
# Browser QA uses authorized local Playwright/Chromium fixture dependency location.
# Set PLAYWRIGHT_REFERENCE to an absolute path to a package.json in a local project
# containing playwright and @sparticuz/chromium (when not using this test workspace).
node tests/responsive-browser.mjs
```
Native JS platform export only via `node node_modules/expo/bin/cli export --platform android` or `--platform ios` under customer app; not signed APK/IPA nor physical execution. 
## Verified
- Actual TypeScript compile all three apps passes; pinned package peer dependencies clean, lock file intact.
- Actual Expo web export and Next optimized local builds pass. Browser test serves built assets, never launches production site. With final screenshot fixes, 360×800, 375×812, 390×844, 393×873, 412×915 and 430×932 checked for horizontal overflow. Measured two-column cards share row, square product image and 3:4 hero example, 44px minimum tested cart touch. Buyer product variant preview, local basket, checkout disabled, filter, loading/empty/error/retry and Bangla home render tested. Seller/admin 360/768/1024/1440 widths, actual mobile menu navigation, desktop keyboard skip, scoped route screen rendering, read-only and disabled actions. No external browser request, page JS errors or production connection. 20 actual screenshots saved. Visual inspection identified RN web intrinsic image height bug and glyph fallbacks; corrected constrained images and replaced web nav glyphs with SVG paths, rebuilt and retested. Selected contrast pairs measured 6.64–14.76 (minimum required 4.5).
- Accessibility checks are representative not full audit; native device screen readers, large OS font sizes, reduced-motion behavior on physical hardware and complete web accessibility remain Phase11. 
- Actual Android/iOS device/emulator unavailable; Android and iOS platform-specific Hermes JS bundle exports both passed (metadata and HBC produced). These exports are compile-only, not Gradle/iOS signed build or native runtime. No APK/IPA delivered. 
- Optional image demo in user's source spec unavailable as image; measured design instructions fully applied, no attempt to copy competitor.
## Remaining
Phase3 actual PostgreSQL/Prisma, secure API, verified identity, tenant/object authorization, database migration/test seeds; no live credentials or old DB reuse. Later phases implement real workflows/ledger/provider integrations and full final test. User intends one final test, so this is internal checkpoint only.
