import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
import {chromium} from 'playwright';
import bundled from '@sparticuz/chromium';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
const load=async p=>db.exec(fs.readFileSync(new URL('../backend/'+p+'.sql',import.meta.url),'utf8'));
await load('schema');await load('public_catalog');
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
for(const p of ['account_auth','account_chat','customer_ai_chat','controller_ai_instructions','voice_call_records','human_voice_calls'])await load(p);
const buyer=crypto.randomUUID(),other=crypto.randomUUID(),admin=crypto.randomUUID(),admin2=crypto.randomUUID(),bdev=crypto.randomUUID(),adev=crypto.randomUUID(),adev2=crypto.randomUUID(),id=crypto.randomUUID(),id2=crypto.randomUUID();
for(const [i,u] of [buyer,other,admin,admin2].entries())await db.query("insert into auth.users values($1,$2,now(),'{}')",[u,'test'+i+'@example.invalid']);
for(const u of [admin,admin2])await db.query('insert into commerce_lab.account_admins values($1)',[u]);
const secret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
let queue=Promise.resolve();
function rpc(name,args,u){const task=queue.then(async()=>{
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);await db.exec('set role '+(u?'authenticated':'anon'));
 try{return (await db.query('select public.market_human_call_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') v',args)).rows[0].v}finally{await db.exec('reset role')}
});queue=task.catch(()=>{});return task;}
const act=(id,d,a,u,desc=null)=>rpc('action',[id,d,a,desc],u);
const poll=(id,d,u)=>rpc('poll',[id,d],u);

const root=new URL('../web/modules/voice/',import.meta.url);
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/human-call.css'){res.setHeader('Content-Type','text/css');res.end(fs.readFileSync(new URL('../web/human-call.css',import.meta.url)));return;}
  if(req.url==='/admin-call.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(process.env.CONTROLLER_VOICE_ROOT?process.env.CONTROLLER_VOICE_ROOT+'/human-call.js':new URL('human-call.js',root)));return;}
  if(req.url==='/human-call.js'||req.url==='/audio-output.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(new URL(req.url.slice(1),root)));return;}
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!DOCTYPE html><link rel="stylesheet" href="/human-call.css"><button id="dial">Dial</button><script type="module">const role=new URLSearchParams(location.search).get("role")||"buyer";const {installHumanCalls}=await import(role==="admin"?("/admin-call.js"):("/human-call.js"));window.calls=installHumanCalls({identity:()=>role+":test",rpc:(n,args)=>fetch("/rpc",{method:"POST",body:JSON.stringify({n,args,role})}).then(async r=>{const x=await r.json();if(!r.ok)throw Error(x.error);return x;}),iceServers:[],aiFallback:async x=>{window.aiStarted=true;x.stream.getTracks().forEach(t=>t.stop());await x.context.close();x.done();}});calls.listen();document.querySelector("#dial").onclick=()=>calls.dial(window.thread||null);</script>');return;}
  if(req.url.startsWith('/?')){req.url='/';server.emit('request',req,res);return;}
  if(req.url==='/rpc'){let body='';for await(const b of req)body+=b;const {n,args,role}=JSON.parse(body);const keys={create:['p_id','p_thread','p_device'],poll:['p_id','p_device'],action:['p_id','p_device','p_action','p_description']};const short=n.replace('market_human_call_','');const result=await rpc(short,keys[short].map(k=>args[k]),role==='admin'?admin:buyer);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;}
  res.writeHead(404);res.end();
 }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
});
await new Promise(r=>server.listen(38871,'127.0.0.1',r));
const instance=await chromium.launch({headless:true,executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(process.env.COMMERCE_CHROMIUM?['--no-sandbox','--disable-dev-shm-usage']:bundled.args),'--disable-features=WebRtcHideLocalIpsWithMdns','--allow-loopback-in-peer-connection','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']});
try{
 const customer=await instance.newContext({viewport:{width:390,height:844},permissions:['microphone']});
 const seller=await instance.newContext({viewport:{width:360,height:780},permissions:['microphone']});
 const b=await customer.newPage(),a=await seller.newPage();
 const errors=[];for(const page of [b,a]){
 page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});
 page.on('console',m=>console.log('PAGE',page===a?'admin':'buyer',m.text()));
 await page.addInitScript(()=>{const sinks=new WeakMap();Object.defineProperty(HTMLMediaElement.prototype,'sinkId',{configurable:true,get(){return sinks.get(this)||''}});HTMLMediaElement.prototype.setSinkId=async function(id){if(window.failRoute)throw Error('Unavailable');sinks.set(this,id);(window.testOutputSinks??=[]).push(id);};
 navigator.mediaDevices.enumerateDevices=async()=>{if(window.testEnumError)throw Error('Cannot enumerate');return window.testNoSeparateRoutes?[{kind:'audiooutput',deviceId:'default',label:'Default - speaker'}]:[{kind:'audiooutput',deviceId:'default',label:'Default'},{kind:'audiooutput',deviceId:'speaker',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'earpiece',label:'Phone earpiece'},...(window.testHeadsetRemoved?[]:[{kind:'audiooutput',deviceId:'bluetooth',label:'Bluetooth headset'}])];};
 const Native=window.RTCPeerConnection;window.RTCPeerConnection=class extends Native{constructor(c){super(c);(window.testPeers??=[]).push(this);for(const event of ['connectionstatechange','iceconnectionstatechange','icegatheringstatechange','signalingstatechange'])this.addEventListener(event,()=>console.log(event,this.connectionState,this.iceConnectionState,this.iceGatheringState,this.signalingState));this.addEventListener('icecandidate',e=>console.log('candidate',!!e.candidate));}};});
 }
 await a.goto('http://127.0.0.1:38871/?role=admin');await b.goto('http://127.0.0.1:38871/?role=buyer');
 for(const page of [a,b])await page.evaluate(()=>{const create=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){const osc=create.call(this);const start=osc.start.bind(osc);osc.start=(...args)=>{(window.ringFrequencies??=[]).push(osc.frequency.value);return start(...args);};return osc;};});
 await a.locator('.ss-ring-enable').click();await b.locator('#dial').click();await b.locator('[data-ai-consent]').check();await b.locator('[data-human-start]').click();
 await a.locator('[data-human-accept]').waitFor({timeout:10000});
 await b.waitForFunction(()=>window.ringFrequencies?.includes(440));await a.waitForFunction(()=>window.ringFrequencies?.includes(660));
 await a.locator('[data-human-accept]').click({timeout:10000});
 try{await a.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});await b.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});}catch(e){console.log('STATUS',await a.locator('[data-human-status]').textContent(),await b.locator('[data-human-status]').textContent());console.log(await db.query('select phase, direction, offer is not null as has_offer,answer is not null as has_answer,outcome from commerce_lab.human_voice_calls'));throw e;}
 for(const page of [a,b])await page.waitForFunction(async()=>{const stats=await window.testPeers.at(-1).getStats();return [...stats.values()].some(x=>x.type==='inbound-rtp'&&x.kind==='audio'&&x.bytesReceived>0);},{},{timeout:10000});
 for(const page of [a,b]){
  await page.waitForFunction(()=>{const a=document.querySelector('.ss-remote-audio');return a&&!a.paused&&!a.muted&&a.srcObject?.getAudioTracks().length===1;},{},{timeout:10000});
  await page.locator('[data-human-audio-check]').getByText(/Mic:/).waitFor({timeout:5000});
 }

 for(const page of [a,b]){
  const call=page.locator('.ss-human-call');
  assert(await call.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await call.locator('[data-human-speaker]').click();await call.getByText('Loudspeaker selected.',{exact:true}).waitFor();
  assert.equal(await call.locator('[data-human-speaker]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>window.testOutputSinks.at(-1)),'speaker');
  await call.locator('[data-human-earpiece]').click();await call.getByText('Earpiece selected.',{exact:true}).waitFor();
  assert.equal(await call.locator('[data-human-earpiece]').getAttribute('aria-pressed'),'true');
  assert.equal(await call.locator('[data-human-speaker]').getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>window.testOutputSinks.at(-1)),'earpiece');
  await page.evaluate(()=>window.failRoute=true);
  await call.locator('[data-human-speaker]').click();await call.getByText(/Audio output could not be changed/).waitFor();
  assert.equal(await call.locator('[data-human-earpiece]').getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>window.failRoute=false);
  // Headset output vanishes while selected: do not pretend default was restored.
  await call.locator('[data-route-select]').selectOption('bluetooth');
  await call.locator('[data-route-apply]').click();
  await call.getByText('Audio output selected: Bluetooth headset.',{exact:true}).waitFor();
  await call.locator('[data-route-close]').click();
  await page.evaluate(()=>{window.testHeadsetRemoved=true;navigator.mediaDevices.dispatchEvent(new Event('devicechange'));});
  await call.getByText(/Audio: Selected device unavailable/).waitFor();
  await call.getByText(/Selected audio device disconnected or unavailable/).waitFor();
  assert.equal(await page.evaluate(()=>window.testOutputSinks.at(-1)),'bluetooth');
  await page.evaluate(()=>window.failRoute=true);
  await call.locator('[data-route-default]').click();await call.getByText(/Audio output could not be changed/).waitFor();
  assert.equal(await call.locator('[data-route-current]').textContent(),'Audio: Selected device unavailable');
  // Enumeration denial cannot falsely claim default, either.
  await page.evaluate(()=>{window.failRoute=false;window.testEnumError=true;navigator.mediaDevices.dispatchEvent(new Event('devicechange'));});
  await call.getByText(/Audio: Selected device unverified/).waitFor();
  await call.locator('[data-route-default]').click();
  await call.getByText(/Using the system default output/).waitFor();
  assert.equal(await page.evaluate(()=>window.testOutputSinks.at(-1)),'');
  await page.evaluate(()=>{window.testEnumError=false;window.testHeadsetRemoved=false;navigator.mediaDevices.dispatchEvent(new Event('devicechange'));});
  await call.locator('[data-route-default]').click();await call.getByText(/Using the system default output/).waitFor();
  assert.equal(await call.locator('[data-human-earpiece]').getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>window.testNoSeparateRoutes=true);
  await call.locator('[data-human-earpiece]').click();await call.getByText(/Earpiece is not separately identifiable/).waitFor();
  assert.equal(await call.locator('[data-human-earpiece]').getAttribute('aria-pressed'),'false');
  await call.locator('[data-route-close]').click();
  await page.evaluate(()=>window.testNoSeparateRoutes=false);
  if(process.env.CALL_UI_PREVIEW)await page.screenshot({path:process.env.CALL_UI_PREVIEW+'/'+(page===a?'admin':'customer')+'.png'});
 }
 console.log('PASS both human call UI paths: verified sink speaker/earpiece/default, rejection and unavailable-route fallback');
 await b.locator('[data-human-mute]').click();assert.equal(await b.locator('[data-human-mute]').getAttribute('aria-pressed'),'true');
 await b.locator('[data-human-end]').click();assert.equal(await b.locator('.ss-remote-audio').count(),0);await a.getByText('Call ended.',{exact:true}).waitFor({timeout:5000});await a.locator('[data-human-end]').click();
 const thread=(await db.query('select thread_id from commerce_lab.human_voice_calls limit 1')).rows[0].thread_id;
 await a.evaluate(v=>window.thread=v,thread);
 await a.locator('#dial').click();await a.locator('[data-human-start]').click();
 await b.locator('[data-human-accept]').click({timeout:10000});
 try{await a.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});await b.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});}catch(e){console.log('STATUS',await a.locator('[data-human-status]').textContent(),await b.locator('[data-human-status]').textContent());console.log(await db.query('select phase, direction, offer is not null as has_offer,answer is not null as has_answer,outcome from commerce_lab.human_voice_calls'));throw e;}
 await a.locator('[data-human-end]').click();await b.getByText('Call ended.',{exact:true}).waitFor({timeout:5000});await b.locator('[data-human-end]').click();
 await b.locator('#dial').click();await b.locator('[data-ai-consent]').check();await b.locator('[data-human-start]').click();
 await b.waitForFunction(()=>window.aiStarted===true,{timeout:18000});
 assert.deepEqual(errors,[]);console.log('PASS two real Chromium WebRTC paths with fake microphone RTP packets, direct HTML audio playback and local signal diagnostics, ringtone + ringback oscillator initiation, mute, remote end, reverse call, and timed AI callback without network provider.');
}finally{await instance.close();server.close();await db.close();}
