// Synthetic verified accounts and browser UI over real isolated SQL; never sends live messages.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await db.exec(read('backend/account_auth.sql'));await db.exec(read('backend/account_checkout.sql'));await db.exec(read('backend/phase1_fulfillment.sql'));await db.exec(read('backend/phase2_variants.sql'));await db.exec(read('backend/phase2_engagement.sql'));await db.exec(read('backend/phase2_addresses.sql'));await db.exec(read('backend/phase2_coupons.sql'));await db.exec(read('backend/account_chat.sql'));await db.exec(read('backend/customer_ai_chat.sql'));await db.exec(read('backend/customer_ai_timer.sql'));await db.exec('update commerce_lab.customer_ai_config set enabled=true');
const secret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
const accounts=new Map(),issued=new Map();
async function add(email,name,admin=false){
 const id=crypto.randomUUID();accounts.set(email,id);
 await db.query("insert into auth.users values($1,$2,now(),$3::jsonb)",[id,email,JSON.stringify({name})]);
 if(admin)await db.query('insert into commerce_lab.account_admins values($1)',[id]);
}
await add('buyer@example.invalid','নাফি');await add('buyer2@example.invalid','নাফি');await add('admin@example.invalid','Seller',true);
const names={account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],lab_public_catalog:[],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret']};
const config=read('web/modules/config.js').replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'synthetic';");
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args||['--no-sandbox']),'--no-proxy-server'],headless:true});
let queue=Promise.resolve(),errors=[];
async function rpc(n,args,id){
 const task=queue.then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[n].map(k=>['p_data','p_items','p_address'].includes(k)?JSON.stringify(args[k]):args[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}
  finally{await db.exec('reset role');}
 });
 queue=task.catch(()=>{});return task;
}
async function context(viewport){
 const ctx=await browser.newContext({viewport});
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.origin!==origin){await route.abort();return;}
  if(url.pathname.startsWith('/auth/v1/')){
   if(url.pathname.endsWith('/token')){
    const payload=req.postDataJSON(),id=accounts.get(payload.email);
    if(!id||payload.password!=='synthetic-password'){await route.fulfill({status:400,json:{error_code:'invalid_credentials'}});return;}
    const token=crypto.randomUUID();issued.set(token,id);await route.fulfill({status:200,json:{access_token:token,refresh_token:crypto.randomUUID(),expires_in:3600}});return;
   }
   if(url.pathname.endsWith('/logout')){issued.delete((req.headers().authorization||'').replace('Bearer ',''));await route.fulfill({status:204,body:''});return;}
   await route.fulfill({status:400,json:{}});return;
  }
  if(url.pathname.startsWith('/rest/v1/rpc/')){
   const n=url.pathname.split('/').at(-1);
   // This product-link fixture has no calls. The current browser polls its
   // call inbox and reads empty call-history metadata alongside text messages.
   if(['market_human_call_poll','market_human_call_history','market_voice_call_records'].includes(n)){
    assert(issued.has((req.headers().authorization||'').replace('Bearer ','')));
    return route.fulfill({status:200,json:n==='market_human_call_poll'?null:[]});
   }
   assert(Object.hasOwn(names,n),n);
   try{await route.fulfill({status:200,json:await rpc(n,req.postDataJSON(),issued.get((req.headers().authorization||'').replace('Bearer ','')))});}
   catch(e){await route.fulfill({status:403,json:{message:e.message}});}return;
  }
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!/^(?:index\.html|style\.css|styles\/[a-z-]+\.css|engagement\.css|saved-addresses\.css|app\.js|modules\/(?:[a-z-]+\/)*[a-z-]+\.js|assets\/chat-pattern\.svg)$/.test(file)){await route.fulfill({status:404,body:'not found'});return;}
  await route.fulfill({status:200,body:file==='modules/config.js'?config:read('web/'+file),
   contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));return page;
}
const idle=p=>p.locator('body[aria-busy=true]').waitFor({state:'hidden'});
async function login(page,role,email){
 await page.goto(origin+'/');await page.locator('[data-product]').first().waitFor();
 await page.locator('.inbox-head').click();
 const form=page.locator('[data-form=account-login]');await form.locator('[name=email]').fill(email);await form.locator('[name=password]').fill('synthetic-password');await form.locator('button[type=submit]').click();
 await idle(page);await page.locator('.chat-shell').waitFor();
}
async function send(p,body){await p.locator('#chat-message').fill(body);await p.locator('.chat-send').click();await idle(p);await p.locator('.chat-text').filter({hasText:body}).last().waitFor();}

