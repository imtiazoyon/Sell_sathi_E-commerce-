// Synthetic verified accounts and browser UI over real isolated SQL; never sends live messages.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {createWorker}=await import(process.env.CONTROLLER_WORKER||new URL('../../fast-text-controller/worker/index.mjs',import.meta.url).href);
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='http://127.0.0.1:38749';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
// AudioWorklet fetch can bypass Playwright's frame request router.
const workletServer=http.createServer((req,res)=>{
 if(req.url==='/modules/voice/capture-worklet.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end(read('web/modules/voice/capture-worklet.js'));}
 else{res.writeHead(404);res.end();}
});
await new Promise((resolve,reject)=>{workletServer.once('error',reject);workletServer.listen(38749,'127.0.0.1',resolve);});
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await db.exec(read('backend/account_auth.sql'));await db.exec(read('backend/account_checkout.sql'));await db.exec(read('backend/phase1_fulfillment.sql'));await db.exec(read('backend/phase2_variants.sql'));await db.exec(read('backend/phase2_engagement.sql'));await db.exec(read('backend/phase2_addresses.sql'));await db.exec(read('backend/phase2_coupons.sql'));await db.exec(read('backend/account_chat.sql'));await db.exec(read('backend/customer_ai_chat.sql'));await db.exec(read('backend/customer_ai_timer.sql'));await db.exec(read('backend/voice_call_records.sql'));await db.exec(read('backend/controller_ai_instructions.sql'));await db.exec(read('backend/human_voice_calls.sql'));await db.exec(read('backend/shared_ai_context.sql'));await db.exec(read('backend/voice_catalog_search.sql'));await db.exec(read('backend/text_reply_context.sql'));await db.exec('update commerce_lab.customer_ai_config set enabled=true');
const recordSecret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
const accounts=new Map(),issued=new Map();
async function add(email,name,admin=false){
 const id=crypto.randomUUID();accounts.set(email,id);
 await db.query("insert into auth.users values($1,$2,now(),$3::jsonb)",[id,email,JSON.stringify({name})]);
 if(admin)await db.query('insert into commerce_lab.account_admins values($1)',[id]);
}
await add('buyer@example.invalid','নাফি');await add('buyer2@example.invalid','নাফি');await add('admin@example.invalid','Seller',true);
const names={market_ai_claim:['p_thread','p_message','p_secret'],market_text_reply_context:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_shared_text_save:['p_thread','p_message','p_reply','p_ids','p_topic','p_secret'],market_voice_catalog_search:['p_call','p_device','p_query','p_mode','p_max_price','p_secret'],market_shared_voice_claim:['p_call','p_device','p_secret'],market_shared_voice_search:['p_call','p_device','p_query','p_secret'],market_shared_voice_remember:['p_call','p_device','p_ids','p_topic','p_secret'],market_shared_forget:[],market_human_call_create:['p_id','p_thread','p_device'],market_human_call_poll:['p_id','p_device'],market_human_call_action:['p_id','p_device','p_action','p_description'],market_human_call_ai:['p_id','p_device','p_secret'],market_human_call_history:['p_thread'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],lab_public_catalog:[],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],market_voice_call_issue:['p_call','p_secret'],market_voice_call_start:['p_call'],market_voice_call_end:['p_call','p_outcome'],market_voice_call_records:['p_thread']};
const config=read('web/modules/config.js').replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'synthetic';");
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true});
let queue=Promise.resolve(),errors=[],voiceRequests=0,voiceAudio=0,voiceClosed=0,voiceEnd=0,voiceMode='success',toolAck=0,voiceAfterHangup=0,requestedHangup=false,sharedSearch=false,sharedRemember=false,catalogDone=false;
const voiceToken='auth_tokens/synthetic-fixture-only-1234';

