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
const origin = "http://127.0.0.1:38217";
const db = new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read("backend/schema.sql"));
await db.exec(read("backend/public_catalog.sql"));
await db.exec(
  "insert into commerce_lab.templates select n,'Synthetic product '||n,case when n%2=0 then 'lab' else 'other' end,500+n,10,4,0,'','Fake fixture',n,1 from generate_series(1,500)n",
);
await db.exec(read("backend/account_auth.sql"));
await db.exec(read("backend/account_checkout.sql"));
await db.exec(read("backend/phase1_fulfillment.sql"));
for(const f of ["phase2_variants","phase2_engagement","phase2_addresses","phase2_coupons"]) await db.exec(read("backend/"+f+".sql"));
const buyer=crypto.randomUUID(),other=crypto.randomUUID(),admin=crypto.randomUUID(),emails={"buyer@example.invalid":buyer,"other@example.invalid":other,"admin@example.invalid":admin},issued=new Map();
for(const [email,id] of Object.entries(emails))await db.query("insert into auth.users values($1,$2,now(),'{}')",[id,email]);
await db.query("insert into commerce_lab.account_admins values($1)",[admin]);
const names={account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:["p_action","p_data","p_key"],lab_public_catalog:[]};
let rpcQueue=Promise.resolve();
async function runRpc(name,args,id=null) {
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  assert(Object.hasOwn(names, name));
  const values = names[name].map((k) =>
    ["p_data","p_items","p_address"].includes(k)&&args[k]!==null ? JSON.stringify(args[k]) : args[k],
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
      !/^(?:index\.html|style\.css|styles\/[a-z-]+\.css|saved-addresses\.css|engagement\.css|app\.js|modules\/(?:[a-z-]+\/)*[a-z-]+\.js)$/.test(file)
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

  const login=async email=>{
    await fill('[data-form=account-login] [name=email]',email);
    await fill('[data-form=account-login] [name=password]','synthetic-password');
    await click('[data-form=account-login] button.primary');
  };
  const form='[data-form=saved-address-change]';
  const addresses=()=>rpc('account_saved_addresses',{},buyer);
  const signOut=async()=>{await click('[data-nav=account]');await click('[data-logout]');};
  await page.goto(origin+'/');
  await page.locator('[data-product]').first().waitFor();
  await click('[data-nav=login]');await login('buyer@example.invalid');
  await click('[data-nav=account]');await page.locator('[data-address-new]').waitFor();
  await click('[data-address-new]');
  const fixture={label:'Demo Home',name:'Fictional person',phone:'01700000000',area:'Demo upazila',street:'Sample street 1',postal:'1200',notes:'Fictional directions'};
  for(const [k,v] of Object.entries(fixture))await fill(form+' [name='+k+']',v);
  await page.locator(form+' [name=district]').selectOption('Dhaka');
  await click(form+' button[type=submit]');
  await page.locator('.saved-address-card').getByText('Demo Home',{exact:true}).waitFor();
  assert.equal((await addresses()).length,1);
  await click('[data-address-edit]');
  await fill(form+' [name=label]','Demo Travel');
  await page.locator(form+' [name=district]').selectOption('Sylhet');
  await fill(form+' [name=postal]','3100');
  await page.locator(form+' [name=postal]').focus();
  await page.evaluate(async()=>{(await import('/modules/core/ui.js')).requestRender();});
  assert.equal(await page.locator(form+' [name=label]').inputValue(),'Demo Travel');
  assert.equal(await page.locator(form+' [name=district]').inputValue(),'Sylhet');
  assert.equal(await page.locator(form+' [name=postal]').inputValue(),'3100');
  assert(await page.evaluate(()=>document.activeElement?.name==='postal'));
  await click(form+' button[type=submit]');
  await page.locator('.saved-address-card').getByText('Demo Travel',{exact:true}).waitFor();
  const selected=(await addresses())[0];assert.equal(selected.revision,2);
  assert.equal(selected.address.district,'Sylhet');
  await page.setViewportSize({width:320,height:760});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('[data-nav=store]');await click('[data-add="1"]');await click('[data-nav=cart]');await click('[data-checkout]');
  const check='[data-form=delivery-checkout]';
  await page.locator('[data-address-use]').waitFor();
  assert.equal(await page.locator(check+' [name=name]').inputValue(),'');
  assert.equal(await page.locator(check+' [name=district]').inputValue(),'');
  await fill(check+' [name=name]','Unsent manual draft');await page.locator(check+' [name=name]').focus();
  await page.evaluate(async()=>{window.fixtureField=document.activeElement;(await import('/modules/core/ui.js')).requestRender();});
  assert.equal(await page.locator(check+' [name=name]').inputValue(),'Unsent manual draft');
  assert(await page.evaluate(()=>document.activeElement===window.fixtureField));
  await click('[data-address-use]');
  assert.equal(await page.locator(check+' [name=name]').inputValue(),fixture.name);
  assert.equal(await page.locator(check+' [name=phone]').inputValue(),fixture.phone);
  assert.equal(await page.locator(check+' [name=district]').inputValue(),'Sylhet');
  assert.equal(await page.locator(check+' [name=street]').inputValue(),fixture.street);
  assert.equal(await page.locator('#checkoutFee').innerText(),'৳120');
  await page.locator(check+' [name=district]').selectOption('Dhaka');
  assert.equal(await page.locator('#checkoutFee').innerText(),'৳60');
  await click('[data-address-use]');assert.equal(await page.locator('#checkoutFee').innerText(),'৳120');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator(check+' [name=preview_ack]').check();await click(check+' button[type=submit]');
  await page.getByText('My orders',{exact:true}).waitFor();
  let order=(await rpc('account_orders',{},buyer))[0];
  assert.equal(order.delivery_fee,120);assert.equal(order.total,501);
  assert.deepEqual(order.delivery_address,selected.address);
  await page.locator('[data-address-delete]').waitFor();await click('[data-address-delete]');
  await page.getByText('No addresses saved yet.',{exact:true}).waitFor();
  assert.deepEqual(await addresses(),[]);
  assert.deepEqual((await rpc('account_orders',{},buyer))[0].delivery_address,selected.address);
  // Re-add a record before logout; another buyer and seller never receive it.
  await rpc('account_saved_address_change',{p_action:'create',p_id:crypto.randomUUID(),p_revision:0,p_label:'Private fixture',p_address:selected.address},buyer);
  await signOut();await login('other@example.invalid');await click('[data-nav=account]');
  await page.getByText('No addresses saved yet.',{exact:true}).waitFor();
  assert.equal(await page.locator('.saved-address-card').count(),0);
  await signOut();await login('admin@example.invalid');await click('[data-nav=account]');
  assert.equal(await page.locator('[data-saved-address-panel]').count(),0);
  assert(!await page.getByText('Private fixture',{exact:true}).count());
  await page.setViewportSize({width:1280,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('PASS saved sample address browser: add/edit/delete, explicit checkout copy and district fee, no auto-selection, preserve order, mobile/desktop, and authenticated buyer isolation. Local fixture only.');
}finally{await browser.close();await rpcQueue;await db.close();}
