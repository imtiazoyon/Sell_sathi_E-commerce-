# SalesSathi Market
Customer storefront and Seller Center for the independent SalesSathi E-commerce sample catalog. The companion SalesSathi Controller manages Market through scoped APIs; **Market owns the products, inventory, orders and customer conversations**. The Controller's database is separate.

This storefront uses native JavaScript modules, CSS and Supabase RPCs. Cloudflare Workers serves static assets. The current catalog is synthetic. Customer AI replies are handled by the Controller Worker; Human replies and approved chat-order drafts use the same private Inbox. Real online payment, shipment and Meta channel activation are not enabled by this repository.

## Start here
```sh
npm ci
npm test             # isolated DB and unit regression
npm run test:db      # SQL security and business rules
npm run test:unit    # structure, analytics, SEO
```
Optional browser tests:
```sh
npm install --no-save --package-lock=false playwright@1.49.1 @sparticuz/chromium@131.0.1
npm run test:browser
```
For a locally installed Chromium, set `COMMERCE_CHROMIUM` to its executable. Tests use sample fixtures, a local PGlite database and intercepted requests. No production account, credentials or data are required.

**Do not use the production endpoint for local experiments.** The default public config points to the hosted sample project; merely using a preview hostname does not isolate its database. See [development and troubleshooting](docs/development.md) before opening a local frontend.

## Find the code
| Responsibility | Location |
|---|---|
| Entry point, navigation, events, initial session and refresh | `web/app.js`, `web/modules/main.js`, `web/modules/app/` |
| Shared API, account session, state and UI helpers | `web/modules/core/` |
| Storefront browsing, product details, variants, engagement | `web/modules/storefront/` |
| Buyer login, cart, checkout, saved addresses | `web/modules/customer/` |
| Seller dashboard, product editing, orders, coupons, analytics, settings | `web/modules/seller/` |
| Customer/seller messages, replies and chat-order drafts | `web/modules/inbox/` |
| Styles (ordered in the stylesheet entry point) | `web/style.css`, `web/styles/`, `web/engagement.css`, `web/saved-addresses.css` |
| Database schema, historical migrations and sample seeds | [backend/README.md](backend/README.md) |
| Local test suites | `tests/` and scripts in `package.json` |
| Hosting/security headers | `wrangler.jsonc`, `web/_headers` |

Flat legacy module URLs remain compatibility re-exports; change the canonical modules instead. Do not import state/session files with version query strings or duplicate their initialization.

## Deployment
Production branch is `main`. Keep repository root as the build root and deploy with `npx wrangler deploy`. Assets are configured in `wrangler.jsonc` and root storefront/deep links remain unchanged. Deploy only after test/review and a coordinated migration if needed. This organizational refactor requires **no migration or database updates**.

[Prior release notes](docs/release-history.md) are retained for historical context; old paths and capabilities in those notes describe earlier releases, not the current architecture.
