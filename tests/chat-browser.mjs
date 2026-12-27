// Synthetic verified accounts and browser UI over real isolated SQL; never sends live messages.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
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
await db.exec(read('backend/account_auth.sql'));await db.exec(read('backend/account_checkout.sql'));await db.exec(read('backend/phase1_fulfillment.sql'));await db.exec(read('backend/phase2_variants.sql'));await db.exec(read('backend/phase2_engagement.sql'));await db.exec(read('backend/phase2_addresses.sql'));await db.exec(read('backend/phase2_coupons.sql'));await db.exec(read('backend/account_chat.sql'));await db.exec(read('backend/customer_ai_chat.sql'));await db.exec(read('backend/voice_call_records.sql'));await db.exec(read('backend/controller_ai_instructions.sql'));await db.exec(read('backend/human_voice_calls.sql'));
const recordSecret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
const accounts=new Map(),issued=new Map();
async function add(email,name,admin=false){
 const id=crypto.randomUUID();accounts.set(email,id);
 await db.query("insert into auth.users values($1,$2,now(),$3::jsonb)",[id,email,JSON.stringify({name})]);
 if(admin)await db.query('insert into commerce_lab.account_admins values($1)',[id]);
}
await add('buyer@example.invalid','নাফি');await add('buyer2@example.invalid','নাফি');await add('admin@example.invalid','Seller',true);
const names={market_human_call_create:['p_id','p_thread','p_device'],market_human_call_poll:['p_id','p_device'],market_human_call_action:['p_id','p_device','p_action','p_description'],market_human_call_ai:['p_id','p_device','p_secret'],market_human_call_history:['p_thread'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],lab_public_catalog:[],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],market_voice_call_issue:['p_call','p_secret'],market_voice_call_start:['p_call'],market_voice_call_end:['p_call','p_outcome'],market_voice_call_records:['p_thread']};
const config=read('web/modules/config.js').replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'synthetic';");
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true});
let queue=Promise.resolve(),errors=[],voiceRequests=0,voiceAudio=0,voiceClosed=0,voiceEnd=0,voiceMode='success',toolAck=0,voiceAfterHangup=0,requestedHangup=false;
const voiceToken='auth_tokens/synthetic-fixture-only-1234';

