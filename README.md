# SalesSathi Market — Commerce Lab

A separate marketplace prototype inspired by the shopping flow of Daraz Bangladesh, with original SalesSathi branding. This repository is **not** affiliated with Daraz.

## What's included
- Live Supabase test catalog: 500 products in 24 categories (194 base products from the public [DummyJSON products API](https://dummyjson.com/docs/products), expanded with clearly labeled synthetic variants). Prices are illustrative BDT values, images are sample thumbnails from DummyJSON, not Daraz listings.
- Responsive storefront, categories, search, sorting, flash deals, related-product suggestions, cart and mock checkout.
- Buyer and administrator access-code login. Start a private isolated demo workspace to generate separate high-entropy codes; each expires after seven days. Codes are hashed server-side; admin actions are not allowed for a buyer code. This is a **sandbox**, not a production customer-account system. The signed-in test owner can switch between roles in the same browser; separate browsers can sign in with the appropriate code.
- Admin panel: add/edit products, compress and upload up to ten sample JPEG images, toggle product visibility, Delete products from both catalog and admin (preserve past order records and clear deleted photo data), update storefront banner/announcement, pause checkout in maintenance mode, confirm/cancel orders, mark mock payment, inspect audit log.
- Rule-based agent: read metrics and propose product/order and website-settings actions. The owner must approve changes. No real AI inference, ad spending, messaging, shipping or payment integration.
- Server-side checks: isolated workspaces, private RLS tables, capability-scoped RPCs, idempotent mutations, stock reservation and cancellation, captured prices, stale edit rejections, and bounded test sessions. No real customer names, addresses, phone numbers or financial information.

## Project layout
- `web/index.html` shared page shell; `web/style.css` shared responsive design.
- `web/app.js` tiny compatibility loader; `web/modules/main.js` initializes the app, routes views and dispatches events.
- `web/modules/config.js` environment endpoint, publishable key and storage namespace.
- `web/modules/state.js` shared session/UI state and persistence; `web/modules/ui.js` shared formatting, modal and notification helpers.
- `web/modules/auth.js` admin and buyer login, demo workspace, session and account view.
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
- `backend/public_catalog.sql` read-only public sample browse RPC
- `tests/backend.mjs` isolated PGlite regression test
- `wrangler.jsonc` deployment configuration for a separate Cloudflare Worker

The existing production SalesSathi repository and database are separate and are not touched. Frontend contains only the lab's publishable key (not a Supabase secret or service key). Do not run these migrations against the main project.

## Local tests
Run `npm ci` and `npm test` for isolated SQL regression. For a Linux headless browser rehearsal, install optional pinned test tools with `npm install --no-save --package-lock=false playwright@1.62.1 @sparticuz/chromium@158.0.1` and run `node tests/browser.mjs`. The browser test uses a synthetic localhost RPC bridge into PGlite, blocks every external request, and does not touch the hosted database. Serve `web/` over HTTP(S), not a file URL, to try the frontend (native ES modules). Normal frontend builds have the hosted lab endpoint in `config.js`, including Cloudflare branch previews; a preview hostname alone is not database isolation. No build step is required. For an independently owned Cloudflare Worker, connect this repository, branch `main`, root directory repository root, deploy command `npx wrangler deploy` (assets are configured in wrangler.jsonc).

## Pilot boundaries
This version is a demonstration of in-site business operations, not a real store. Demo data is 7-day scoped, 30 active workspaces maximum, no actual purchases or customer information. A future production version needs normal verified user accounts, admin membership management, real role-scoped customer records, transactional payment provider integration, abuse controls, retention policies and official API review. Seller approval is required before real actions.