async function rpc(n,args,id){
 const task=queue.then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[n].map(k=>['p_data','p_items','p_address'].includes(k)?JSON.stringify(args[k]):args[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}
  finally{await db.exec('reset role');}
 });
 queue=task.catch(()=>{});return task;
}
let tracking=false,events=[],modelCalls=0;
const worker=createWorker(async (url,opts)=>{
 const n=url.split('/').at(-1);
 if(!Object.hasOwn(names,n))throw Error('Unexpected Worker route '+n);
 const u=issued.get((opts.headers.Authorization||'').replace('Bearer ','')),args=JSON.parse(opts.body);
 events.push(n);
 try{return Response.json(await rpc(n,args,u));}catch(e){console.error('Synthetic Worker RPC denial',n,e.message);return Response.json({error:'fixture denial'},{status:403});}
});
const env={AI_DEMO_ENABLED:'true',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:recordSecret,AGENT_LIMITER:{limit:async()=>({success:true})},AI:{run:async()=>{modelCalls++;return {choices:[{message:{content:'Fixture AI suggestion'}}]}}}};
async function context(viewport){
 const ctx=await browser.newContext({viewport,permissions:['microphone']});
 await ctx.addInitScript(()=>{
  const original=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
  const sink=new WeakMap();
  Object.defineProperty(AudioContext.prototype,'sinkId',{configurable:true,get(){return sink.get(this)||'';}});
  AudioContext.prototype.setSinkId=async function(id){sink.set(this,id);(window.testAudioSinks??=[]).push(id);};
  navigator.mediaDevices.enumerateDevices=async()=>window.testSpeakerRoutes?[{kind:'audiooutput',deviceId:'default',label:'Default'},{kind:'audiooutput',deviceId:'real-speaker',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'headset',label:'Bluetooth headset'}]:[{kind:'audiooutput',deviceId:'default',label:'Default - speaker'}];
 });

 await ctx.routeWebSocket('wss://generativelanguage.googleapis.com/**',ws=>{
  ws.onMessage(msg=>{
   const data=JSON.parse(String(msg));
   if(data.setup){assert.equal(data.setup.model,'models/gemini-live-1');ws.send(JSON.stringify({setupComplete:{}}));}
   else if(data.realtimeInput?.audio){
    const a=data.realtimeInput.audio;assert.equal(a.mimeType,'audio/pcm;rate=16000');assert.equal(Buffer.from(a.data,'base64').length,1280);voiceAudio++;
    if(voiceMode==='catalog'&&!sharedSearch){sharedSearch=true;ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'lookup-plain',name:'find_market_products',args:{query:'42',mode:'suggest',maxPrice:600}},{id:'lookup-compare',name:'find_market_products',args:{query:'43',mode:'search'}}]}}));}
    else if(voiceMode==='shared'&&!sharedSearch){sharedSearch=true;ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'lookup-1',name:'find_market_products',args:{query:'42',mode:'search'}}]}}));}
    else if(voiceMode==='farewell'&&!requestedHangup){requestedHangup=true;ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'hangup-1',name:'end_demo_call',args:{}}]}}));}
    else if(voiceMode==='farewell'&&toolAck)voiceAfterHangup++;
    else if(voiceAudio===1)ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.alloc(960).toString('base64')}}]}}}));
   }else if(data.realtimeInput?.audioStreamEnd)voiceEnd++;
   else if(data.toolResponse&&voiceMode==='catalog'){const f=data.toolResponse.functionResponses[0];assert.equal(f.name,'find_market_products');assert.equal(f.response.result.products[0].id,42);assert.equal(f.response.result.products[0].price_bdt,542);assert.equal(data.toolResponse.functionResponses[1].response.result.products[0].id,43);catalogDone=true;}
   else if(data.toolResponse&&voiceMode==='shared'){
    const f=data.toolResponse.functionResponses[0];
    if(f.name==='find_market_products'){assert.equal(f.response.result.products[0].id,42);ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'remember-1',name:'remember_public_context',args:{productIds:[42],topic:'price'}}]}}));}
    else if(f.name==='remember_public_context'){assert.equal(f.response.result.saved,true);sharedRemember=true;}
    else assert.fail('Unexpected tool');
   }else if(data.toolResponse){assert.equal(voiceMode,'farewell');const f=data.toolResponse.functionResponses;assert.equal(f.length,1);assert.equal(f[0].id,'hangup-1');assert.equal(f[0].name,'end_demo_call');toolAck++;ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.alloc(4800).toString('base64')}}]},turnComplete:true}}));}

  });
  ws.onClose(()=>{voiceClosed++;});
 });

 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname==='sell-sathi.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/agent/customer'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
   events.push('AI_START');
   const headers=new Headers(await req.allHeaders());headers.set('Origin','https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev');
   const reply=await worker.fetch(new Request(url.href,{method:'POST',headers,body:req.postData()}),env);
   events.push('AI_SAVED');
   if(!reply.ok)console.error('Synthetic Worker response',reply.status,await reply.clone().text());
   return route.fulfill({status:reply.status,headers:{'Access-Control-Allow-Origin':origin,'Content-Type':'application/json'},body:await reply.text()});
  }
  if(url.hostname==='sell-sathi.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/agent/voice-demo'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
   voiceRequests++;const payload=req.postDataJSON();assert.equal(payload.consent,voiceMode==='shared'?'public-context-audio-google-v1':'sample-audio-google-v1');assert.equal(payload.idlePolicy,'silence-v1');if(payload.routeId)assert.equal(payload.catalogPolicy,'catalog-v2');
   assert([accounts.get('buyer@example.invalid'),accounts.get('admin@example.invalid')].includes(issued.get((req.headers().authorization||'').replace('Bearer ',''))));
   const headers={'Access-Control-Allow-Origin':origin};
   if(voiceMode==='limit')return route.fulfill({status:429,headers,json:{error:'quota'}});
   const callId=payload.routeId||crypto.randomUUID(),actor=issued.get((req.headers().authorization||'').replace('Bearer ',''));
   if(payload.routeId){const claim=voiceMode==='shared'?await rpc('market_shared_voice_claim',{p_call:payload.routeId,p_device:payload.deviceId,p_secret:recordSecret},actor):await rpc('market_human_call_ai',{p_id:payload.routeId,p_device:payload.deviceId,p_secret:recordSecret},actor);assert(claim.claimed);}
   await rpc('market_voice_call_issue',{p_call:callId,p_secret:recordSecret},actor);
   return route.fulfill({headers,json:{callId,token:voiceToken,setup:{model:'models/gemini-live-1',generationConfig:{responseModalities:['AUDIO']},tools:[{functionDeclarations:[{name:'end_demo_call'},{name:'find_market_products'},...(voiceMode==='shared'?[{name:'remember_public_context'}]:[]),{name:'wait_demo_call'}]}]},expiresAt:Date.now()+(voiceMode==='expiry'?1300:300000),newSessionExpiresAt:Date.now()+30000}});
  }
  if(url.hostname==='sell-sathi.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/agent/voice-context'){
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const b=req.postDataJSON(),u=issued.get((req.headers().authorization||'').replace('Bearer ',''));
   const args={p_call:b.routeId,p_device:b.deviceId,p_secret:recordSecret};
   const value=b.action==='catalog'?{products:await rpc('market_voice_catalog_search',{...args,p_query:b.query,p_mode:b.mode,p_max_price:b.maxPrice??null},u)}:await rpc('market_shared_voice_remember',{...args,p_ids:b.productIds,p_topic:b.topic},u);
   return route.fulfill({headers,json:value});
  }
  if(url.origin!==origin){await route.abort();return;}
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
   const n=url.pathname.split('/').at(-1);assert(Object.hasOwn(names,n),n);
   if(tracking){events.push('UI_'+n);if(n==='market_voice_call_records'||n==='market_human_call_history')await new Promise(r=>setTimeout(r,1800));}

   try{await route.fulfill({status:200,json:await rpc(n,req.postDataJSON(),issued.get((req.headers().authorization||'').replace('Bearer ','')))});}
   catch(e){await route.fulfill({status:403,json:{message:e.message}});}return;
  }
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!/^(?:index\.html|style\.css|styles\/[a-z-]+\.css|engagement\.css|saved-addresses\.css|human-call\.css|app\.js|modules\/(?:[a-z-]+\/)*[a-z-]+\.js|assets\/chat-pattern\.svg)$/.test(file)){await route.fulfill({status:404,body:'not found'});return;}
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
 await buyer.waitForTimeout(1000);tracking=true;events=[];
 await buyer.locator('#chat-message').fill('Synthetic product 42 price');
 await buyer.locator('.chat-send').click();
 await buyer.locator('.chat-text').filter({hasText:'542'}).last().waitFor({timeout:10000});
 assert.equal(modelCalls,0);
 assert(events.indexOf('AI_START')>events.indexOf('UI_market_chat_send'));
 assert(events.indexOf('AI_START')<events.indexOf('UI_market_chat_list'));
 assert(events.includes('market_text_reply_context'));
 assert(!events.includes('lab_public_catalog'));
 assert(events.indexOf('AI_SAVED')<events.indexOf('UI_market_voice_call_records'));
 // The message becomes visible while slow unrelated call history is still pending.
 assert(await buyer.locator('.chat-text').filter({hasText:'542'}).last().isVisible());
 await idle(buyer);
 assert.deepEqual(errors,[]);
 console.log('PASS actual browser, persisted message starts AI before inbox refresh, exact fact uses no provider, compact claimed catalog, reply painted before delayed call metadata.');
}catch(e){console.error('Synthetic event order',events,'model calls',modelCalls,'browser errors',errors);throw e;}finally{await browser.close();await db.close();workletServer.close();}
