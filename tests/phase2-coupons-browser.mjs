// Isolated UI integration. Route only synthetic localhost requests to the actual SQL in PGlite.
// This is not a hosted Supabase test; it never sends a request to the deployed project.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium: pw } = require("playwright");
const bundled = process.env.COMMERCE_CHROMIUM ? null : (await import("@sparticuz/chromium")).default;
const root = new URL("../", import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), "utf8");
const origin = "http://127.0.0.1:38152";
const db = new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read("backend/schema.sql"));
await db.exec(read("backend/public_catalog.sql"));
await db.exec(
  "insert into commerce_lab.templates select n,'Synthetic product '||n,case when n%2=0 then 'lab' else 'other' end,500+n,10,4,0,'','Fake fixture',n,1 from generate_series(1,500)n",
);
await db.exec(read("backend/account_auth.sql"));
await db.exec(read("backend/account_checkout.sql"));
await db.exec(read("backend/phase1_fulfillment.sql"));await db.exec(read('backend/phase2_variants.sql'));await db.exec(read('backend/phase2_engagement.sql'));await db.exec(read('backend/phase2_addresses.sql'));await db.exec(read('backend/phase2_coupons.sql'));
const buyer=crypto.randomUUID(),admin=crypto.randomUUID(),emails={"buyer@example.invalid":buyer,"admin@example.invalid":admin},issued=new Map();
for(const [email,id] of Object.entries(emails))await db.query("insert into auth.users values($1,$2,now(),'{}')",[id,email]);
await db.query("insert into commerce_lab.account_admins values($1)",[admin]);
const names={account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:["p_action","p_data","p_key"],lab_public_catalog:[]};
let rpcQueue=Promise.resolve();
async function runRpc(name,args,id=null){
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  assert(Object.hasOwn(names, name));
  const values = names[name].map((k) =>
    ["p_data","p_items","p_address"].includes(k) ? JSON.stringify(args[k]) : args[k],
  );
  return (
    await db.query(
      "select public." +
        name +
        "(" +
        values.map((_, i) => "$" + (i + 1)).join(",") +
        ") as v",
      values,
    )
  ).rows[0].v;
}
function rpc(name,args,id=null){const next=rpcQueue.then(()=>runRpc(name,args,id));rpcQueue=next.catch(()=>{});return next;}
const candidateConfig = read("web/modules/config.js")
  .replace(
    /export const BASE = '[^']+';/,
    "export const BASE = '" + origin + "';",
  )
  .replace(
    /export const KEY = '[^']+';/,
    "export const KEY = 'synthetic-local-fixture';",
  );