try{
 const buyer=await context({width:390,height:844});await login(buyer,'buyer','buyer@example.invalid');
 await send(buyer,'Synthetic product 42 order confirm');
 await db.exec('reset role');const msg=(await db.query("select thread_id,id from commerce_lab.chat_messages where sender_role='buyer'")).rows[0];
 const id=accounts.get('buyer@example.invalid');const claim=await rpc('market_ai_claim',{p_thread:msg.thread_id,p_message:msg.id,p_secret:secret},id);assert(claim.claimed);
 const target=origin+'/?product=42';let saved=await rpc('market_ai_complete',{p_thread:msg.thread_id,p_message:msg.id,p_reply:'পণ্যের লিংক: '+target,p_secret:secret},id);assert(saved.saved);
 const anchor=buyer.locator('.chat-product-link');await anchor.waitFor({timeout:15000});assert.equal(await anchor.getAttribute('href'),target);assert.equal(await buyer.locator('.chat-attribution').innerText(),'SalesSathi AI');assert.equal(await buyer.locator('.chat-line.incoming .chat-product-link').count(),1);
 await anchor.click();await idle(buyer);await buyer.locator('#modal[open] #modalBody h2').waitFor();
 assert.equal(await buyer.locator('#modalBody h2').first().innerText(),'Synthetic product 42');
 assert.equal(await buyer.locator('#cartCount').innerText(),'0');
 assert.equal((await rpc('account_snapshot',{},id)).orders.length,0);
 assert.equal(await buyer.locator('#modalBody [data-add-detail="42"]').isEnabled(),true);
 await buyer.locator('#modalBody [data-add-detail="42"]').click();assert.equal(await buyer.locator('#cartCount').innerText(),'1');
 await buyer.locator('[data-nav="cart"]').first().click();await buyer.locator('[data-qty="42"]').waitFor();assert.equal((await rpc('account_snapshot',{},id)).orders.length,0);
 await buyer.goto(origin+'/?product=9999');await buyer.locator('#toast').filter({hasText:'no longer available'}).waitFor();await idle(buyer);assert.equal(await buyer.locator('#modal[open]').count(),0);
 const guest=await context({width:320,height:800});await guest.goto(target);await idle(guest);await guest.locator('#modal[open] #modalBody h2').waitFor();assert.equal(await guest.locator('#modalBody h2').first().innerText(),'Synthetic product 42');assert.equal(await guest.locator('#modalBody [data-add-detail]').isDisabled(),true);
 await guest.locator('#modalBody [data-nav="login"]').click();await guest.locator('[data-form="account-login"]').waitFor();assert.equal(await guest.locator('#modal[open]').count(),0);
 const form=guest.locator('[data-form=account-login]');await form.locator('[name=email]').fill('buyer2@example.invalid');await form.locator('[name=password]').fill('synthetic-password');await form.locator('button[type=submit]').click();await idle(guest);await guest.locator('#modal[open] #modalBody h2').waitFor();assert.equal(await guest.locator('#modalBody h2').first().innerText(),'Synthetic product 42');assert.equal(await guest.locator('#modalBody [data-add-detail]').isEnabled(),true);
 assert.equal((await rpc('account_snapshot',{},accounts.get('buyer2@example.invalid'))).orders.length,0);
 const priorMessages=(await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n;
 await guest.locator('.product-support').click();await guest.locator('#chat-message').waitFor();
 assert((await guest.locator('#chat-message').inputValue()).includes('Synthetic product 42 (SKU #42)'));
 assert.equal((await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n,priorMessages,'draft is not automatically sent');
 assert.deepEqual(errors,[]);console.log('PASS: real isolated SQL + actual Market browser. AI message link, correct detail, session preserved, no automatic cart or order, manual add, missing SKU, mobile guest sign-in and reopen.');
}finally{await browser.close();await db.close();}
