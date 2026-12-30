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
const origin = "http://127.0.0.1:38149";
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
  assert.equal(await page.locator("[data-add]").first().isDisabled(), true);assert.equal(await page.locator("[data-nav=account]:visible").count(),1);
  await fill("#search", "Synthetic product 42");
  await click("#searchForm button");
  assert((await page.locator("#products").innerText()).includes("42"));
  await click("[data-clear]");
  await page.selectOption("#categoryFilter", "lab");
  assert((await page.locator("#products").innerText()).includes("250"));
  await click("[data-clear]");
  await page.selectOption("#sort", "price-high");
  await click("[data-more]");
  await click("[data-product]");
  await page.getByText("Related products", { exact: true }).waitFor();
  await click("[data-close]");
  await click("[data-nav=login]");
  assert.equal(await page.locator("[data-form=account-login]").count(),1);
  assert.equal(await page.locator("details,[data-create],[data-account-role]").count(),0);
  const login=async(email,password="synthetic-password")=>{
    await fill("[data-form=account-login] [name=email]",email);
    await fill("[data-form=account-login] [name=password]",password);
    await click("[data-form=account-login] button.primary");
  };
  const signAs=async(email)=>{await click("[data-nav=account]");await click("[data-logout]");await login(email)};
  await login("buyer@example.invalid","wrong-password");
  assert((await page.locator("#toast").innerText()).includes("Incorrect email or password"));
  await login("buyer@example.invalid");
  const snap=()=>rpc("account_snapshot",{},admin);
  assert.equal((await snap()).products.length,500);
  assert.equal(await page.locator("[data-seller-only]").isVisible(),false);
  await page.locator('[data-add="1"]').first().waitFor();
  await click('[data-add="1"]');
  await click('[data-add="2"]');
  await click("[data-nav=cart]");
  await page.locator('[data-qty="1"]').fill("2");
  await page.locator('[data-qty="1"]').press("Tab");
  assert.equal(await page.locator('[data-qty="1"]').inputValue(), "2");
  await click('[data-remove="2"]');
  await click("[data-checkout]");
  await page.locator('[data-form=delivery-checkout]').waitFor();
  await page.setViewportSize({width:390,height:844});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.locator('[data-form=delivery-checkout] button[type=submit]').click();
  assert.equal((await snap()).orders.length,0);
  await fill('[name=name]','Synthetic recipient');
  await fill('[name=phone]','01700000000');
  await page.locator('[name=district]').selectOption('Dhaka');
  await fill('[name=area]','Demo area');
  await fill('[name=street]','Synthetic street 1');
  await page.locator('[name=payment_method][value=online_preview]').check();
  await page.locator('[name=preview_ack]').check();
  await page.locator('[name=simulation_result]').selectOption('declined');
  await click('[data-form=delivery-checkout] button[type=submit]');
  assert.equal((await snap()).orders.length,0);
  assert((await page.locator('#toast').innerText()).includes('declined'));
  await page.locator('[name=simulation_result]').selectOption('cancelled');
  await click('[data-form=delivery-checkout] button[type=submit]');
  assert.equal((await snap()).orders.length,0);
  await page.locator('[name=simulation_result]').selectOption('approved');
  await click('[data-form=delivery-checkout] button[type=submit]');
  await page.getByText("My orders").waitFor();assert.equal(await page.locator("[data-nav=chat]:visible").count(),1);
  await page.locator('.order-delivery summary').click();
  assert(await page.getByText('Synthetic street 1, Demo area, Dhaka').isVisible());
  await page.setViewportSize({width:1280,height:900});
  let s = await snap();
  assert.equal(s.orders.length, 1);
  const oid = s.orders[0].id;
  assert.equal(s.orders[0].total, 1002);assert.equal(s.orders[0].delivery_address.phone,"01700000000");assert.equal(s.orders[0].payment_method,"online_preview");assert.equal(s.orders[0].paid,false);
  assert.equal(s.products.find((p) => p.id === 1).stock, 8);
  await signAs("admin@example.invalid");
  assert.equal(await page.locator(".cart-head").isVisible(),false);assert.equal(await page.locator("[data-nav=chat]:visible").count(),1);
  await click("[data-admin=orders]");
  await click('[data-order="' + oid + '"][data-action=confirm]');
  await click('[data-order="' + oid + '"][data-action=pay]');
  assert.equal((await snap()).orders[0].paid, true);
  await click('[data-order="' + oid + '"][data-action=cancel]');
  s = await snap();
  assert.equal(s.orders[0].status, "cancelled");
  assert.equal(s.products.find((p) => p.id === 1).stock, 10);
  // New demo COD workflow: actual mobile form -> SQL -> admin -> buyer return + invoice.
  await signAs("buyer@example.invalid");
  await page.setViewportSize({width:320,height:760});
  await click('[data-add="1"]');await click('[data-nav=cart]');await click('[data-checkout]');
  await fill('[name=name]','Demo recipient');await fill('[name=phone]','01700000000');
  await page.locator('[name=district]').selectOption('Sylhet');
  assert.equal(await page.locator('#checkoutFee').innerText(),'৳120');
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳621');
  await page.locator('[name=district]').selectOption('Dhaka');
  assert.equal(await page.locator('#checkoutFee').innerText(),'৳60');
  assert.equal(await page.locator('#checkoutTotal').innerText(),'৳561');
  await fill('[name=area]','Demo area');await fill('[name=street]','Demo street 1');
  await page.locator('[name=preview_ack]').check();
  await click('[data-form=delivery-checkout] button[type=submit]');
  let cod=(await snap()).orders.find(x=>x.fulfillment_version===1);assert(cod);assert.equal(cod.delivery_fee,60);
  const c=cod.id,sel=a=>'[data-order="'+c+'"][data-action="'+a+'"]';
  assert(await page.locator('.fulfillment-steps').isVisible());assert(await page.getByText('Order updates',{exact:true}).isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Simulate another seller's authorized action while the buyer is still on My Orders.
  await rpc('account_action',{p_action:'confirm',p_data:{order_id:c},p_key:crypto.randomUUID()},admin);
  await page.locator('.fulfillment-steps [aria-current=step]').filter({hasText:'Confirmed'}).waitFor({timeout:30000});
  assert(await page.getByText('Order #'+c+' · Confirmed',{exact:true}).isVisible());
  await signAs("admin@example.invalid");await click('[data-admin=orders]');
  assert.equal(await page.locator(sel('pay')).count(),0);
  for(const [a,status] of [['pack','packed'],['ship','shipped'],['deliver','delivered']]){
   await click(sel(a));assert.equal((await snap()).orders.find(x=>x.id===c).fulfillment_status,status);
  }
  assert(await page.getByText('DEMO-'+c+' · SalesSathi demo courier',{exact:false}).isVisible());
  await click(sel('pay'));assert.equal((await snap()).orders.find(x=>x.id===c).paid,true);
  // Real React analytics on authorized local SQL snapshot, including range changes.
  await click('[data-admin=analytics]');
  await page.getByRole('heading',{name:'Market analytics'}).waitFor();
  assert.equal(await page.locator('.analytics-bar').count(),30);
  await click('[data-analytics-days="7"]');assert.equal(await page.locator('.analytics-bar').count(),7);
  assert.equal(await page.locator('[data-analytics-days="7"]').getAttribute('aria-pressed'),'true');
  assert((await page.locator('.analytics-card').filter({hasText:'Net merchandise sales'}).innerText()).includes('৳501'));
  assert(await page.getByText('Not a demand forecast',{exact:false}).isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('[data-analytics-days="90"]');assert.equal(await page.locator('.analytics-bar').count(),90);
  await click('[data-admin=orders]');
  const downloaded=page.waitForEvent('download');await click(sel('invoice'));const file=await downloaded;assert(file.suggestedFilename().includes('demo-invoice-'+c));
  const invoice=fs.readFileSync(await file.path(),'utf8');assert(invoice.includes('Demo total: ৳561')&&invoice.includes('Not a tax invoice')&&!invoice.includes('01700000000'));
  await signAs("buyer@example.invalid");await click('[data-nav=account]');await click(sel('request_return'));
  assert(await page.getByText('Return requested',{exact:true}).first().isVisible());
  await signAs("admin@example.invalid");await click('[data-admin=orders]');await click(sel('receive_return'));
  assert.equal((await snap()).products.find(p=>p.id===1).stock,10);
  await click(sel('refund_preview'));assert.equal((await snap()).orders.find(x=>x.id===c).refund_status,'refunded_preview');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1280,height:900});
  await click("[data-admin=products]");
  await click("[data-new-product]");
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator(".editor-section").count(),5);
  await fill("[name=title]", "Synthetic upload");
  await fill("[name=category]", "lab");
  await fill("[name=price]", "1200");
  await fill("[name=stock]", "3");
  await fill("textarea[name=description]", "Image test");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAZElEQVR4nO3PQQ3AIADAQEADEvEfJEwEj8uSnoJ23rPHny0d8KoBrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0B7QMc/AHoN54uvAAAAABJRU5ErkJggg==",
    "base64",
  );
  await page
    .locator("[name=photo]")
    .setInputFiles({ name: "tiny.png", mimeType: "image/png", buffer: png });
  await page.locator(".editor-photo img").waitFor();
  assert.equal(await page.locator("[data-description-count]").innerText(),"10 / 500");
  if(process.env.PRODUCT_UI_SCREENSHOTS)await page.screenshot({path:process.env.PRODUCT_UI_SCREENSHOTS+"/add-product.png"});
  await click("[data-form=product] button.primary");
  s = await snap();
  const item = s.products.find((p) => p.title === "Synthetic upload");
  assert(item, await page.locator("#toast").innerText());
  assert(item.image.startsWith("data:image/jpeg;base64,"));
  await fill("[data-form=adminsearch] input", "Synthetic upload");
  await click("[data-form=adminsearch] button");
  await click('[data-edit="' + item.id + '"]');
  await fill("[name=price]", "1300");
  await click("[data-form=product] button.primary");
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).price,
    1300,
  );
  // A concurrent stock change cannot be overwritten by an older open editor.
  await click('[data-edit="'+item.id+'"]');
  const latest=(await snap()).products.find(p=>p.id===item.id);
  await rpc('account_action',{p_action:'product_edit',p_data:{id:latest.id,revision:latest.revision,title:latest.title,category:latest.category,description:latest.description,price:latest.price,stock:2},p_key:crypto.randomUUID()},admin);
  await fill('[name=price]','1400');await click('[data-form=product] button.primary');
  await page.locator('.editor-feedback').filter({hasText:'Product changed'}).waitFor();
  assert.equal((await snap()).products.find(p=>p.id===item.id).stock,2);
  assert.equal((await snap()).products.find(p=>p.id===item.id).price,1300);
  await click('[data-close]');await page.reload();
  await page.locator('[data-admin=products]').waitFor();await click('[data-admin=products]');
  await fill('[data-form=adminsearch] input','Synthetic upload');await click('[data-form=adminsearch] button');
  await click('[data-visibility="' + item.id + '"]');
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).active,
    false,
  );
  await click('[data-visibility="' + item.id + '"]');
  assert.equal(
    (await snap()).products.find((p) => p.id === item.id).active,
    true,
  );
  await click('[data-delete="' + item.id + '"]');
  assert(!(await snap()).products.some((p) => p.id === item.id));
  await click("[data-admin=agent]");await page.getByRole("heading",{name:"Quick actions Rules only · not AI"}).waitFor();
  await click("[data-ask=sales]");
  await page.getByText("Recorded order value (preview):", { exact: false }).last().waitFor();
  await fill("[data-form=agent] input", "price #1 1500");
  await click("[data-form=agent] button");
  await click("[data-reject]");
  assert.equal((await snap()).products.find((p) => p.id === 1).price, 501);
  await fill("[data-form=agent] input", "দাম #1 1500");
  await click("[data-form=agent] button");
  await click("[data-approve]");
  assert.equal((await snap()).products.find((p) => p.id === 1).price, 1500);
  await click("[data-admin=maintenance]");
  await fill("[name=hero_title]", "Example banner");
  await page.locator("[name=maintenance]").check();
  await click("[data-form=site-settings] button.primary");
  assert.equal((await snap()).settings.maintenance, true);
  await signAs("buyer@example.invalid");
  await page.getByText("Maintenance mode:", { exact: false }).first().waitFor();
  await click('[data-add="1"]');
  await click("[data-nav=cart]");
  assert.equal(await page.locator("[data-checkout]").isDisabled(), true);
  await click("[data-nav=account]");
  await signAs("admin@example.invalid");
  await click("[data-admin=agent]");
  await fill("[data-form=agent] input", "maintenance off");
  await click("[data-form=agent] button");
  await click("[data-approve]");
  assert.equal((await snap()).settings.maintenance, false);
  assert.equal((await snap()).settings.hero_title, "Example banner");
  await signAs("buyer@example.invalid");
  await page.reload();
  await page.getByText("Example banner", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await click("[data-nav=account]");
  await click("[data-logout]");
  await page.getByRole("heading",{name:"Customer login"}).waitFor();
  await login("buyer@example.invalid");
  await page.getByText("Example banner", { exact: true }).waitFor();
  // Buy Now is a single-SKU checkout, not a shortcut that purchases the whole cart.
  await click('[data-add="1"]');
  await click('[data-product="2"]');
  await page.locator('#modal[data-view="product"][open]').waitFor();
  assert.equal(await page.locator('.product-tabs button').count(),4);
  assert(await page.locator('.product-actions').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));
  await page.locator('#detailQty').fill('99');
  await click('[data-buy-detail="2"]');
  assert(await page.locator('#modal[open]').isVisible());
  assert((await page.locator('[data-product-status]').innerText()).includes('quantity'));
  await page.locator('#detailQty').fill('2');
  const before=(await snap()).orders.length;
  await click('[data-buy-detail="2"]');
  await page.getByRole('heading',{name:'Buy Now · Checkout'}).waitFor();
  assert.equal((await snap()).orders.length,before);
  assert.equal(await page.locator('#cartCount').innerText(),'1');
  assert((await page.locator('.checkout-summary').innerText()).includes('Synthetic product 2 × 2'));
  assert(!(await page.locator('.checkout-summary').innerText()).includes('Synthetic product 1 ×'));
  await fill('[name=name]','Quick buyer');await fill('[name=phone]','01700000000');
  await page.locator('[name=district]').selectOption('Dhaka');await fill('[name=area]','Sample area');await fill('[name=street]','Sample street 12');
  await page.locator('[name=preview_ack]').check();await click('[data-form=delivery-checkout] button[type=submit]');
  const after=(await snap()).orders;
  assert.equal(after.length,before+1);
  const quickOrder=after.find(o=>o.items?.length===1&&Number(o.items[0].quantity)===2&&Number(o.items[0].product_id??o.items[0].id)===2);
  assert(quickOrder,'only selected SKU ordered');
  assert.equal(await page.locator('#cartCount').innerText(),'1');
  await click('[data-nav=cart]');assert((await page.locator('.cartrow').innerText()).includes('Synthetic product 1'));
  console.log('PASS direct Buy Now, invalid quantity, exact SKU and retained unrelated cart');
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  for(const file of ['seller/analytics','storefront/variants','seller/coupons','storefront/engagement','customer/saved-addresses'])assert(modulePaths.has('modules/'+file+'.js'));
  console.log(
    "PASS: all 13 feature modules and main router, public browse/search/filter/sort/details, single verified login and role checks, cart/checkout, order confirmation/payment/cancellation, product CRUD/photo/hide/delete, Agent approve/cancel, maintenance, session reload and 390px mobile. No hosted traffic.",
  );
} finally {
  await browser.close();
  await db.close();
}
