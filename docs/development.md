# Developer maintenance guide

## Architecture and boundaries
- Browser entry: `web/index.html → app.js → modules/main.js`. App startup calls the router/initialization after registering delegated events, using shared state. The router owns page selection and deep-linked products (`?product=<id>`).
- Shared state is initialized once in `core/state.js`; verified auth session follows `core/account-session.js`. UI elements use `data-nav`, `data-form` and action data attributes handled by `app/events.js`.
- Network requests through `core/api.js` and feature-specific RPCs use server-validated identity; only the publishable key is in the web configuration. Keep any secret writer, service-role or connector credentials on the server.
- The Market database owns records. Its companion Controller has separate authentication/storage; it operates through Market's scoped RPCs, never by copying Market records. Server-side authorization is authoritative. Never derive administrative permission from UI state or shopper-supplied metadata.
- Human and SalesSathi AI share a conversation, are labelled separately, with human priority handled by the private timer queue. The scheduled Controller Worker performs the delayed AI check. A missing AI reply must not lose the buyer message or prevent Human reply.
- Styles are ordered layers in `web/style.css`. Preserve their order when editing responsive styles. Images referenced in `web/styles/` resolve relative to that directory.

## Local workflow
1. Install the locked development dependency via `npm ci`; run `npm test`.
2. Install the optional browser packages described in README and run `npm run test:browser`, or run an individual `node tests/<name>.mjs`. Browser fixtures intercept API requests with local sample data, and block external traffic. They exercise actual source assets.
3. To experiment in a manual browser, use an independently provisioned disposable sample Supabase project (no customer data) and a **local-only uncommitted** config override of `web/modules/config.js`. Serve `web/` over HTTP, e.g. `python3 -m http.server 8080 --directory web`. Do not run the normal hosted configuration against production during fixture experiments.
4. Keep private credentials out of Git and logs. Review `git diff`, run regression, verify no data or secret additions and review deployment scope.

## Test map
- DB suite: base catalog/order/workspace, accounts, chat, AI writer/timer, fulfillment, variants, engagement, addresses, coupons, chat-order drafts, Controller inbox, staff, bulk catalog, AI usage.
- Unit suite: analytics and SEO, module compatibility and stylesheet paths.
- Browser suite: end-to-end storefront + Seller Center, accounts, chat, product deep links, variants, engagement, addresses and coupons. Mobile and desktop fixtures are local; they do not claim real device, mail delivery, provider/payment or shipment testing.

## Typical fixes
| Symptom | Begin with |
|---|---|
| Page/back navigation or product deep link | `app/router.js`, `app/bootstrap.js`, `core/account-session.js` |
| Registration, email confirmation, incorrect role | `customer/auth.js`, `core/account-session.js`, Supabase Auth redirect/SMTP and verified DB grants (do not bypass email verification) |
| Wrong product detail/catalog | `storefront/products.js`, `storefront/catalog.js` and scoped catalog RPC |
| Seller price/stock or photo save | `seller/product-editor.js`, `core/api.js`, RPC revision/stock guards |
| Checkout rejected or order status wrong | `customer/checkout.js`, `seller/orders.js`, database checkout/fulfillment tests; never bypass validation |
| Human/AI overlap, missing reply, incorrect labels | `inbox/chat.js`, `inbox/chat-order.js`, AI timer test and Controller Worker logs, without logging credentials or private customer messages |
| Missing mobile styles | `web/style.css` ordered imports and corresponding `web/styles/` layer; inspect request status |
| Broken access boundaries | Stop deployment, reproduce in an isolated fixture, investigate account-scoped RPC/RLS; never loosen policy to make a UI test pass |

Keep the historical SQL files at their existing paths. Guidance and migration ordering are in [backend/README.md](../backend/README.md).
