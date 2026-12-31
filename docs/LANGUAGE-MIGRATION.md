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

## Stage 7 — product details, variant quantity, cart and checkout lines

The product details dialog, related product cards, variant buttons, quantity
price, cart and checkout item lines now render as real React components from
the shared `src/ui/catalog.tsx` bundle. The existing design/classes and
delegated events are retained. React owns separate storefront, detail, cart
and checkout-line roots; closing or switching the dialog first restores the
existing close control, then unmounts the detail. The review/wishlist fetcher
continues to own one stable engagement island, retaining the original
account/role/epoch checks. The checkout address, coupon, confirmation and
seller variant editor are still legacy UI and server-authoritative.

`src/catalog/shopping.ts` is the strict selection policy with a standalone
generated browser module. It validates exact visible SKU, numeric id,
quantity, current stock, unique variant selection, recovered local cart,
and stale quick-buy price. An unavailable item remains removable instead of
silently being checked out. Its canonical checkout lines preserve exact
server price/variant fields; a frozen AI draft remains separate from cart
and quick buy. Existing sample COD / coupon / online simulation RPCs still
recompute and validate all quotes. No new server write or paid provider has
been introduced. Mock browser and disposable local SQL fixtures are the
test boundary; no live orders, payment, or delivery.

The expanded saved-address browser regression also reproduced a pre-existing
loading bug on the untouched Stage 2 checkout. Reading identical stored
credentials allocated a new session object each time, invalidating the private
address cache identity during its own fetch. The typed session helper now
reuses the object only when all credential, expiry and recovery fields match;
actual account/token changes and logout still invalidate caches. This fix is
development-only alongside the migration. The older product-link fixture now
returns empty synthetic call metadata for the current background call polling,
without contacting a voice service.

## Stage 11 — Customer and seller Inbox

The whole actual Inbox shell, sidebar, conversation header, message timeline,
call summary, draft card and composer are React components in
`src/ui/inbox.tsx`. The router mounts the root and the existing delegated
controller still handles send, call, emoji, navigation, pagination, and explicit
buyer checkout. Polling retains the same textarea element and the user's draft
and focus. Older-message prepending preserves the visible scroll anchor;
conversation switches reset and restore the appropriate draft. Leaving the
Inbox unmounts the root before another view replaces the DOM.

`src/inbox/model.ts` narrows unknown thread, text, send receipt, and call
history values into typed records. React renders message text literally; only
the exact recognized Market product URL in an AI reply becomes an anchor.
The separate call timeline uses caller direction, including legacy buyer AI
records; an ID appearing in both sources prefers the explicitly routed record.
Invalid draft records and non-AI messages cannot produce a review action;
only a buyer can review a valid unexpired pending sample draft. The existing
server checkout validation and human-priority behavior are unchanged.
Account generation and thread version guard pending reads and receipts even
after a same-email sign-in; the chat RPC checks scope again after token
acquisition and before retry. No raw voice or transcript storage was added.

Use `npm run build:typed`, `npm run test:migration`, and
`COMMERCE_CHROMIUM=/path/to/chromium npm run test:inbox:browser` for the local
fixture checks. The React browser harness covers both roles, trusted links,
literal text, call placement, buyer draft controls, polling/focus, older scroll
anchor, thread switches, stale same-email responses and three viewport widths.
Provider calls and account/call data are mocked or disposable local SQL.
The generated React bundle is not committed. Remaining areas (auth/checkout
screens, seller tools, and portions of call logic) still need migration.
No production config, deployment, hosted record, provider setting, or APK
was changed.

## Stage 15 — checkout, address editor and buyer coupon

The whole delivery checkout now renders as React in `src/ui/checkout.tsx`.
The existing CheckoutLines component is composed directly from the same
Stage 7 source, with no parallel line renderer. The buyer-facing coupon
block, account-only saved-address list/editor and optional checkout picker
are React components. The router unmounts the address root before replacing
its parent and unmounts the checkout root when leaving checkout or changing
account context. Equivalent checkout renders keep the input DOM/focus and
explicit form draft, while a different selection gets a new key and preview
confirmation. Account-view refresh keeps the address editor draft and focused
field. No saved address is selected automatically.

`src/customer/delivery.ts` supplies the single frontend original 64-district
allowlist, Dhaka/other sample fee rules, exact seven-field delivery payload,
typed address records and revision receipts, date-independent sample
payment method/explicit preview confirmation, coupon code/quote/line
fingerprint and safe order receipt. It rejects invalid/foreign fields and
projects only expected address fields. Existing SQL independently recomputes
the fee, price, stock, coupon and order. AI-assisted drafts remain sample
COD only, Buy Now stays separate from the cart, and a simulated declined or
cancelled online payment creates no order. No gateway or actual shipment
is connected.

