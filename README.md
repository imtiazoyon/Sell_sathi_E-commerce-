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
- `web/` browser frontend (buildless HTML, CSS, JavaScript)
- `backend/schema.sql` consolidated fresh-lab database schema including photo upload support
- `backend/seed-0.sql` through `seed-9.sql` 500 sample products
- `backend/public_catalog.sql` read-only public sample browse RPC
- `tests/backend.mjs` isolated PGlite regression test
- `wrangler.jsonc` deployment configuration for a separate Cloudflare Worker

The existing production SalesSathi repository and database are separate and are not touched. Frontend contains only the lab's publishable key (not a Supabase secret or service key). Do not run these migrations against the main project.

## Local tests
Run `npm ci` and `node tests/backend.mjs` for isolated synthetic regression. Serve `web/` over localhost to try the frontend. The deployed lab backend is separately provisioned; no build step required. For an independently owned Cloudflare Worker, connect this repository, branch `main`, root directory repository root, deploy command `npx wrangler deploy` (assets are configured in wrangler.jsonc).

## Pilot boundaries
This version is a demonstration of in-site business operations, not a real store. Demo data is 7-day scoped, 30 active workspaces maximum, no actual purchases or customer information. A future production version needs normal verified user accounts, admin membership management, real role-scoped customer records, transactional payment provider integration, abuse controls, retention policies and official API review. Seller approval is required before real actions.
