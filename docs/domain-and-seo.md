# Market domain and SEO readiness
The existing workers.dev address remains unchanged. The site has sample products
and preview reviews; all HTML uses a noindex tag, and Cloudflare static assets
send X-Robots-Tag: noindex, nofollow. No sitemap of dummy products, fake offers,
ratings, or Product structured data is submitted. The home page is shareable with
descriptive title, description, Open Graph and canonical preview URL. This is
SEO preparation, not an indexed real merchant storefront or a search ranking claim.
No crawler service, advertising, domain registration or paid service is enabled.

## Custom domain: later, when the owner supplies an owned domain
1. Confirm the chosen domain belongs to the merchant and is a Cloudflare zone.
   No domain is registered or purchased on the owner's behalf; no billing is enabled.
2. In Workers & Pages select the Market Worker, Settings → Domains & Routes →
   Add Custom Domain; confirm exact shop hostname and conflicts with existing DNS.
   Keep the current workers.dev address until the new address has been verified.
3. Verify DNS, certificate, redirects and browser loading. Update Market Supabase
   Auth Site URL and exact permitted redirect URLs; preserve old links during migration.
   Update approved Market origin on SalesSathi Customer AI CORS, canonical product
   links and allowlist in both chat clients, controller URLs, verification email
   redirect, and any linked integration using the old hostname.
4. Test signed-in buyer and verified seller login, reset/verification email, customer
   chat, product links, cart and checkout across the new origin before switching.
5. Once an actual merchant launch is separately approved and real inventory,
   agreements, privacy, refund, delivery, and payment policy are accurate, switch
   index controls on public storefront pages only. Keep authenticated/account and
   admin areas excluded. Generate a current active-product sitemap and unique
   crawlable product-detail pages with real data, valid canonical URLs, accessible
   content, and honest structured metadata; verify via Search Console.
   Do not claim SEO ranking or list dummy prices/reviews as real products.

Official references:
- Workers custom domains: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Workers static headers: https://developers.cloudflare.com/workers/static-assets/headers/
- Google noindex: https://developers.google.com/search/docs/crawling-indexing/block-indexing