assert(
  candidateConfig.includes(origin) && !candidateConfig.includes(".supabase.co"),
);
const browser = await pw.launch({
  executablePath: process.env.COMMERCE_CHROMIUM || await bundled.executablePath(),
  args: [...(bundled?.args || ["--no-sandbox"]), "--no-proxy-server"],
  headless: true,
});
let unexpected = [],
  errors = [],
  modulePaths = new Set();
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await context.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) {
      unexpected.push(url.origin);
      await route.abort();
      return;
    }
    const pathname = url.pathname;
    if(pathname.startsWith("/auth/v1/")){
      if(pathname.endsWith("/token")){
        const d=req.postDataJSON(),id=emails[d.email];
        if(!id||d.password!=="synthetic-password")return route.fulfill({status:400,json:{error_code:"invalid_credentials"}});
        const token=crypto.randomUUID();issued.set(token,id);
        return route.fulfill({status:200,json:{access_token:token,refresh_token:crypto.randomUUID(),expires_in:3600}});
      }
      if(pathname.endsWith("/logout")){issued.delete((req.headers().authorization||"").replace("Bearer ",""));return route.fulfill({status:204,body:""});}
      return route.fulfill({status:400,json:{}});
    }
    if (pathname.startsWith("/rest/v1/rpc/")) {
      assert.equal(req.headers().apikey, "synthetic-local-fixture");
      try {
        await route.fulfill({
          status: 200,
          json: await rpc(pathname.split("/").at(-1), req.postDataJSON(),issued.get((req.headers().authorization||"").replace("Bearer ",""))),
        });
      } catch (e) {
        await route.fulfill({
          status: e.code === "42501" ? 403 : 400,
          json: { message: e.message, code: e.code || "P0001" },
        });
      }
      return;
    }
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (
      !/^(?:index\.html|style\.css|styles\/[a-z-]+\.css|engagement\.css|saved-addresses\.css|app\.js|modules\/(?:[a-z-]+\/)*[a-z-]+\.js)$/.test(file)
    ) {
      await route.fulfill({ status: 404, body: "not found" });
      return;
    }
    if (file.startsWith("modules/")) modulePaths.add(file);
    const contentType = file.endsWith(".js")
      ? "application/javascript"
      : file.endsWith(".css")
        ? "text/css"
        : "text/html";
    await route.fulfill({
      status: 200,
      contentType,
      headers: {
        "Content-Security-Policy":
          "default-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:",
      },
      body:
        file === "modules/config.js" ? candidateConfig : read("web/" + file),
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => dialog.accept());
  const idle = () =>
    page.locator("body[aria-busy=true]").waitFor({state:"hidden"});
  const click = async (selector) => {
    await page.locator(selector+":visible").first().click();
    await idle();
  };
  const fill = async (selector, value) => page.locator(selector).fill(value);
  await page.goto(origin + "/");
  await page.locator("[data-product]").first().waitFor();

  const login=async(email)=>{
   await fill('[data-form=account-login] [name=email]',email);
   await fill('[data-form=account-login] [name=password]','synthetic-password');
   await click('[data-form=account-login] button.primary');
  };
  await click('[data-nav=login]');await login('admin@example.invalid');
  await click('[data-admin=coupons]');await page.getByText('No coupons yet.').waitFor();
  await fill('[data-form=coupon-save] [name=code]','TEST10');
  await fill('[data-form=coupon-save] [name=value]','101');
  await click('[data-form=coupon-save] button[type=submit]');
  await page.getByText('Coupon values or dates are outside allowed limits.').waitFor();
  assert.equal((await rpc('account_coupons',{},admin)).length,0);
  await fill('[data-form=coupon-save] [name=value]','10');
  await fill('[data-form=coupon-save] [name=max_uses]','2');
  await fill('[data-form=coupon-save] [name=per_buyer_limit]','1');
  await click('[data-form=coupon-save] button[type=submit]');
  await page.getByText('TEST10 · 10%',{exact:true}).waitFor();
  await click('[data-edit-coupon="TEST10"]');
  assert.equal(await page.locator('[data-form=coupon-save] [name=code]').inputValue(),'TEST10');
  assert.equal(await page.locator('[data-form=coupon-save] [name=revision]').inputValue(),'1');
  await click('[data-form=coupon-save] button[type=submit]');
  await page.getByText('Coupon saved.').waitFor();
  assert.equal((await rpc('account_coupons',{},admin)).find(x=>x.code==='TEST10').revision,2);
  await click('[data-edit-coupon="TEST10"]');
  await click('[data-new-coupon]');
  await click('[data-nav=account]');await click('[data-logout]');await login('buyer@example.invalid');
  assert.equal(await page.locator('[data-admin=coupons]').count(),0);
  await page.locator('[data-add="1"]').first().waitFor();await click('[data-add="1"]');
  await click('[data-nav=cart]');await click('[data-checkout]');
  await page.locator('[data-form=delivery-checkout]').waitFor();
  await fill('[name=name]','Fictional buyer');await fill('[name=phone]','01700000000');
  await page.locator('[name=district]').selectOption('Dhaka');await fill('[name=area]','Demo area');await fill('[name=street]','Fictional street');
  await fill('#checkoutCouponCode','TEST10');await click('[data-apply-coupon]');
  assert.equal(await page.locator('#checkoutDiscount').innerText(),'−৳50');
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳511');
  await page.locator('input[name=payment_method][value="online_preview"]').check();
  assert.equal(await page.locator('#couponControls').isVisible(),false);
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳501');
  await page.locator('input[name=payment_method][value="cod_preview"]').check();
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳511');
  await fill('#checkoutCouponCode','TEST11');assert.equal(await page.locator('#checkoutTotal').innerText(),'৳561');
  await page.locator('[name=preview_ack]').check();await click('[data-form=delivery-checkout] button[type=submit]');await page.getByText('Apply the coupon again or remove it before checkout.').waitFor();
  await fill('#checkoutCouponCode','TEST10');await click('[data-apply-coupon]');
  await page.setViewportSize({width:320,height:850});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click('[data-form=delivery-checkout] button[type=submit]');
  const orders=await rpc('account_orders',{},buyer);
  assert.equal(orders[0].coupon_code,'TEST10');assert.equal(orders[0].discount_amount,50);assert.equal(orders[0].total,501);assert.equal(orders[0].delivery_fee,60);
  const receipt=page.waitForEvent('download');await click('[data-order="'+orders[0].id+'"][data-action=invoice]');
  const saved=await receipt,receiptHtml=fs.readFileSync(await saved.path(),'utf8');
  assert(receiptHtml.includes('Total: ৳511'));assert(receiptHtml.includes('Coupon TEST10: −৳50'));assert(receiptHtml.includes('Simulated order. Not a tax invoice, payment or shipment.'));assert(!receiptHtml.includes('01700000000'));
  // Same discounted order flows into the seller's sales and analytics, not its gross subtotal.
  for(const action of ['confirm','pack','ship','deliver','pay'])await rpc('account_action',{p_action:action,p_data:{order_id:orders[0].id},p_key:crypto.randomUUID()},admin);
  await click('[data-nav=account]');await click('[data-logout]');await login('admin@example.invalid');
  await click('[data-admin=agent]');await click('[data-ask=sales]');
  await page.getByText('Recorded order value: ৳451',{exact:false}).last().waitFor();
  await click('[data-admin=analytics]');assert((await page.locator('.analytics-card').filter({hasText:'Net merchandise sales'}).innerText()).includes('৳451'));
  assert((await page.locator('.analytics-card').filter({hasText:'Recorded payment total'}).innerText()).includes('৳511'));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Buy Now must quote the selected SKU, not unrelated shopping cart lines.
  await click('[data-admin=coupons]');if(await page.locator('[data-new-coupon]').isVisible())await click('[data-new-coupon]');
  await fill('[data-form=coupon-save] [name=code]','QUICK10');
  await fill('[data-form=coupon-save] [name=value]','10');
  await fill('[data-form=coupon-save] [name=max_uses]','2');
  await fill('[data-form=coupon-save] [name=per_buyer_limit]','1');
  await click('[data-form=coupon-save] button[type=submit]');
  await page.getByText('QUICK10 · 10%',{exact:true}).waitFor();
  await click('[data-nav=account]');await click('[data-logout]');await login('buyer@example.invalid');
  await click('[data-add="1"]');await click('[data-product="2"]');await fill('#detailQty','2');await click('[data-buy-detail="2"]');
  await page.getByRole('heading',{name:'Buy Now · Checkout'}).waitFor();
  await page.locator('[name=district]').selectOption('Dhaka');
  await fill('#checkoutCouponCode','QUICK10');await click('[data-apply-coupon]');
  assert.equal(await page.locator('#checkoutDiscount').innerText(),'−৳100');
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳964');
  assert.equal(await page.locator('#cartCount').innerText(),'1');
  console.log('PASS Buy Now coupon applies to selected SKU only');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS actual browser sample coupon admin create/edit, buyer quote, COD/online switch, stale code guard, 320px layout and stored discounted COD order');
}finally{await browser.close();await db.close();}
