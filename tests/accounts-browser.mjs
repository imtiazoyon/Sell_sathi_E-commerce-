// Isolated UI / SQL integration; the Auth provider is a synthetic stub, not real email delivery.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), {chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='http://127.0.0.1:38741';
const read=(p)=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'test',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await db.exec(read('backend/account_auth.sql'));await db.exec(read('backend/account_checkout.sql'));await db.exec(read('backend/phase1_fulfillment.sql'));await db.exec(read('backend/phase2_variants.sql'));await db.exec(read('backend/phase2_engagement.sql'));await db.exec(read('backend/phase2_addresses.sql'));await db.exec(read('backend/phase2_coupons.sql'));
const users=new Map();const issued=new Map();
async function add(email,name,confirmed,admin=false){
 const id=crypto.randomUUID();
 users.set(email,{id,confirmed,password:'synthetic-password'});
 await db.query("insert into auth.users values($1,$2,case when $3 then now() else null end,$4::jsonb)",[id,email,confirmed,JSON.stringify({name})]);
 if(admin)await db.query("insert into commerce_lab.account_admins values($1)",[id]);
}
await add('buyer@example.invalid','ক্রেতা পরীক্ষণ',true);
await add('admin@example.invalid','Admin test',true,true);
const names={account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],lab_public_catalog:[],lab_snapshot:['p_token'],lab_open:['p_admin','p_buyer'],lab_action:['p_token','p_action','p_data','p_key']};
const config=read('web/modules/config.js').replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'synthetic';");
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server'],headless:true});
let signup,resetPassword,errors=[],legacyRPCs=0,snapshotUnavailable=false;
try{
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.route('**/*',async(route)=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin){await route.abort();return;}
  const path=url.pathname;
  if(path.startsWith('/auth/v1/')){
   const data=req.postDataJSON()||{};
   if(path.endsWith('/signup')){
    signup=data;await route.fulfill({status:200,json:{user:{email:data.email}}});return;
   }
   if(path.endsWith('/user')&&req.method()==='PUT'){
    const userId=issued.get((req.headers().authorization||'').replace('Bearer ',''));
    if(!userId)return route.fulfill({status:401,json:{error_code:'invalid_session'}});
    resetPassword=data.password;await route.fulfill({status:200,json:{}});return;
   }
   if(path.endsWith('/recover')||path.endsWith('/resend')||path.endsWith('/logout')){
    await route.fulfill({status:200,json:{}});return;
   }
   if(path.endsWith('/token')){
    const u=users.get(data.email);
    if(!u||u.password!==data.password){await route.fulfill({status:400,json:{error_code:'invalid_credentials'}});return;}
    if(!u.confirmed){await route.fulfill({status:400,json:{error_code:'email_not_confirmed'}});return;}
    const t=crypto.randomUUID();issued.set(t,u.id);await route.fulfill({status:200,json:{access_token:t,refresh_token:crypto.randomUUID(),expires_in:3600}});return;
   }
   await route.fulfill({status:400,json:{}});return;
  }
  if(path.startsWith('/rest/v1/rpc/')){
   const n=path.split('/').at(-1),args=req.postDataJSON();if(n==='account_snapshot'&&snapshotUnavailable)return route.fulfill({status:503,json:{message:'Synthetic offline'}});if(n==='market_human_call_poll')return route.fulfill({status:200,json:null});assert(Object.hasOwn(names,n),n);if(['lab_open','lab_snapshot','lab_action'].includes(n))legacyRPCs++;
   const id=issued.get((req.headers().authorization||'').replace('Bearer ',''));
   try{
    await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
    const values=names[n].map(k=>['p_data','p_items','p_address'].includes(k)?JSON.stringify(args[k]):args[k]);
    const result=(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;
    await route.fulfill({status:200,json:result});
   }catch(e){await route.fulfill({status:403,json:{message:e.message}});}
   finally{await db.exec('reset role');}
   return;
  }
  const file=path==='/'?'index.html':path.slice(1);
  if(!/^(?:index\.html|style\.css|styles\/[a-z-]+\.css|engagement\.css|saved-addresses\.css|password-eye\.(?:js|css)|app\.js|modules\/(?:[a-z-]+\/)*[a-z-]+\.js)$/.test(file)){await route.fulfill({status:404,body:'not found'});return;}
  await route.fulfill({status:200,body:file==='modules/config.js'?config:read('web/'+file),contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html'});
 });
 await context.addInitScript(()=>{if(!sessionStorage.getItem('legacy-fixture-injected')){sessionStorage.setItem('legacy-fixture-injected','1');sessionStorage.setItem('ss-commerce-lab-v1',JSON.stringify({token:'a'.repeat(64),admin:'b'.repeat(64),buyer:'a'.repeat(64)}));sessionStorage.setItem('ss-commerce-lab-v1-cart',JSON.stringify({1:5}));}});
 const page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
 const idle=()=>page.locator('body[aria-busy=true]').waitFor({state:'hidden'});
 const click=async(s)=>{await page.locator(s+':visible').first().click();await idle();};
 const fill=async(s,t)=>page.locator(s).fill(t);
 await page.goto(origin+'/');await page.locator('[data-product]').first().waitFor();assert.equal(await page.locator('#cartCount').innerText(),'0');assert.equal(await page.evaluate(()=>sessionStorage.getItem('ss-commerce-lab-v1')),null);
 await click('[data-nav=login]');assert.equal(await page.locator('[data-form=account-login]').count(),1);assert.equal(await page.locator('[data-account-role], [data-create], [data-role], details').count(),0);assert(!(await page.locator('[data-form=account-login]').innerText()).match(/demo|test|admin/i));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);if(process.env.LOGIN_PREVIEW){await page.screenshot({path:process.env.LOGIN_PREVIEW+'-mobile.png'});await page.setViewportSize({width:1280,height:900});await page.screenshot({path:process.env.LOGIN_PREVIEW+'-desktop.png'});await page.setViewportSize({width:390,height:844});}const eye=page.locator('[data-form=account-login] .password-eye');
 await page.locator('[name=password]').fill('synthetic-password');assert.equal(await eye.count(),1);assert.equal(await page.locator('[name=password]').getAttribute('type'),'password');
 await eye.click();assert.equal(await page.locator('[name=password]').getAttribute('type'),'text');assert.equal(await eye.getAttribute('aria-pressed'),'true');
 await eye.click();assert.equal(await page.locator('[name=password]').getAttribute('type'),'password');
 await click('[data-auth-mode=register]');assert.equal(await page.locator('.account-form .password-eye').count(),2);assert.equal(await page.locator('[name=password]').inputValue(),'');
 await fill('[name=name]','নতুন ক্রেতা');await fill('[name=email]','pending@example.invalid');await fill('[name=password]','synthetic-password');await fill('[name=confirm]','different-password');await click('[data-form=account-register] button[type=submit]');assert(!signup);assert((await page.locator('#toast').innerText()).includes('Passwords do not match'));
 await fill('[name=confirm]','synthetic-password');await click('[data-form=account-register] button[type=submit]');assert.equal(signup.data.name,'নতুন ক্রেতা');assert(!('role' in signup.data));await page.getByText('If the email can be registered', {exact:false}).waitFor();
 await add('pending@example.invalid','Pending',false);
 const login=async(email,password)=>{const f='[data-form=account-login]';await fill(f+' [name=email]',email);await fill(f+' [name=password]',password);await click(f+' button[type=submit]');};
 await login('pending@example.invalid','synthetic-password');assert((await page.locator('#toast').innerText()).includes('Verify your email'));
 await login('buyer@example.invalid','synthetic-password');await page.locator('[data-add]').first().waitFor();await click('[data-nav=account]');
 assert((await page.locator('#app').innerText()).includes('ক্রেতা পরীক্ষণ'));assert((await page.locator('#app').innerText()).includes('Verified email'));assert.equal(await page.locator('[data-seller-only]').isVisible(),false);assert.equal(await page.locator('#app [data-nav=admin]').count(),0);
 await page.reload();await idle();await click('[data-nav=account]');assert((await page.locator('#app').innerText()).includes('ক্রেতা পরীক্ষণ'));
 snapshotUnavailable=true;await page.reload();await page.getByText('Your sign-in is saved.',{exact:false}).waitFor();
 snapshotUnavailable=false;await click('[data-session-retry]');await page.getByText('ক্রেতা পরীক্ষণ',{exact:true}).waitFor();
 await click('[data-nav=store]');await page.locator('[data-product]').first().waitFor();await page.goBack();await page.getByText('ক্রেতা পরীক্ষণ',{exact:true}).waitFor();
 page.once('dialog',d=>d.dismiss());await click('[data-logout]');assert((await page.locator('#app').innerText()).includes('ক্রেতা পরীক্ষণ'));
 const reopened=await context.newPage();await reopened.goto(origin+'/');await reopened.locator('[data-product]').first().waitFor();await reopened.locator('[data-nav=account]:visible').first().click();await reopened.getByText('ক্রেতা পরীক্ষণ',{exact:true}).waitFor();await reopened.close();
 page.once('dialog',d=>d.accept());await click('[data-logout]');await login('admin@example.invalid','synthetic-password');await page.getByText('Orders',{exact:true}).first().waitFor();assert.equal(await page.locator('[data-admin=products]').isVisible(),true);
 assert((await page.locator('#app').innerText()).includes('Products'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await click('[data-nav=account]');assert((await page.locator('#app').innerText()).includes('Admin test'));page.once('dialog',d=>d.accept());await click('[data-logout]');
 await click('[data-auth-mode=forgot]');await fill('[name=email]','buyer@example.invalid');await click('[data-form=account-forgot] button[type=submit]');assert((await page.locator('#app').innerText()).includes('If this email has an account'));
 // Synthetic recovery redirect cannot switch to shopper/auth modes or submit another task.
 const recoveryToken=crypto.randomUUID();issued.set(recoveryToken,users.get('buyer@example.invalid').id);
 await page.goto(origin+'/?recovery-test=1#access_token='+recoveryToken+'&refresh_token='+crypto.randomUUID()+'&expires_in=3600&type=recovery');
 await page.locator('[data-form=account-reset]').waitFor();assert.equal(await page.locator('[data-auth-mode]').count(),0);
 await click('[data-nav=store]');assert.equal(await page.locator('[data-form=account-reset]').count(),1);
 await fill('[name=password]','new-synthetic-password');await fill('[name=confirm]','mismatch-password');await click('[data-form=account-reset] button[type=submit]');assert(!resetPassword);
 await fill('[name=confirm]','new-synthetic-password');await click('[data-form=account-reset] button[type=submit]');
 assert.equal(resetPassword,'new-synthetic-password');await page.getByText('Password updated. Please sign in again.').waitFor();
 assert.equal(await page.locator('[data-form=account-login] input[name=password]').inputValue(),'');
 assert.deepEqual(errors,[]);assert.equal(legacyRPCs,0);
 console.log('PASS: 390px browser registration/name, password mismatch, verification pending, single login and server-derived buyer/admin role, refresh/session restore, logout and reset UI (synthetic Auth; real local SQL)');
}finally{await browser.close();await db.close();}
