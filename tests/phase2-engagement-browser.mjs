// Browser test of actual engagement module with isolated SQL, synthetic login and fixture routes.
// Parent wires these same exports into product detail/account navigation; no hosted calls are made.
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='https://engagement-test.example.invalid';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const db=new PGlite();
const ids={buyer:crypto.randomUUID(),other:crypto.randomUUID(),admin:crypto.randomUUID()};
const tokens=new Map(Object.entries(ids).map(([name,id])=>[name+'-fixture-token',id]));
const names={market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_action:['p_action','p_data','p_key']};
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
await db.exec("insert into commerce_lab.templates select n,'Product '||n,'test',500+n,10,4.2,0,'','test',n,1 from generate_series(1,500)n");
for(const f of ['account_auth','account_checkout','phase1_fulfillment','phase2_engagement'])await db.exec(read('backend/'+f+'.sql'));
for(const [k,v] of Object.entries(ids))await db.query('insert into auth.users values($1,$2,now(),$3::jsonb)',[v,k+'@example.invalid',JSON.stringify({name:k})]);
await db.query('insert into commerce_lab.account_admins values($1)',[ids.admin]);
let queue=Promise.resolve();
const rpc=(n,args,id)=>{const task=queue.then(async()=>{
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
 try{const v=names[n].map(k=>k==='p_data'?JSON.stringify(args[k]):args[k]);return (await db.query('select public.'+n+'('+v.map((_,i)=>'$'+(i+1)).join(',')+') as v',v)).rows[0].v;}
 finally{await db.exec('reset role');}
});queue=task.catch(()=>{});return task;};
const act=(who,action,data)=>rpc('account_action',{p_action:action,p_data:data,p_key:crypto.randomUUID()},ids[who]);
const o=await act('buyer','checkout',{items:[{id:1,quantity:1,price:501}],delivery_address:{name:'Fixture',phone:'01700000000',district:'Dhaka',area:'Demo',street:'Sample street'},payment_method:'cod_preview',preview_ack:true,fulfillment_version:1,delivery_fee_quote:60});
for(const action of ['confirm','pack','ship','deliver'])await act('admin',action,{order_id:o.order_id});

const config=read('web/modules/config.js').replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'synthetic';");
let holdPersonal=false,releasePersonal=null,personalPending=null;
const html='<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/engagement.css"><body><main id="app"></main><dialog id="modal"><div id="modalBody"></div></dialog><div id="toast" hidden></div><button id="open-wishlist">Wishlist</button><button id="open-product">Product</button><button id="switch-account">Switch buyer</button><script type="module" src="/fixture.mjs"></script></body></html>';
const fixture=`
import {state} from './modules/state.js';
import {saveSession} from './modules/account-session.js';
import {mountEngagement,wishlistView,mountWishlist,unmountWishlist,resetEngagement,handleEngagementClick,handleEngagementSubmit} from './modules/engagement.js';
import {unmountEngagementPanel} from './modules/storefront/typed/engagement-react.js';
const buyer=who=>{resetEngagement(); saveSession({access_token:who+'-fixture-token',refresh_token:'fixture',expires_at:Date.now()/1000+3600,recovery:false});state.role='buyer';state.data.email=who+'@example.invalid';};
const product=()=>{state.page='store';unmountWishlist();unmountEngagementPanel();const host=document.createElement('section');host.className='panel engagement';host.dataset.engagementProduct='1';document.getElementById('app').replaceChildren(host);void mountEngagement(1);};
const wishlist=()=>{state.page='wishlist';unmountEngagementPanel();wishlistView(document.getElementById('app'));void mountWishlist();};
const initial=new URLSearchParams(location.search).get('who');
if(initial==='buyer')buyer('buyer');
document.getElementById('open-wishlist').onclick=wishlist;
document.getElementById('open-product').onclick=product;
document.getElementById('switch-account').onclick=()=>{buyer('other');wishlist();};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||state.busy)return;if(b.dataset.product){product();return}handleEngagementClick(e,b.dataset);});
document.addEventListener('submit',e=>{e.preventDefault();handleEngagementSubmit(e.target,new FormData(e.target));});
product();
`;
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args||['--no-sandbox']),'--no-proxy-server'],headless:true});
try{
 const context=await browser.newContext({viewport:{width:320,height:800}});
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.origin!==origin){await route.abort();return;}
  if(url.pathname.startsWith('/rest/v1/rpc/')){
   const n=url.pathname.split('/').at(-1);assert(Object.hasOwn(names,n),n);
   try{
     const token=(req.headers().authorization||'').replace('Bearer ','');
     const result=await rpc(n,req.postDataJSON(),tokens.get(token));
     if(holdPersonal&&n==='market_engagement_state'&&token==='buyer-fixture-token'){
      holdPersonal=false;const gate=new Promise(resolve=>{releasePersonal=resolve});personalPending();await gate;
     }
     await route.fulfill({status:200,json:result});
    }
   catch(e){await route.fulfill({status:403,json:{message:e.message}});}return;
  }
  const f=url.pathname.slice(1);if(!f){await route.fulfill({status:200,body:html,contentType:'text/html'});return;}
  if(f==='fixture.mjs'){await route.fulfill({status:200,body:fixture,contentType:'application/javascript'});return;}
  if(!/^(?:style\.css|styles\/[a-z-]+\.css|engagement\.css|modules\/(?:[a-z-]+\/)*[a-z-]+\.js)$/.test(f)){await route.fulfill({status:404,body:'not found'});return;}
  await route.fulfill({status:200,body:f==='modules/config.js'?config:read('web/'+f),contentType:f.endsWith('.css')?'text/css':'application/javascript'});
 });
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 await p.goto(origin+'/?who=buyer');await p.getByText('No verified demo ratings yet.').waitFor();await fit();
 await p.getByRole('button',{name:'♡ Save to wishlist'}).click();await p.getByRole('button',{name:'♥ Saved in wishlist · Remove'}).waitFor();
 await p.locator('[data-form=demo-review] [name=rating]').selectOption('5');await p.locator('[data-form=demo-review] [name=feedback]').selectOption('quality');
 await p.getByRole('button',{name:'Submit demo review'}).click();await p.getByText('Product quality · 1').waitFor();await fit();
 assert.equal(await p.locator('[data-form=demo-review]').count(),0);
 await p.locator('#open-wishlist').click();await p.getByText('Product 1',{exact:true}).waitFor();await fit();assert.equal(await p.locator('[data-product="1"]').count(),1);
 await p.getByRole('button',{name:'View product'}).click();await p.getByRole('button',{name:'♥ Saved in wishlist · Remove'}).waitFor();
 // Hold a genuine buyer-only RPC response while switching accounts.
 holdPersonal=true;const pending=new Promise(resolve=>{personalPending=resolve});
 await p.locator('#open-product').click();await pending;
 await p.locator('#switch-account').click();await p.getByText('No saved products yet.',{exact:false}).waitFor();
 releasePersonal();
 await p.locator('#open-product').click();await p.getByRole('button',{name:'♡ Save to wishlist'}).waitFor();assert.equal(await p.locator('[data-form=demo-review]').count(),0);
 await context.close();
 console.log('PASS isolated 320px browser engagement: wishlist save/list/exact SKU, rating submit/aggregate, switch-account isolation, other buyer cannot review; no horizontal overflow/page errors.');
 assert.deepEqual(errors,[]);
}finally{await browser.close();await db.close();}
