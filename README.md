# SalesSathi Market

A separate marketplace prototype inspired by the shopping flow of Daraz Bangladesh, with original SalesSathi branding. This repository is **not** affiliated with Daraz.

## What's included
- Live Supabase test catalog: 500 products in 24 categories (194 base products from the public [DummyJSON products API](https://dummyjson.com/docs/products), expanded with clearly labeled synthetic variants). Prices are illustrative BDT values, images are sample thumbnails from DummyJSON, not Daraz listings.
- Responsive storefront, categories, search, sorting, flash deals, related-product suggestions, cart and mock checkout.
- Verified email/password buyer accounts with full name, registration, verification link, password reset, and server-checked administrator role. One shared test catalog with separate user-order visibility; account login uses Supabase Auth. One customer-facing login for verified email accounts. Supabase determines the role and authorized sellers automatically open Seller Center; public buyers never see separate admin or access-code login controls. Existing isolated workspaces and their SQL regression coverage remain intact, but the storefront no longer exposes or restores legacy browser access codes. This is a pilot, not a live payment or fulfillment service.
- Admin panel: add/edit products, compress and upload up to ten sample JPEG images, toggle product visibility, Delete products from both catalog and admin (preserve past order records and clear deleted photo data), update storefront banner/announcement, pause checkout in maintenance mode, confirm/cancel orders, mark mock payment, inspect audit log.
- Rule-based agent: read metrics and propose product/order and website-settings actions. The owner must approve changes. No real AI inference, ad spending, messaging, shipping or payment integration.
- Server-side checks: isolated workspaces, private RLS tables, capability-scoped RPCs, idempotent mutations, stock reservation and cancellation, captured prices, stale edit rejections, and bounded test sessions. Verified accounts store a name and email via Supabase Auth; do not enter real payment or delivery information.

## Project layout
- `web/index.html` shared page shell; `web/style.css` shared responsive design.
- `web/app.js` tiny compatibility loader; `web/modules/main.js` initializes the app, routes views and dispatches events.
- `web/modules/config.js` environment endpoint, publishable key and storage namespace.
- `web/modules/state.js` shared session/UI state and persistence; `web/modules/ui.js` shared formatting, modal and notification helpers.
- `web/modules/auth.js` single verified-account login, registration and account view; `account-session.js` handles Supabase Auth tokens, verification redirects, refresh, logout and password recovery.
- `web/modules/catalog.js` storefront, categories, search, filters and sorting; `web/modules/hero-art.js` hero artwork.
- `web/modules/products.js` cards, details and related products, admin create/edit/hide/delete, image compression.
- `web/modules/cart.js` cart quantity, removal and checkout.
- `web/modules/orders.js` order history and admin order actions.
- `web/modules/admin.js` seller center layout, product table, dashboard metrics.
- `web/modules/settings.js` storefront banner, announcement and maintenance settings.
- `web/modules/agent.js` rule-based commands, chat and approval.
- `web/modules/api.js` backend RPC, refresh and mutation calls.
- `tests/browser.mjs` isolated browser integration smoke test (optional test dependencies).
- `backend/schema.sql` consolidated fresh-lab database schema including photo upload support
- `backend/seed-0.sql` through `seed-9.sql` 500 sample products
- `backend/public_catalog.sql` initial read-only public sample browse RPC
- `backend/account_auth.sql` apply once **after** schema, seeds and initial public catalog; creates shared test store, verified-account RPCs and disjoint buyer order access; preserves legacy demo workspaces.
- `tests/accounts.mjs` checks verified names, role spoof protection, order isolation, shared inventory, and anonymous denial; `tests/accounts-browser.mjs` tests registration/login/profile flows with synthetic Auth and real isolated PGlite SQL.
- `tests/backend.mjs` isolated PGlite regression test
- `wrangler.jsonc` deployment configuration for a separate Cloudflare Worker

The existing production SalesSathi repository and database are separate and are not touched. Frontend contains only the lab's publishable key (not a Supabase secret or service key). Do not run these migrations against the main project.

## Local tests
Run `npm ci` and `npm test` for isolated SQL regression. For a Linux headless browser rehearsal, install optional pinned test tools with `npm install --no-save --package-lock=false playwright@1.62.1 @sparticuz/chromium@158.0.1` and run `node tests/browser.mjs`, `node tests/accounts-browser.mjs` and `node tests/chat-browser.mjs`. The browser test uses a synthetic localhost RPC bridge into PGlite, blocks every external request, and does not touch the hosted database. Serve `web/` over HTTP(S), not a file URL, to try the frontend (native ES modules). Normal frontend builds have the hosted lab endpoint in `config.js`, including Cloudflare branch previews; a preview hostname alone is not database isolation. No build step is required. For an independently owned Cloudflare Worker, connect this repository, branch `main`, root directory repository root, deploy command `npx wrangler deploy` (assets are configured in wrangler.jsonc).

## Pilot boundaries
This version supports real verified accounts and in-site management, but orders and payments are previews only. Legacy isolated data remains 7-day scoped. No actual payments or delivery occur; a future production release requires public email delivery, admin lifecycle/retention processes, payments, abuse controls and official API review. Seller approval is required before real actions.

## Authentication setup (commerce-lab project only)
Keep Email provider and Confirm email enabled in Supabase Authentication. Set the Site URL to the deployed Commerce Lab Worker URL and allow that exact URL (including trailing slash) in Redirect URLs. The built-in email sender is restricted to project team addresses; configure an authorized custom SMTP service or Send Email Hook before allowing public signups. No SMTP credentials belong in this repository.

Administrator role is granted only to an explicitly approved and verified Supabase Auth user's exact UUID in the private `commerce_lab.account_admins` table by a trusted project operator. Never assign roles based on email supplied by the client, user-editable metadata or a public default password. After signup and confirmation, verify the exact email and UUID in the Supabase dashboard; only then insert that verified UUID. Do not use another person's address or share credentials. A lost or exposed password should be reset before granting production privileges.

## In-app customer support Inbox
The verified-account Market store has a private text conversation per buyer. Authenticated buyers can send messages only to SalesSathi support; admins can list customer conversations and reply. Supabase verifies the current email and role on every request. Messages use retry keys, rate and pilot capacity limits, and 50-row history pagination. The interface refreshes every four seconds while open; it does not claim online presence or read receipts. Emoji text is supported; no attachments, voice calls, Meta messaging or AI auto-replies. Do not enter sensitive payment data in this test store. Apply `backend/account_chat.sql` once after account_auth.sql; run `node tests/chat.mjs` and `node tests/chat-browser.mjs` for isolated buyer/admin security and mobile chat checks.

### Checkout preview (no monetary transactions)
The verified buyer selects Cart → Proceed to checkout, fills recipient name, Bangladesh mobile, district, upazila/thana, street address, optional postal code and delivery notes, reviews items and total, and acknowledges preview-only checkout. Cash-on-delivery and online simulation are available. An online simulation can be approved, declined, or cancelled; the last two never create an order. An approved simulation reserves stock but **does not mark the order paid**. No bank/wallet/card credentials, real payment gateway, delivery, or shipping fee are used. Use fictional recipient details in preview.

Apply `backend/account_checkout.sql` after the existing account schema before publishing these web assets. It adds nullable delivery/payment fields without changing historical rows, enforces server-side validation and existing buyer role, stock/price checks and replay protection; order details are only in the authorized buyer/admin snapshot. Do not publish code before reviewing and testing the database upgrade. Existing admin record-preview-payment workflow remains preview-only.

PortPos Sandbox is a separate future integration requiring authorized sandbox App Key/Secret Key held server-side. The official API docs are https://developer.portpos.com/documentation-v2.php. It must verify the server-side invoice/IPN, amount and order reference before recording payment, and must never interpret this simulation or a browser redirect as an actual payment.

### Customer Inbox AI pilot
A customer sends a message using a single send arrow in the signed-in Inbox. A plainly disclosed automatic AI reply is attempted for new buyer messages; human support may reply in the same thread at any time. AI replies are labelled “SalesSathi AI”; seller replies are labelled “Human”. The main SalesSathi Worker uses a private writer secret and a one-shot buyer-message claim. Apply `backend/customer_ai_chat.sql` only in a coordinated release. The customer AI remains unavailable until the server secret and database enable flag are configured. No shopper-supplied sender role, private checkout data, payment data, or existing human chat history is sent to the model. Human support remains available when AI is disabled, fails, or reaches the Free quota.

### Human-priority timer
New human seller messages automatically take priority for two minutes. A buyer follow-up within that window is queued for two minutes from the buyer message; a human reply cancels the pending question. The worker checks due questions every minute even if the buyer closes the browser (normally a 2–3 minute wait, plus model latency or queues). Only the latest unanswered question is queued, never historical messages. Existing AI claim and completion are serialized with seller message writes; a human reply while AI is generating suppresses that reply. AI quota or provider failures leave the message available to human support. Apply `backend/customer_ai_timer.sql` before activating the scheduled Worker; no new secret or paid service is required.

### Phase 1: sample COD fulfillment (preview, not live courier/payment)
The 500 sample products remain in place. Their numeric IDs serve as sample SKUs.
After the existing account checkout and Inbox migrations, apply
backend/phase1_fulfillment.sql to the **Market** project only. The coordinated
Market and SalesSathi Controller frontend release uses the same authenticated
Market orders; it never copies data into the main project. The migration keeps
earlier preview orders and online simulation working without changing their
historical totals or status. Apply DB migration before deploying the two frontends.

COD checkout explicitly acknowledges the preview. Illustrative server-validated
delivery fees are ৳60 for Dhaka district and ৳120 for all other districts; there
is no real delivery quote or charge. The order records item subtotal separately
from fee and total due. Admins confirm, pack, dispatch a generated DEMO tracking
number, mark delivered, and record simulated COD collection. Buyers may cancel
before packing or request a return after delivery; admin receives the return,
explicitly chooses whether saleable stock is restocked, and records a simulated
refund if money was previously marked collected. State transitions, ownership,
price, stock, repeat requests and payment flags are enforced server-side.

Order updates and timelines are shown in the authenticated buyer/seller views
(the visible Market Orders view refreshes via a scoped orders-only RPC).
Download a selected order's printable demo invoice/receipt; no private address
is placed in the downloaded document. No push/email/SMS or real carrier
integration is claimed. The new Bangla demo policies page does not constitute
approved merchant terms. See [production readiness](docs/production-readiness.md)
for external business, courier, security, backup and launch gates.

Tests: npm test now includes the Phase 1 synthetic COD and isolated backup/restore
suite. tests/browser.mjs exercises the new small-screen checkout, fee quote, lifecycle,
tracking, invoice, return and refund with the real isolated SQL; the main repository's
tests/market-control-local.mjs exercises the same order from both sites.

### Phase 2: variants, engagement, coupons, saved addresses and analytics (sample only)
The existing catalog and order records are not reseeded. Every SKU has independent
stock and price. Admins may link existing or newly saved SKUs with optional
family/size/color labels; checkout checks the selected variant against current
server metadata as well as price and stock, and order lines retain the option
snapshot. A stale grouped SKU requires review. No size/color values are invented.

Verified buyers can save active SKUs to a private wishlist and rate a product
from their own delivered sample order using 1–5 and a fixed feedback topic.
Public reviews display only aggregated **demo** feedback, never buyer names or
order numbers, and are separate from the catalog's illustrative ratings.
The private buyer-only address book supports opt-in save, edit, delete, and
explicit selection at checkout (up to five sample addresses). Saved addresses
are not shared with sellers or AI; the chosen address becomes the historical
order address only at checkout.

Seller-issued coupons are sample COD only: one code per checkout, fixed or
percentage discount on item subtotal, minimum subtotal, optional cap, Bangladesh
date range, per-buyer and overall use limits. The server quotes and revalidates
the exact SKU/cart and coupon revision inside the atomic checkout. The original
item subtotal, captured coupon discount, delivery fee and total due are distinct.
An order consumes one redemption even if cancelled or returned, with captured
discount retained for invoice/refund preview. No coupons are seeded or activated
automatically. No payment gateway, real collection or shipment is implied.

Both Market Seller Center and the connected SalesSathi owner Controller have
variant/coupon management and date-range analytics, from the same Market data.
Analytics gives dated, recorded net merchandise value, coupon discount, shipping
fee, demo recorded totals, refunds, dated SKU units and current low stock.
Known payment date is necessary for dated sales; older paid orders without a
known payment timestamp are listed separately. Stock observations are not a demand
forecast. Main Owner Agent receives these non-private amounts and variant facts
through the existing scoped tool boundary.

Apply after Phase 1, to the separate Market Supabase database only, in this order:
backend/phase2_variants.sql, backend/phase2_engagement.sql,
backend/phase2_addresses.sql, backend/phase2_coupons.sql.
The coupon migration wraps the Phase 1 account action so variant and coupon
checks apply before checkout, while old successful requests remain replayable.
Upgrade the schema before the two coordinated web releases; do not use a
production database to run tests. npm test includes the Phase 2 isolated SQL and
analytics tests. Additional phase2-*-browser.mjs scripts exercise the integrated
features in local Chromium, and the main repository market-control-local test
exercises both websites with independent synthetic auth/database fixtures.

SEO/share metadata is prepared, but sample pages remain noindex; no fake sample
listings are submitted to search engines. No custom domain or paid service was
registered. See docs/domain-and-seo.md for the future owner-approved domain and
real merchant SEO launch checklist. Real payments are intentionally deferred.

### AI-assisted sample COD orders from the Inbox
Apply backend/chat_order_drafts.sql to the Market project only after Phase 2.
The central SalesSathi Worker still reads only the public active product catalog
for customer AI. It may propose up to three distinct exact SKUs and quantities;
each proposal must be grounded in the current catalog, and the server rechecks
price, active status, variant metadata, stock and maintenance. The model is never
allowed to create an order, collect money or enter delivery details. Already
placed/pending order questions go to My Orders or human support.

The writer-secret-guarded immediate and scheduled completion RPCs attach a private,
30-minute proposal to a newly saved AI reply. Human priority, signed-in identity and
the prior claim rules remain enforced. A new draft replaces an older pending draft;
proposals neither reserve nor decrement stock. The buyer sees Review order in the
same chat and opens a prefilled review checkout for the proposal, separately from
the normal shopping cart. The buyer explicitly enters fictional delivery details
(or chooses a private saved sample address), reviews fee and optional coupon,
acknowledges preview-only terms and confirms COD. The authenticated server calls the
existing atomic order checkout and updates the draft with a single order ID.
Exact retries or a duplicate button click cannot create a second order; stale,
expired, superseded, foreign-account or forged drafts are rejected. Resulting order
history and both seller views identify an AI-assisted order. The normal seller
confirmation/packing/shipping/refund lifecycle remains unchanged.

No paid model, real money, courier booking or personal information in chat is
required. Run npm test for SQL regression including chat-order-drafts.mjs;
the main repository tests/chat-order-draft-worker.mjs verifies grounded mock model
output and immediate/scheduled completion paths, and tests/chat-order-browser.mjs
uses the actual Market and Controller interfaces against isolated local SQL.
Actual authenticated hosted model/order smoke-test requires an authorized account
and is distinct from these mock-inference tests.

### SalesSathi Controller phase 1 extension

After chat_order_drafts.sql, apply these Market-only migrations in this order:
controller_agent_order_guard.sql, controller_ai_instructions.sql,
controller_inbox.sql, controller_notifications.sql (all under backend/).
They add a stale-order approval guard, owner-configured constrained AI response
profiles, per-admin unread watermarks and private selected-buyer history,
and a read-only scoped notification feed. No existing data is deleted, and
the customer storefront continues its original behavior. Buyer order drafts
also require explicitly grounded quantities in the Controller Worker.
No payment gateway, real courier, push subscription or Meta authorization.
The Controller repository docs/controller-phase1.md describes UI and isolated
SQL/Worker/browser verification.