async function rpc(n,args,id){
 const task=queue.then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[n].map(k=>['p_data','p_items','p_address'].includes(k)?JSON.stringify(args[k]):args[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}
  finally{await db.exec('reset role');}
 });
 queue=task.catch(()=>{});return task;
}
async function context(viewport){
 const ctx=await browser.newContext({viewport,permissions:['microphone']});
 await ctx.addInitScript(()=>{
  const original=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
  const sink=new WeakMap();
  Object.defineProperty(AudioContext.prototype,'sinkId',{configurable:true,get(){return sink.get(this)||'';}});
  AudioContext.prototype.setSinkId=async function(id){sink.set(this,id);(window.testAudioSinks??=[]).push(id);};
  navigator.mediaDevices.enumerateDevices=async()=>window.testSpeakerRoutes?[{kind:'audiooutput',deviceId:'default',label:'Default'},{kind:'audiooutput',deviceId:'real-speaker',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'headset',label:'Bluetooth headset'},{kind:'audiooutput',deviceId:'earpiece',label:'Built-in earpiece'}]:[{kind:'audiooutput',deviceId:'default',label:'Default - speaker'}];
 });

 await ctx.routeWebSocket('wss://generativelanguage.googleapis.com/**',ws=>{
  ws.onMessage(msg=>{
   const data=JSON.parse(String(msg));
   if(data.setup){assert.equal(data.setup.model,'models/gemini-live-1');ws.send(JSON.stringify({setupComplete:{}}));}
   else if(data.realtimeInput?.audio){
    const a=data.realtimeInput.audio;assert.equal(a.mimeType,'audio/pcm;rate=16000');assert.equal(Buffer.from(a.data,'base64').length,1280);voiceAudio++;
    if(voiceMode==='farewell'&&!requestedHangup){requestedHangup=true;ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'hangup-1',name:'end_demo_call',args:{}}]}}));}
    else if(voiceMode==='farewell'&&toolAck)voiceAfterHangup++;
    else if(voiceAudio===1)ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.alloc(960).toString('base64')}}]}}}));
   }else if(data.realtimeInput?.audioStreamEnd)voiceEnd++;
   else if(data.toolResponse){assert.equal(voiceMode,'farewell');const f=data.toolResponse.functionResponses;assert.equal(f.length,1);assert.equal(f[0].id,'hangup-1');assert.equal(f[0].name,'end_demo_call');toolAck++;ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.alloc(4800).toString('base64')}}]},turnComplete:true}}));}

  });
  ws.onClose(()=>{voiceClosed++;});
 });

 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname==='sell-sathi.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/agent/voice-demo'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
   voiceRequests++;const payload=req.postDataJSON();assert.equal(payload.consent,'sample-audio-google-v1');
   assert([accounts.get('buyer@example.invalid'),accounts.get('admin@example.invalid')].includes(issued.get((req.headers().authorization||'').replace('Bearer ',''))));
   const headers={'Access-Control-Allow-Origin':origin};
   if(voiceMode==='limit')return route.fulfill({status:429,headers,json:{error:'quota'}});
   const callId=payload.routeId||crypto.randomUUID(),actor=issued.get((req.headers().authorization||'').replace('Bearer ',''));
   if(payload.routeId){const claim=await rpc('market_human_call_ai',{p_id:payload.routeId,p_device:payload.deviceId,p_secret:recordSecret},actor);assert(claim.claimed);}
   await rpc('market_voice_call_issue',{p_call:callId,p_secret:recordSecret},actor);
   return route.fulfill({headers,json:{callId,token:voiceToken,setup:{model:'models/gemini-live-1',generationConfig:{responseModalities:['AUDIO']}},expiresAt:Date.now()+(voiceMode==='expiry'?1300:300000),newSessionExpiresAt:Date.now()+30000}});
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
 const form=page.locator('[data-form=account-login]');await form.locator('[name=email]').fill(email);await form.locator('[name=password]').fill('synthetic-password');await form.locator('button').click();
 await idle(page);await page.locator('.chat-shell').waitFor();
}
async function send(p,body){await p.locator('#chat-message').fill(body);await p.locator('.chat-send').click();await idle(p);await p.locator('.chat-text').filter({hasText:body}).last().waitFor();}
try{
 const buyer=await context({width:390,height:844});
 await login(buyer,'buyer','buyer@example.invalid');
 assert.equal(await buyer.locator('[data-form=market-chat] button[type=submit]').count(),1);
 assert.equal(await buyer.locator('[data-human-call]').count(),1);assert.equal(await buyer.locator('.chat-ai-send').count(),0);assert.equal(await buyer.locator('[data-chat-refresh]').count(),1);
 assert((await buyer.locator('.chat-safety').innerText()).includes('AI may answer automatically'));
 await buyer.locator('[data-human-call]').click();
 await buyer.locator('[data-ai-consent]').check();await buyer.locator('[data-human-start]').click();
 const buyerDemo=buyer.locator('.voice-demo-dialog');await buyerDemo.waitFor({timeout:20000});
 
 await buyerDemo.getByText('Connected · speak in Bangla',{exact:true}).waitFor({timeout:15000});
 await buyerDemo.locator('[data-voice-speaker]').click();
 await buyerDemo.getByText(/Your phone\/browser controls its speaker/).waitFor();
 assert.equal(await buyerDemo.locator('[data-voice-speaker]').getAttribute('aria-pressed'),'false');
 await buyerDemo.locator('[data-route-close]').click();

 await buyerDemo.locator('[data-voice-end]').click();
 await buyerDemo.locator('[data-voice-close]').click();await buyerDemo.waitFor({state:'hidden'});
 await buyer.locator('.chat-line.outgoing .chat-call-record').filter({hasText:'SalesSathi AI Call'}).waitFor({timeout:15000});
 const recorded=await rpc('market_voice_call_records',{p_thread:null},accounts.get('buyer@example.invalid'));
 assert.equal(recorded.length,1);assert.equal(recorded[0].outcome,'user_ended');assert(Number.isInteger(recorded[0].duration_seconds));
 assert.equal((await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n,0);
 if(process.env.VOICE_UI_PREVIEW)await buyer.screenshot({path:process.env.VOICE_UI_PREVIEW+'/call-summary.png'});
 console.log('PASS buyer call summary survives DB round trip and does not create AI/text messages');

 // Reset mock counters for the administrator test below.
 voiceRequests=voiceAudio=voiceClosed=voiceEnd=0;
 await send(buyer,'দাম কত?');assert((await buyer.locator('.chat-line.outgoing').filter({hasText:'দাম কত?'}).innerText()).includes('দাম কত?'));
 const admin=await context({width:390,height:844});await admin.addInitScript(()=>{window.testSpeakerRoutes=true});await login(admin,'admin','admin@example.invalid');
 // Real Chromium microphone capture with a synthetic device and mocked Gemini socket.
 await admin.setViewportSize({width:320,height:740});
 await admin.locator('[data-voice-demo-open]:visible').first().click();
 const dialog=admin.locator('.voice-demo-dialog');
 await dialog.waitFor();assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth));assert.equal(await dialog.locator('[data-voice-start]').isDisabled(),true);assert.equal(voiceRequests,0);
 await dialog.locator('[data-voice-consent]').check();await dialog.locator('[data-voice-start]').click();
 await dialog.getByText('Connected · speak in Bangla',{exact:true}).waitFor({timeout:15000});
 for(let i=0;i<35&&voiceAudio===0;i++)await admin.waitForTimeout(100);
 assert(voiceAudio>0,'PCM streamed from fake microphone');
 await dialog.locator('[data-voice-speaker]').click();await dialog.getByText('Loudspeaker selected.',{exact:true}).waitFor();
 assert.equal(await dialog.locator('[data-voice-speaker]').getAttribute('aria-pressed'),'true');
 assert.equal(await admin.evaluate(()=>window.testAudioSinks.at(-1)),'real-speaker');
 await dialog.locator('[data-voice-earpiece]').click();await dialog.getByText('Earpiece selected.',{exact:true}).waitFor();
 assert.equal(await dialog.locator('[data-voice-earpiece]').getAttribute('aria-pressed'),'true');
 assert.equal(await admin.evaluate(()=>window.testAudioSinks.at(-1)),'earpiece');
 await dialog.locator('[data-route-default]').click();await dialog.getByText(/Using the system default output/).waitFor();
 assert.equal(await dialog.locator('[data-voice-speaker]').getAttribute('aria-pressed'),'false');
 assert.equal(await admin.evaluate(()=>window.testAudioSinks.at(-1)),'');
 await dialog.locator('[data-route-close]').click();
 console.log('PASS browser speaker route and return to default, plus unsupported mobile fallback');

 if(process.env.VOICE_UI_PREVIEW)await admin.screenshot({path:process.env.VOICE_UI_PREVIEW+'/voice-active.png'});
 await dialog.locator('[data-voice-mute]').click();assert.equal(await dialog.locator('[data-mute-label]').innerText(),'Unmute mic');await admin.waitForTimeout(150);assert(voiceEnd>0);
 const mutedAt=voiceAudio;await admin.waitForTimeout(250);assert.equal(voiceAudio,mutedAt);
 await dialog.locator('[data-voice-mute]').click();await admin.waitForTimeout(250);assert(voiceAudio>mutedAt);
 await dialog.locator('[data-voice-end]').click();await dialog.getByText(/Call ended\./).waitFor();await admin.waitForTimeout(150);assert(voiceClosed>0);
 // Provider quota error should stop microphone/socket and allow a later explicit retry.
 // Explicit model hang-up function: mute immediately, play farewell and close.
 voiceMode='farewell';toolAck=voiceAfterHangup=0;requestedHangup=false;
 const priorClosed=voiceClosed;
 await dialog.locator('[data-voice-start]').click();await dialog.getByText(/AI ended the call\./).waitFor({timeout:16000});
 assert.equal(toolAck,1);assert.equal(voiceAfterHangup,0);
 await admin.waitForTimeout(200);assert(voiceClosed>priorClosed);
 assert(await dialog.locator('[data-voice-live-controls]').isHidden());
 if(process.env.VOICE_UI_PREVIEW)await admin.screenshot({path:process.env.VOICE_UI_PREVIEW+'/voice-ended.png'});
 voiceMode='limit';await dialog.locator('[data-voice-start]').click();await dialog.getByText('Free demo quota reached. Try later.').waitFor();
 voiceMode='expiry';await dialog.locator('[data-voice-start]').click();await dialog.getByText(/Five-minute demo limit reached\./).waitFor({timeout:12000});
 await dialog.locator('[data-voice-close]').click();await dialog.waitFor({state:'hidden'});
 voiceMode='success';await admin.setViewportSize({width:390,height:844});console.log('PASS consent, synthetic PCM capture/playback, mute/unmute, end, quota failure, expiry, verified customer and admin consent');
 await admin.locator('.chat-thread').first().waitFor();assert.equal(await admin.locator('[data-chat-refresh]').count(),1);await admin.locator('.chat-thread').first().click();assert.equal(await admin.locator('[data-chat-refresh]').count(),1);
 await admin.locator('#chat-stream').getByText('দাম কত?',{exact:true}).waitFor();await admin.locator('.chat-line.incoming .chat-call-record').waitFor();assert((await admin.locator('.chat-line.incoming').filter({hasText:'দাম কত?'}).innerText()).includes('দাম কত?'));
 await send(admin,'হ্যাঁ, পাওয়া যাবে।');
 await buyer.getByText('হ্যাঁ, পাওয়া যাবে।',{exact:true}).waitFor({timeout:15000});
 assert.equal(await buyer.locator('.chat-line.incoming').count(),1);
 assert.equal(await buyer.locator('.chat-attribution').innerText(),'Human');
 await buyer.locator('[data-chat-emoji-toggle]').click();await buyer.locator("[data-chat-emoji='👍']").click();
 assert.equal(await buyer.locator('#chat-message').inputValue(),'👍');await buyer.locator('.chat-send').click();await idle(buyer);
 await admin.locator('#chat-stream').getByText('👍',{exact:true}).waitFor({timeout:15000});
 const other=await context({width:390,height:844});await login(other,'buyer','buyer2@example.invalid');
 await other.getByText('Need help?',{exact:true}).waitFor();
 assert.equal(await other.locator('.chat-text').count(),0);assert.equal(await other.locator('.chat-call-record').count(),0);
 await send(other,'<img src=x onerror=alert(1)>');assert.equal(await other.locator('.chat-text img').count(),0);
 await admin.locator('[data-chat-back]').click();await admin.locator('.chat-thread').nth(1).waitFor({timeout:15000});
 assert.equal(await admin.locator('.chat-thread').count(),2);
 // Verify both same-name conversations are distinct.
 const ids=await admin.locator('.chat-thread').evaluateAll(xs=>xs.map(x=>x.dataset.chatThread));assert.notEqual(ids[0],ids[1]);
 await admin.locator('.chat-thread').filter({hasText:'দাম কত?'}).count().catch(()=>0);
 await admin.locator('.chat-thread').filter({hasText:'You:'}).count().catch(()=>0);
 await admin.setViewportSize({width:1280,height:900});await admin.locator('.chat-thread').filter({hasText:'👍'}).click();
 await admin.locator('#chat-stream').getByText('হ্যাঁ, পাওয়া যাবে।',{exact:true}).waitFor();
 assert.equal(await admin.locator('.chat-sidebar').isVisible(),true);assert.equal(await admin.locator('[data-chat-refresh]:visible').count(),1);
 assert.equal(await buyer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 if(process.env.CHAT_PREVIEW)await buyer.screenshot({path:process.env.CHAT_PREVIEW});
 // Leaving chat resets state and prevents another account seeing old messages.
 await buyer.locator('[data-chat-back]').click();await buyer.locator('.account-head').click();await buyer.locator('[data-logout]').click();await idle(buyer);assert.equal(await buyer.locator('.chat-text').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: two-way buyer/admin chat, automatic refresh, emoji, safe rendering, same-name privacy, mobile + desktop layout, account/logout isolation');
}finally{await browser.close();await queue;await db.close();await new Promise(resolve=>workletServer.close(resolve));}
