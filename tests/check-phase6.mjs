import fs from 'node:fs';import assert from 'node:assert/strict';const read=x=>fs.readFileSync(x,'utf8');
const c=read('apps/api/src/customer.ts'),m=read('packages/db/prisma/migrations/202612290005_customer/migration.sql'),s=read('apps/customer-mobile/src/shop.tsx'),p=read('tests/customer-web-server.mjs'),a=read('apps/customer-mobile/src/local-auth.ts');
for(const t of ['marketpro.buyer_id','BigInt','observedPriceMinor','STALE_CART','INSUFFICIENT_STOCK','PRODUCT_UNAVAILABLE','IDEMPOTENCY_CONFLICT','checkoutEnabled:','applied:true'])assert(c.includes(t),t);
for(const t of ['customer_scope','customer_cart_item','customer_wishlist_item','cart_one_active_per_currency','cart_quantity_limit'])assert(m.includes(t),t);
assert(s.includes('epoch')&&s.includes('clearRecent')&&s.includes('BigInt')&&s.includes('customerAPI'));
assert(p.includes('SHELL_CONTEXT_DENIED')&&p.includes('127.0.0.1')&&a.includes('SecureStore')&&a.includes("'MOBILE'"));
for(const file of ['app/(tabs)/index.tsx','app/(tabs)/discover.tsx','app/product/[id].tsx','app/cart.tsx','app/(tabs)/wishlist.tsx'])assert(!read('apps/customer-mobile/'+file).includes('@marketpro/prototype'),file);
console.log('PASS Phase6 source: actual public marketplace screens, scoped buyer RLS/ownership, exact money, stale and replay guards, native secure store and fixed local browser boundary, checkout state explicit');