The transient address/coupon/checkout guards incorporate the explicit
session generation and verified identity; account change or detached view
cannot apply an old private response. The existing Stage 7 equivalent
session-envelope reuse remains unchanged; a same-account token rotation
does not erase the draft. Checkout/coupon/address requests recheck their
scope after credential acquisition and response. Malformed order receipts
do not clear the retry key. No address or payment information is added to
browser storage or AI context. Existing server permissions and guarded RPC
routes remain authoritative.

Run `npm run build:typed`, `npm run test:migration`, and the local browser
checkout/address/coupon/catalog/account/order-draft fixtures with the
isolated SQL database and synthetic accounts. None contacts a real payment,
customer, courier or provider. The generated React bundle is not committed;
production and signed APKs remain unchanged. Auth and order-list presentation
and seller administration remain for later slices.

### Stage 16 — Market authentication, account and order views
- Actual React customer sign-in/register/recover/resend/reset forms and account view; password-eye wrapper is React-owned so the legacy mask observer cannot relocate managed nodes. Password fields are uncontrolled and masked by default/submission; no password values are retained in the view model or stored.
- Typed authentication form projection rejects inconsistent recovery mode, invalid length/confirmation and client-supplied role. Existing provider and verified SQL membership checks remain unchanged.
- Shared React order list for the account and Seller Center with typed order, item, fulfillment, tracking and address projections, preview-only invoices, role/state-specific action matrix, and selected-order-only export. No new database schema, grants, payment, fulfillment or auth provider changes.
- Account generation, token subject, email and role guard order mutations and polling; stale or malformed snapshots do not enable order controls. Existing SQL remains the authority for ownership, idempotency and fulfillment.
- Local tests use synthetic auth and isolated SQL only. No actual email, shipment, payment, production deployment or hosted account access.

### Stage 17 — Market seller catalog and editor
- Seller Center shell, tab navigation, summary metrics, searchable paginated catalog (including hidden SKUs), product add/edit and separate variant form now mount actual React components. Analytics/coupons/agent/maintenance continue in isolated legacy panels until their respective migration; the seller order panel uses the Stage 16 React order list.
- Strict TypeScript seller product/revision projection, typed editor form, variant request/receipt validation, photo limits and safe image display, account-generation and seller-role checks. Modal roots unmount before parent replacement or close; asynchronous photo previews ignore stale readers. Existing JPEG compression and server-authoritative revision/stock, hidden SKU, deletion and photo limits are retained.
- No new database actions, schema, grants, hosting or provider calls. The SQL is still authoritative; explicit confirmation is required for hiding/showing/deleting an item and stale edits must be reopened.

### Stage 18 — Market wishlist, reviews and analytics
- React product-detail engagement island and wishlist page with projected aggregate ratings, verified buyer eligibility and exact-SKU actions. Keep public feedback aggregate-only, avoid forwarding private response fields, require an eligible order and enumerated feedback, and verify returned mutation receipts. Scope and live-node guards prevent delayed responses from painting another account or reopening a closed product. Child roots unmount before the parent dialog/page.
- Strict TypeScript analytics computation and React charts/tables preserve Dhaka recorded payment-date semantics, coupon/fee separation, refunds and returned/cancelled exclusions. Unknown payment dates remain separately counted; invalid records are excluded rather than presented as known revenue/stock. Deterministic valid-snapshot parity against the preceding JavaScript implementation checked across 7/30/90 days.
- No schema, permissions, actual payment, service provider, hosted data or production deployment changes.

### Stage 19 — Market seller coupons, maintenance and Quick Actions
- Actual React admin coupon list/edit, maintenance/audit and rules-only Quick Actions views replace the remaining legacy Seller Center HTML panels. Admin coupons share the server’s code, percentage, monetary cap, Dhaka calendar date span, use limit and expected revision constraints; receipts must match the exact requested code/revision. Buyer coupon quote, discount and checkout RPC behavior is unchanged.
- Typed storefront settings projection keeps existing defaults and explicit save, excludes unrelated audit/result fields and validates the server's update receipt. Quick Actions is still deterministic, not AI: typed commands return a proposed action and immutable-by-convention snapshot-specific payload; only owner approval sends the mutation. Cancel sends no mutation. Seller/account generation guards prevent stale results from reaching a different account. Existing preview totals and reporting-period wording are unchanged.
- React seller tool roots unmount before tab/page replacement, preserving the separate analytics and order roots. No Supabase schema/grant changes, hosted record reads, real payment, provider, deployment or signing.

