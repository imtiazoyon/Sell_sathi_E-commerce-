// Synthetic verified accounts and browser UI over real isolated SQL; never sends live messages.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='http://127.0.0.1:38753';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
// AudioWorklet fetch can bypass Playwright's frame request router.
const workletServer=http.createServer((req,res)=>{
 if(req.url==='/modules/voice/capture-worklet.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end(read('web/modules/voice/capture-worklet.js'));}
 else{res.writeHead(404);res.end();}
});
await new Promise((resolve,reject)=>{workletServer.once('error',reject);workletServer.listen(38753,'127.0.0.1',resolve);});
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
// A genuine silent PCM fake microphone, not actual customer audio.
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ss-idle-')),wav=path.join(temp,'silence.wav');
const samples=16000*90,buf=Buffer.alloc(44+samples*2);
buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(16000,24);buf.writeUInt32LE(32000,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(samples*2,40);fs.writeFileSync(wav,buf);
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav],headless:true});
let queue=Promise.resolve(),errors=[],voiceRequests=0,voiceAudio=0,voiceClosed=0,voiceEnd=0,voiceMode='silence',toolAck=0,voiceAfterHangup=0,requestedHangup=false;
const voiceToken='auth_tokens/synthetic-fixture-only-1234';let activeWs;

async function rpc(n,args,id){
 const task=queue.then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[n].map(k=>['p_data','p_items','p_address'].includes(k)?JSON.stringify(args[k]):args[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}
  finally{await db.exec('reset role');}
 });
 queue=task.catch(()=>{});return task;
}
async function context(viewport){
 const ctx=await browser.newContext({viewport,permissions:['microphone'],serviceWorkers:'block'});
 await ctx.addInitScript(()=>{
  const original=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);
  const media=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia=async constraints=>{const stream=await media(constraints);window.testStream=stream;return stream;};
  const close=AudioContext.prototype.close;
  AudioContext.prototype.close=function(){(window.closedContexts??=new Set()).add(this);return close.call(this);};
  const resume=AudioContext.prototype.resume;
  AudioContext.prototype.resume=function(){window.testContext=this;if(window.blockAudio)return new Promise(()=>{});return resume.call(this);};
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){if(window.blockMedia&&this.closest('.voice-demo-dialog'))return Promise.reject(new DOMException('Blocked for fixture','NotAllowedError'));return play.call(this);};
  document.addEventListener('click',e=>{if(e.target.closest('[data-voice-audio-enable]')){window.blockAudio=false;window.blockMedia=false;}},true);
  const connect=AudioBufferSourceNode.prototype.connect;
  AudioBufferSourceNode.prototype.connect=function(dest,...args){if(dest instanceof MediaStreamAudioDestinationNode)window.aiMediaRoute=dest.stream;return connect.call(this,dest,...args);};
  const sourceStart=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){if(this.buffer?.getChannelData(0).some(sample=>Math.abs(sample)>.01))window.playedSignal=(window.playedSignal||0)+1;return sourceStart.apply(this,args);};

  const sink=new WeakMap();
  Object.defineProperty(AudioContext.prototype,'sinkId',{configurable:true,get(){return sink.get(this)||'';}});
  AudioContext.prototype.setSinkId=async function(id){sink.set(this,id);(window.testAudioSinks??=[]).push(id);};
  navigator.mediaDevices.enumerateDevices=async()=>window.testSpeakerRoutes?[{kind:'audiooutput',deviceId:'default',label:'Default'},{kind:'audiooutput',deviceId:'real-speaker',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'headset',label:'Bluetooth headset'}]:[{kind:'audiooutput',deviceId:'default',label:'Default - speaker'}];
 });

 await ctx.routeWebSocket('wss://generativelanguage.googleapis.com/**',ws=>{
  activeWs=ws;ws.onMessage(msg=>{
   const data=JSON.parse(String(msg));
   if(data.setup){assert.equal(data.setup.model,'models/gemini-live-1');ws.send(JSON.stringify({setupComplete:{}}));}
   else if(data.realtimeInput?.audio){
    const a=data.realtimeInput.audio;assert.equal(a.mimeType,'audio/pcm;rate=16000');assert.equal(Buffer.from(a.data,'base64').length,1280);voiceAudio++;
    if(voiceMode==='farewell'&&!requestedHangup){requestedHangup=true;ws.send(JSON.stringify({toolCall:{functionCalls:[{id:'hangup-1',name:'end_demo_call',args:{}}]}}));}
    else if(voiceMode==='farewell'&&toolAck)voiceAfterHangup++;
    else if(voiceMode==='longReply'&&voiceAudio===1)ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm; rate=24000',data:Buffer.from(Int16Array.from({length:24000*5},(_,i)=>Math.round(6000*Math.sin(i*2*Math.PI*440/24000))).buffer).toString('base64')}}]},turnComplete:true}}));
   }else if(data.realtimeInput?.audioStreamEnd)voiceEnd++;
   else if(data.toolResponse){assert.equal(voiceMode,'farewell');const f=data.toolResponse.functionResponses;assert.equal(f.length,1);assert.equal(f[0].id,'hangup-1');assert.equal(f[0].name,'end_demo_call');toolAck++;ws.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.alloc(4800).toString('base64')}}]},turnComplete:true}}));}

  });
  ws.onClose(()=>{voiceClosed++;});
 });

 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname==='sell-sathi.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/agent/voice-demo'){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
   voiceRequests++;const payload=req.postDataJSON();assert.equal(payload.consent,'sample-audio-google-v1');assert.equal(payload.idlePolicy,'silence-v1');
   assert([accounts.get('buyer@example.invalid'),accounts.get('admin@example.invalid')].includes(issued.get((req.headers().authorization||'').replace('Bearer ',''))));
   const headers={'Access-Control-Allow-Origin':origin};
   if(voiceMode==='limit')return route.fulfill({status:429,headers,json:{error:'quota'}});
   const callId=payload.routeId||crypto.randomUUID(),actor=issued.get((req.headers().authorization||'').replace('Bearer ',''));
   if(payload.routeId){const claim=await rpc('market_human_call_ai',{p_id:payload.routeId,p_device:payload.deviceId,p_secret:recordSecret},actor);assert(claim.claimed);}
   await rpc('market_voice_call_issue',{p_call:callId,p_secret:recordSecret},actor);
   return route.fulfill({headers,json:{callId,token:voiceToken,setup:{model:'models/gemini-live-1',generationConfig:{responseModalities:['AUDIO']},tools:[{functionDeclarations:[{name:'end_demo_call'},{name:'wait_demo_call'}]}]},expiresAt:Date.now()+(voiceMode==='expiry'?1300:300000),newSessionExpiresAt:Date.now()+30000}});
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
 const form=page.locator('[data-form=account-login]');await form.locator('[name=email]').fill(email);await form.locator('[name=password]').fill('synthetic-password');await form.locator('button[type=submit]').click();
 await idle(page);await page.locator('.chat-shell').waitFor();
}
async function send(p,body){await p.locator('#chat-message').fill(body);await p.locator('.chat-send').click();await idle(p);await p.locator('.chat-text').filter({hasText:body}).last().waitFor();}
try{
 const buyer=await context({width:390,height:844});await login(buyer,'buyer','buyer@example.invalid');
 const dialog=buyer.locator('.voice-demo-dialog');
 async function start(mode){voiceMode=mode;voiceAudio=0;await buyer.locator('[data-human-call]').click();await buyer.locator('[data-ai-consent]').check();await buyer.locator('[data-human-start]').click();await dialog.getByText('Connected · speak in Bangla',{exact:true}).waitFor({timeout:30000});return Date.now();}
 let ready=await start('silence');
 await dialog.getByText(/৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে/).waitFor({timeout:15000});
 assert(Date.now()-ready>=6500,'must not cut early');assert.equal(await dialog.locator('[data-voice-live-controls]').isHidden(),true);
 await dialog.getByText(/Call record saved/).waitFor({timeout:12000});
 const first=await rpc('market_voice_call_records',{p_thread:null},accounts.get('buyer@example.invalid'));
 assert.equal(first[0].outcome,'timeout');assert(first[0].duration_seconds>=7&&first[0].duration_seconds<=10,'fixture duration '+first[0].duration_seconds+'s (expected 7–10s)');assert(voiceAudio>0);
 await dialog.locator('[data-voice-close]').click();await dialog.waitFor({state:'hidden'});
 // Emulate a mobile OS interrupting WebAudio during the human-to-AI handoff.
 voiceMode='longReply';voiceAudio=0;
 await buyer.locator('[data-human-call]').click();await buyer.locator('[data-ai-consent]').check();await buyer.locator('[data-human-start]').click();
 await buyer.locator('[data-human-status]').getByText('Ringing…',{exact:true}).waitFor();
 await buyer.evaluate(async()=>{window.blockAudio=true;await window.testContext.suspend();});
 const requestsBefore=voiceRequests;
 await dialog.locator('[data-voice-audio-enable]').waitFor({timeout:25000});
 assert.equal(voiceRequests,requestsBefore,'do not consume a token before sound is unlocked');
 await dialog.locator('[data-voice-audio-enable]').click();
 await dialog.getByText('Connected · speak in Bangla',{exact:true}).waitFor({timeout:15000});
 await buyer.waitForFunction(()=>window.playedSignal>0);
 assert.equal(await dialog.locator('[data-voice-audio-enable]').isHidden(),true);
 await buyer.waitForFunction(()=>{const a=document.querySelector('.voice-demo-dialog audio');return a&&!a.paused&&a.srcObject===window.aiMediaRoute&&a.srcObject.getAudioTracks()[0]?.readyState==='live'&&a.currentTime>0;});
 ready=Date.now();
 await buyer.waitForTimeout(8000);assert(await dialog.locator('[data-voice-live-controls]').isVisible(),'AI playback must protect from idle timeout');
 await dialog.getByText(/৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে/).waitFor({timeout:12000});
 assert(Date.now()-ready>=11000,'timer starts after audio drains');await dialog.getByText(/Call record saved/).waitFor({timeout:12000});
 assert.equal((await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n,0);
 // Mobile OS suspends an established call before provider PCM arrives.
 await dialog.locator('[data-voice-close]').click();await dialog.waitFor({state:'hidden'});
 await start('silence');
 const beforePause=await buyer.evaluate(async()=>{const n=window.playedSignal||0;window.blockAudio=true;await window.testContext.suspend();return n;});
 await dialog.locator('[data-voice-audio-enable]').waitFor();
 activeWs.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:Buffer.from(Int16Array.from({length:24000},(_,i)=>Math.round(6000*Math.sin(i*2*Math.PI*440/24000))).buffer).toString('base64')}}]},turnComplete:true}}));
 await buyer.waitForFunction(n=>(window.playedSignal||0)>n,beforePause);
 await dialog.locator('[data-voice-audio-enable]').click();
 await dialog.getByText('Connected · speak in Bangla',{exact:true}).waitFor();
 await buyer.waitForFunction(()=>{const a=document.querySelector('.voice-demo-dialog audio');return a&&!a.paused&&a.srcObject===window.aiMediaRoute&&a.currentTime>0;});
 await buyer.evaluate(()=>{window.outputTrack=document.querySelector('.voice-demo-dialog audio').srcObject.getAudioTracks()[0];});
 await dialog.locator('[data-voice-end]').click();await dialog.getByText(/Call record saved/).waitFor({timeout:12000});
 assert(await buyer.evaluate(()=>window.outputTrack.readyState==='ended'&&!document.querySelector('.voice-demo-dialog audio')),'output track released with call');
 // A suspended pre-connection call can also be cancelled without a token or a mic leak.
 await dialog.locator('[data-voice-close]').click();await dialog.waitFor({state:'hidden'});
 // A separate synthetic buyer preserves the production 3-call/minute guard.
 const buyer2=await context({width:390,height:844});await login(buyer2,'buyer','buyer2@example.invalid');
 const dialog2=buyer2.locator('.voice-demo-dialog');
 await buyer2.locator('[data-human-call]').click();await buyer2.locator('[data-ai-consent]').check();await buyer2.locator('[data-human-start]').click();
 await buyer2.locator('[data-human-status]').getByText('Ringing…',{exact:true}).waitFor();
 await buyer2.evaluate(()=>{window.blockMedia=true;});
 const cancelledBefore=voiceRequests;await dialog2.locator('[data-voice-audio-enable]').waitFor({timeout:25000});
 await buyer2.evaluate(()=>{window.cancelContext=window.testContext;window.cancelStream=window.testStream;});
 await dialog2.locator('[data-voice-end]').click();
 await dialog2.getByText('Call ended.',{exact:true}).waitFor();
 assert.equal(voiceRequests,cancelledBefore,'cancelled media autoplay unlock never mints a token');
 assert(await buyer2.evaluate(()=>window.closedContexts?.has(window.cancelContext)&&window.cancelStream.getTracks().every(t=>t.readyState==='ended')),'cancellation stops the mic and requests closure of the transferred context');
 assert.deepEqual(errors,[]);console.log('PASS actual Chromium buyer AI call: 7s silent PCM hangup persists timeout summary; stalled audio handoff recovers from explicit tap, nonzero PCM scheduled, 5-second AI playback protected; real media element route and mid-call suspended PCM retained; output tracks released; no chat data written.');
}finally{await browser.close();await db.close();workletServer.close();fs.rmSync(temp,{recursive:true,force:true});}
