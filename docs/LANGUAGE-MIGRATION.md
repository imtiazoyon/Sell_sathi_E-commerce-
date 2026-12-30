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
