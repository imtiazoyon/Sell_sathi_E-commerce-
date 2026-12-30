# SalesSathi modernization — Market web stage 1 (development only)

Baseline: `c6a0fb82dd734e1c8b3ad1e484019041e4da8964`.
This branch is a staged migration, not the production website and not a completed rewrite.
The production deployment config is intentionally omitted from this branch. Do not deploy it.

## What's converted
- `src/voice/idle-guard.ts`: strictly typed silence protection, hold and PCM energy.
- `src/voice/protocol.ts`: strictly typed Gemini wire validation, PCM encoding/decoding, bounded tool invocation, equivalent 24 kHz content-type spacing. Incoming JSON is treated as unknown before narrowing. Existing JavaScript API paths and names are preserved through generated modules.
- Source and generated output parity is checked by `npm run check:typed`. No actual Google access, account data, recordings, database changes or secret values.

## Build and tests
Node.js 24 tested. `npm ci`, `npm run typecheck`, `npm run build:typed`, `npm run check:typed`.
`node tests/voice-demo-protocol.mjs`, `node tests/voice-idle.mjs`, `node tests/voice-output.mjs`, `node tests/module-structure.mjs`.
For the actual Chromium fixture use compatible Playwright tooling, a local Chromium binary via `COMMERCE_CHROMIUM` and run `node tests/voice-idle-browser.mjs`. It exercises handoff, paused audio recovery, mock PCM, cancellation and the seven-second timeout with synthetic accounts and requests.

## Next gates
Migrate API/state/session and catalog types, cart/checkout/order validation, suggestions, Inbox and human/AI call state machines module by module. Replace frontend sections with React components preserving existing UX. Test account isolation, consent, paid preview labels, COD-only behavior, buyer/seller permissions, history, navigation, and actual phone sound. No production release before approval.

## Stage 2 — React storefront and typed access boundary
Stage 2 builds on the exact stage-1 commit `0c12df75778730a9728ceb1eef1f4e38eefd41de`; it remains development-only.
- `src/ui/catalog.tsx` is the actual mounted React storefront, including hero, category list, deals, filtered/sorted product grid, pagination, guest restrictions and shared product-card markup used in the product dialog's recommendations. No duplicate card HTML remains. Existing delegated navigation, search, cart and modal actions retain their role checks and history. Roots are explicitly unmounted before legacy page or modal replacement.
- `src/catalog/model.ts` narrows unknown catalog input to display-only product data, requires valid visible products and safe numeric IDs, deduplicates invalid repeated IDs, preserves existing filters and derives the safe image/variant-label helpers used by both React and the remaining legacy views. The model never mutates actual product or account records.
- `src/core/auth-storage.ts` types and validates persisted session envelopes. Normal sessions and tab-only recovery keep existing storage separation, refresh locks and logout tombstones; JWT subject is only an identity-change hint, not a server authorization mechanism.
- `src/core/http-json.ts` provides the shared typed JSON transport for the existing Auth/RPC adapters. Existing endpoints, publishable key, Authorization behavior, no-store caching and one-time account 401 refresh remain. Unrecognized response fields are not trusted error text. No database, RLS, provider, billing, or live settings change.
- `npm ci && npm run build:typed && npm run test:migration` verifies build outputs and fixture contracts. Run `npm run test:migration:browser` with the local Chromium toolchain as needed.
- React is pinned to 19.3.1; TypeScript remains 5.9.3; the generated browser bundle is intentionally not committed. Build it before serving the development preview.
- Remaining UI: the product detail body, authentication screens, cart/checkout/orders, inbox, seller tools and call UI are still legacy JS views. The session orchestration and RPC business logic also retain JS adapters. Do not claim the entire Market or Controller has been converted.