### Stage 20 — Shared Market React runtime
- All eight previously independent React feature bundles now share a single production React/ReactDOM dependency graph, built from `src/ui/market-react.ts`. The build generates small named-export adapters at the existing feature URLs. No component logic, data rules, session permissions, DB schema, or live deployment changes.
- Verified exact existing runtime export names and identity across each wrapper and shared namespace; all root lifecycles remain separate. Deterministic `build:typed` / `check:typed` includes shared file and adapters; pure generated models retain their paths.
- Local Stage 19 versus Stage 20 React assets (sum of independently compressed files): raw 1,896,778 → 329,683 bytes (82.6% smaller); gzip level 9, 588,993 → 100,830 bytes (82.9% smaller). This is measured bundle size, not a claim of live load time, provider latency or total website size.

### Stage 48 — actual Market auth, saved addresses and delegated events
- Strict TypeScript owns authentication form behavior, private saved address scope, selection and checkout copy, and delegated app event dispatch. Existing React views and exact server contracts remain in place. Recovery-only password actions, role isolation, stale-account and detached-control guards remain explicit.
- Offline strict build and unit tests, synthetic registration/session restore/reset browser flow, private address browser isolation, storefront, Inbox and coupon/checkout browser checks pass. No hosted authentication, real customer data or live deployment.

### Stage 49 — storefront runtime
- Strict TypeScript coordinates the existing catalog React root, query filters, sort, pagination, product detail, modal scroll isolation and product link copy. The product detail remains an exact SKU.
- Verified review and wishlist interactions retain eligible-order checks, same-account route scope, and stale/detached UI guards. Browser module entry points only compose dependencies into typed runtime.
- Strict build, storefront and detail scroll at 320/390/1280px, isolated SQL review/wishlist, variant admin/buyer, deep-link and Inbox regression tests pass. No production deployment or hosted record changes.

### Stage 52 — seller runtime
- Strict TypeScript now coordinates seller identity/scope, product editor and JPEG photo validation, website settings and deterministic Quick Actions Agent. Existing React components and verified server authority stay unchanged; generation, role, approval, revision and receipt checks protect mutations.
- Offline build and migration suites, direct delayed-approval/scope test, broad isolated browser scenario, variant CRUD, coupon checkout and Inbox regressions pass. The tests use synthetic accounts and local SQL, with no provider or hosted data access.

### Stage 54 — coupons, orders and remaining seller navigation
- Strict TypeScript owns sample coupon quote/fingerprint/cache and seller administration, exact variant save and request key, order controls/inert invoice download, scoped order polling and seller tab/navigation/analytics. Existing server-authoritative checkout, permissions and React view components retained.
- Full migration tests, broad synthetic browser/isolated SQL, variants, sample coupon, saved addresses and Inbox regression pass. No real payment, customer data, production or authentication change.

### Stage 57 — core state, UI lifecycle and password eye
- Strict TypeScript owns the shared state initialization (cart only, legacy capability removal), renderer, busy/toast, modal/scroll/history and password visibility observer. Existing React views retain their lifecycle and private authentication data do not enter cart storage.
- Full strict suite, direct storage test, browser auth and password masking, detail scroll on three widths, full isolated browser/SQL, private addresses and Inbox tests pass. No actual hosted authentication or production changes.

## Stage 91 — final web runtime and regression audit

The Market business runtime is strict TypeScript and its feature views are React, with deterministic JavaScript emitted for browser loading. The tracked runtime inventory is explicit: 56 typed source files, 39 emitted JS files, 57 small compatibility adapters/re-exports (browser dependency wiring and DOM mount), and one static hero artwork module. These are intentional compatibility boundaries, not a claim that every handwritten JS file has disappeared. HTML/CSS, SQL, tests and build tools retain their appropriate formats.

Run npm run audit:runtime to check deterministic generated modules and classified tracked runtime paths. The full strict migration command, full DB + unit command, all ten migration browser suites and the five additional Inbox browser suites passed on local isolated PostgreSQL/synthetic Auth/mock provider fixtures. Coverage includes mobile/desktop storefront, auth/session, exact variants, coupons, checkout and saved addresses, engagement, deep links, shared AI demo consent, seven-second voice idle, output routing, call summaries, two-browser WebRTC with fake microphones, bidirectional messaging and no cross-tenant access. No real providers or live customer data were used. Physical handset sound and signed APK installation remain pending.
