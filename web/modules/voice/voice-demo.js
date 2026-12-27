import {createIdleGuard,IDLE_POLICY} from './idle-guard.js';
import {validCallId,recordCallStart,recordCallEnd,callOutcome} from './call-records.js';
import {outputChoices, actualSink, speakerCandidate, routeAudio} from './audio-output.js';
import {state} from '../core/state.js';
import {currentAccess,session} from '../core/account-session.js';
import {MODEL,MAX_CALL_MS,voiceSocketURL,audioFrame,readProviderMessage} from './protocol.js';
const MINT='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/voice-demo';
const CONTEXT=MINT.replace(/voice-demo$/,'voice-context');
let dialog=null,call=null;
const $=selector=>dialog?.querySelector(selector);
const status=text=>{const e=$('[data-voice-status]');if(e)e.textContent=text;};
const timeLabel=ms=>{const s=Math.max(0,Math.floor(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
const elapsed=c=>c?.connectedAt?Math.min(MAX_CALL_MS,Date.now()-c.connectedAt):0;
const icon={
 speaker:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></svg>',
 mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6"/></svg>',
 mute:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 9V6a3 3 0 0 1 6 0v6M5 11v1a7 7 0 0 0 12 5M12 19v3M9 22h6M3 3l18 18"/></svg>',
 end:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 9c5-4 13-4 18 0 1 .8 1 2.2.3 3.1l-1.7 1.8c-.6.6-1.5.8-2.2.4l-2.5-1.3c-.7-.4-1-.9-1.1-1.7l-.1-1.1a14 14 0 0 0-3.4 0l-.1 1.1c-.1.8-.4 1.3-1.1 1.7l-2.5 1.3c-.7.4-1.6.2-2.2-.4l-1.7-1.8C2 11.2 2 9.8 3 9z"/></svg>',
 start:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg>'
};
function paint(){
 const running=!!call,ready=!!call?.ready;
 if(!$('[data-voice-start]'))return;
 dialog.dataset.phase=call?(call.ending?'ending':ready?'active':'connecting'):(dialog.dataset.ended==='true'?'ended':'ready');
 $('[data-voice-precall]').hidden=running;
 $('[data-voice-live-controls]').hidden=!running;
 $('[data-voice-start]').disabled=running||!$('[data-voice-consent]').checked;
 $('[data-voice-consent]').disabled=running;
 $('[data-voice-mute]').disabled=!ready||!!call?.ending;
 $('[data-voice-mute]').setAttribute('aria-pressed',String(!!call?.muted));
 $('[data-mute-icon]').innerHTML=call?.muted?icon.mute:icon.mic;
 $('[data-mute-label]').textContent=call?.muted?'Unmute mic':'Mute mic';
 $('[data-voice-end]').disabled=!running;
 $('[data-voice-speaker]').disabled=!ready||!!call?.ending||!!call?.routing;
 $('[data-voice-speaker]').setAttribute('aria-pressed',String(!!call?.speakerOn));
 $('[data-speaker-label]').textContent=call?.speakerOn?'Speaker on':'Speaker';
 if(!running)$('[data-output-panel]').hidden=true;
}
const outputMessage=text=>{if($('[data-output-status]'))$('[data-output-status]').textContent=text;};
function outputPanel(c,choices,message='Choose audio output.'){
 if(call!==c)return;
 c.outputs=choices;
 const select=$('[data-output-select]');select.replaceChildren(...choices.map(d=>new Option(d.label,d.id)));
 select.value=choices.some(d=>d.id===actualSink(c.context))?actualSink(c.context):'';
 $('[data-output-panel]').hidden=false;
 $('[data-output-choices]').hidden=typeof c.context?.setSinkId!=='function'||choices.length<2;
 $('[data-output-native]').hidden=typeof navigator.mediaDevices?.selectAudioOutput!=='function'||typeof c.context?.setSinkId!=='function';
 outputMessage(message);
}
const systemHelp='Your phone/browser controls its speaker and earpiece. Use the phone’s media output or audio/Bluetooth settings to switch.';
async function changeOutput(c,id,choices){
 if(call!==c||c.ending)return;
 if(!choices.some(d=>d.id===id))return;
 c.routing=true;paint();
 try{
  await routeAudio(c.context,id);
  if(call!==c||c.ending)return;
  const device=choices.find(d=>d.id===id);
  c.speakerOn=!!device?.speaker;
  outputMessage(device?.speaker?'Loudspeaker selected.':id?'Audio output selected.':'Using the system default output.');
  if($('[data-output-select]'))$('[data-output-select]').value=id;
 }catch{
  if(call===c)outputPanel(c,choices,'Audio output could not be changed. '+systemHelp);
 }finally{if(call===c){c.routing=false;paint();}}
}
async function toggleSpeaker(){
 const c=call;if(!c?.ready||c.ending||c.routing)return;
 if(typeof c.context?.setSinkId!=='function'||typeof navigator.mediaDevices?.enumerateDevices!=='function'){
  outputPanel(c,outputChoices([]),systemHelp);return;
 }
 c.routing=true;paint();
 try{
  const choices=outputChoices(await navigator.mediaDevices.enumerateDevices());
  if(call!==c||c.ending)return;
  c.routing=false;paint();
  if(c.speakerOn){
   const restore=choices.some(d=>d.id===c.previousSink)?c.previousSink:'';
   await changeOutput(c,restore,choices);
   if(call===c)$('[data-output-panel]').hidden=false;return;
  }
  const speaker=speakerCandidate(choices);
  c.previousSink=actualSink(c.context);
  if(speaker){outputPanel(c,choices,'Switching audio output…');await changeOutput(c,speaker.id,choices);}
  else outputPanel(c,choices,choices.length>1?'Choose the speaker or other audio output.':systemHelp);
 }catch{
  if(call===c){c.routing=false;paint();outputPanel(c,outputChoices([]),systemHelp);}
 }
}
async function nativeOutput(){
 const c=call;if(!c?.ready||c.ending||c.routing||typeof navigator.mediaDevices?.selectAudioOutput!=='function')return;
 c.routing=true;paint();
 try{
  const picked=await navigator.mediaDevices.selectAudioOutput();
  if(call!==c||c.ending)return;
  const choices=outputChoices([...(await navigator.mediaDevices.enumerateDevices()),picked]);
  c.routing=false;
  if(call===c){outputPanel(c,choices);await changeOutput(c,picked.deviceId==='default'?'':picked.deviceId,choices);}
 }catch{
  if(call===c)outputMessage('No output was selected. '+systemHelp);
 }finally{if(call===c){c.routing=false;paint();}}
}
function stopPlayback(c){
 for(const x of c.sources){try{x.stop();}catch{}}
 c.sources.clear();c.next=0;
}
function finish(message='Call ended.'){
 const c=call;call=null;
 if(c){
  clearTimeout(c.connectTimer);clearTimeout(c.endDeadline);clearTimeout(c.endDrain);clearInterval(c.timer);c.abort.abort();
  if(dialog){dialog.dataset.ended='true';$('[data-voice-time]').textContent=timeLabel(elapsed(c));$('[data-voice-remaining]').textContent='Call finished';}
  if(c.socket){c.socket.onopen=c.socket.onmessage=c.socket.onerror=c.socket.onclose=null;try{c.socket.close(1000,'Demo ended');}catch{}}
  stopPlayback(c);if(c.node){c.node.port.onmessage=null;try{c.node.disconnect();}catch{}}
  try{c.source?.disconnect();}catch{}
  for(const track of c.stream?.getTracks()||[])track.stop();
  if(c.context)void c.context.close().catch(()=>{});
  c.routed?.done?.(!!c.ready);
  if(c.ready&&c.callId&&c.access&&c.logStart){
   const outcome=callOutcome(c,message);
   void c.logStart.then(async ok=>{
    if(!ok)throw Error('Start not recorded.');
    try{return await recordCallEnd(c.callId,c.access,outcome);}
    catch(e){
     // A long call may span access-token expiry. Retry this idempotent end only
     // while the original verified account is still signed in.
     if(!session||session.recovery||state.data.email!==c.account)throw e;
     const fresh=await currentAccess();
     if(state.data.email!==c.account)throw e;
     return recordCallEnd(c.callId,fresh,outcome);
    }
   }).then(()=>{
    if(dialog?.open&&!call&&state.data.email===c.account)status(message+' Call record saved.');
    window.dispatchEvent(new CustomEvent('salessathi-voice-recorded'));
   }).catch(()=>{if(dialog?.open&&!call&&state.data.email===c.account)status(message+' Call record could not be saved.');});
  }else if(c.ready&&dialog?.open&&!call){message+=' Call record unavailable.';}

 }
 status(message);paint();
}
export function closeVoiceDemo(){
 finish();
 if(dialog?.open)dialog.close();
}
function playback(c,pcm){
 if(!pcm.length||!c.context||c.context.state==='closed')return;
 // A bounded buffer prevents long stale playback on stalls; interruptions cancel playback.
 if(c.next-c.context.currentTime>8){finish('Audio connection is delayed. Try again.');return;}
 const buf=c.context.createBuffer(1,pcm.length,24000);buf.copyToChannel(pcm,0);
 const source=c.context.createBufferSource();source.buffer=buf;source.connect(c.context.destination);
 c.next=Math.max(c.next,c.context.currentTime+.025);source.start(c.next);c.next+=buf.duration;
 c.sources.add(source);source.onended=()=>{c.sources.delete(source);if(c.ending&&c.endTurnComplete)scheduleEndDrain(c);};
}
function validSession(c){return call===c&&dialog?.open&&['buyer','admin'].includes(state.role)&&state.data.email===c.account&&session&&!session.recovery&&state.page==='chat'&&!document.hidden;}
function send(c,message){
 if(!validSession(c)||Date.now()>=c.expiresAt)return finish('Five-minute demo limit reached.');
 if(c.socket?.readyState!==WebSocket.OPEN)return;
 if(c.socket.bufferedAmount>256_000){finish('Network is slow; call ended safely.');return;}
 c.socket.send(JSON.stringify(message));
}
// The only model action is ending this particular call. No network/business
// action is invoked. Stop microphone immediately, acknowledge the tool, let the
// final farewell drain, and enforce a short end deadline even if Gemini stalls.
function scheduleEndDrain(c){
 if(call!==c||!c.ending||!c.endTurnComplete)return;
 clearTimeout(c.endDrain);
 const playbackMs=Math.max(0,(c.next-(c.context?.currentTime||0))*1000);
 c.endDrain=setTimeout(()=>{if(call===c)finish('AI ended the call.');},Math.min(6000,playbackMs+160));
}
function endByAI(c,request){
 if(call!==c||!c.ready||c.ending)return;
 c.ending=true;c.muted=true;
 for(const t of c.stream?.getAudioTracks()||[])t.stop();
 status('AI is ending the call…');paint();
 c.endDeadline=setTimeout(()=>{if(call===c)finish('AI ended the call.');},6500);
 send(c,{toolResponse:{functionResponses:[{id:request.id,name:request.name,response:{result:'Call is ending. Say a short goodbye now, then stop.'}}]}});
}
async function sharedTool(c,request){
 if(!validSession(c)||!c.shared||c.toolBusy||c.ending||!c.ready){if(call===c)finish('Unsupported voice context action.');return;}
 c.toolBusy=true;
 try{
  const search=request.name==='search_public_catalog';
  const access=await currentAccess();if(!validSession(c))return;
  const response=await fetch(CONTEXT,{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({routeId:c.routed.id,deviceId:c.routed.device,action:search?'search':'remember',...request.args}),signal:AbortSignal.any([c.abort.signal,AbortSignal.timeout(8000)])});
  const data=await response.json().catch(()=>null);
  if(!validSession(c))return;
  // Only structured tool output is returned to Gemini; never forward server error strings.
  const result=response.ok?(search?{products:Array.isArray(data?.products)?data.products:[]}:{saved:!!data?.saved}):{error:'Public context unavailable; ask a clarifying question or suggest text Inbox.'};
  send(c,{toolResponse:{functionResponses:[{id:request.id,name:request.name,response:{result}}]}});
 }catch{if(validSession(c))send(c,{toolResponse:{functionResponses:[{id:request.id,name:request.name,response:{result:{error:'Public context unavailable.'}}}]}});}
 finally{c.toolBusy=false;}
}
async function incoming(c,event){
 if(!validSession(c))return;
 try{
  const raw=typeof event.data==='string'?event.data:new TextDecoder().decode(event.data);
  const m=readProviderMessage(JSON.parse(raw),!!c.shared,!!c.idleEnabled);if(!validSession(c))return;
  if(m.error||m.goAway){finish('Voice provider ended the demo. Please try later.');return;}
  if(m.ready&&!c.ready){c.ready=true;c.connectedAt=Date.now();if(c.idleEnabled)c.idle.ready(performance.now());
   if(c.callId&&c.access)c.logStart=recordCallStart(c.callId,c.access).then(()=>true,()=>false);clearTimeout(c.connectTimer);status('Connected · speak in Bangla');paint();}
  if(m.interrupted){stopPlayback(c);c.idle.interrupted(performance.now());}
  if(m.audio.length||m.sharedRequest)c.idle.provider(performance.now());
  for(const chunk of m.audio){if(!validSession(c))break;playback(c,chunk);}
  if(!validSession(c))return;
  if(m.unsupportedTool){finish('Unsupported voice action. Call ended safely.');return;}
  if(m.endRequest){endByAI(c,m.endRequest);return;}
  if(m.waitRequest){if(c.ending||!c.ready)return;const granted=c.idle.hold(performance.now());send(c,{toolResponse:{functionResponses:[{id:m.waitRequest.id,name:m.waitRequest.name,response:{result:granted?'Brief 30-second hold granted. Wait for caller.':'Hold not available without a fresh caller request.'}}]}});return;}
  if(m.sharedRequest){await sharedTool(c,m.sharedRequest);return;}
  if(m.turnComplete)c.idle.turnComplete(performance.now());
  if(c.ending&&m.turnComplete){c.endTurnComplete=true;scheduleEndDrain(c);}
 }catch{finish('Voice connection returned an invalid message.');}
}
async function start(routed=null){
 if(call||!dialog?.open||!$('[data-voice-consent]').checked||!['buyer','admin'].includes(state.role)||!session||session.recovery)return;
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode||!window.WebSocket){status('এই browser-এ microphone call সমর্থিত নয়। Chrome ব্যবহার করো।');return;}
 const c={account:state.data.email,abort:new AbortController(),stream:null,context:null,socket:null,source:null,node:null,sources:new Set(),next:0,muted:false,ready:false,speakerOn:false,routing:false,outputs:[],previousSink:'',expiresAt:Date.now()+MAX_CALL_MS};
 call=c;c.routed=routed;c.idle=createIdleGuard();c.idleEnabled=false;c.shared=!!routed?.shared&&state.role==='buyer';c.toolBusy=false;dialog.dataset.ended='false';paint();status('Requesting microphone permission…');$('[data-voice-time]').textContent='00:00';$('[data-voice-remaining]').textContent='05:00 remaining';
 try{
  c.context=routed?.context||new AudioContext();
  c.context.addEventListener('sinkchange',()=>{
   if(call!==c||c.routing)return;
   c.speakerOn=!!c.outputs.find(d=>d.id===actualSink(c.context))?.speaker;
   paint();
  });
  await c.context.resume();
  const stream=routed?.stream||await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  for(const t of stream.getAudioTracks())t.enabled=true;
  if(!validSession(c)){for(const track of stream.getTracks())track.stop();return;}
  c.stream=stream;
  await c.context.audioWorklet.addModule(new URL('./capture-worklet.js',import.meta.url));
  if(!validSession(c))return;
  c.source=c.context.createMediaStreamSource(stream);
  c.node=new AudioWorkletNode(c.context,'salessathi-voice-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  c.source.connect(c.node);c.node.connect(c.context.destination);
  c.node.port.onmessage=e=>{if(validSession(c)&&c.ready&&!c.muted&&!c.ending&&!c.toolBusy){try{if(c.sources.size===0&&c.next<=c.context.currentTime)c.idle.frame(e.data,performance.now());send(c,audioFrame(e.data,16000));}catch{finish('Microphone format unavailable.');}}};
  for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{if(call===c&&!c.ending)finish('Microphone stopped.');},{once:true});
  status('Connecting to Gemini demo…');
  const access=await currentAccess();if(!validSession(c))return;c.access=access;
  const timer=setTimeout(()=>c.abort.abort(),12_000);
  let response;try{response=await fetch(MINT,{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({idlePolicy:IDLE_POLICY,consent:c.shared?'public-context-audio-google-v1':'sample-audio-google-v1',...(routed?{routeId:routed.id,deviceId:routed.device}:{})}),signal:c.abort.signal});}finally{clearTimeout(timer);}
  const data=await response.json().catch(()=>null);
  if(!validSession(c))return;
  if(!response.ok){finish(response.status===403?'Sign in with a verified account to use the demo.':response.status===429?'Free demo quota reached. Try later.':'Voice demo is not configured or unavailable.');return;}
  if(data?.setup?.model!==MODEL||!Number.isFinite(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+MAX_CALL_MS+1000||!Number.isFinite(data.newSessionExpiresAt)||data.newSessionExpiresAt<=Date.now()){finish('Voice session expired or invalid.');return;}
  c.idleEnabled=Array.isArray(data.setup?.tools)&&data.setup.tools.some(t=>Array.isArray(t.functionDeclarations)&&t.functionDeclarations.some(f=>f?.name==='wait_demo_call'));
  c.expiresAt=data.expiresAt;c.callId=validCallId(data.callId)?data.callId:null;
  c.socket=new WebSocket(voiceSocketURL(data.token));c.socket.binaryType='arraybuffer';
  c.socket.onopen=()=>{if(validSession(c)){try{send(c,{setup:data.setup});}catch{finish('Could not configure voice session.');}}};
  c.socket.onmessage=e=>void incoming(c,e);
  c.socket.onerror=()=>{if(call===c)finish('Voice connection failed. Check internet or free quota.');};
  c.socket.onclose=()=>{if(call===c)finish(c.ending?'AI ended the call.':'Call disconnected.');};
  c.connectTimer=setTimeout(()=>{if(call===c&&!c.ready)finish('Could not connect in time. Try again.');},Math.min(25_000,data.newSessionExpiresAt-Date.now()));
  c.timer=setInterval(()=>{if(!validSession(c)){finish('Call ended safely.');return;}const remaining=c.expiresAt-Date.now();$('[data-voice-time]').textContent=timeLabel(elapsed(c));$('[data-voice-remaining]').textContent=timeLabel(remaining)+' remaining';if(remaining<=0){finish('Five-minute demo limit reached.');return;}if(c.ready&&!c.ending&&c.idleEnabled&&c.idle.expired(performance.now(),{playing:c.sources.size>0||c.next>c.context.currentTime,toolBusy:c.toolBusy})){finish('৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।');}},250);
 }catch(e){
  if(call===c)finish(e?.name==='NotAllowedError'?'Microphone permission denied. Allow it to start a call.':'Voice demo could not start. Check microphone and connection.');
 }
}
function toggleMute(){
 const c=call;if(!c?.ready||c.ending)return;
 c.muted=!c.muted;
 if(c.muted){for(const t of c.stream.getAudioTracks())t.enabled=false;send(c,{realtimeInput:{audioStreamEnd:true}});status('Microphone muted.');}
 else{for(const t of c.stream.getAudioTracks())t.enabled=true;status('Connected · speak in Bangla');}
 paint();
}
export function openVoiceDemo(routed=null){
 if(!['buyer','admin'].includes(state.role)||state.page!=='chat'||!session||session.recovery)return;
 if(dialog?.open)return;
 if(!dialog){
  dialog=document.createElement('dialog');dialog.className='voice-demo-dialog';dialog.setAttribute('aria-labelledby','voice-demo-title');
  dialog.innerHTML='<div class="voice-phone"><div class="voice-phone-toolbar"><span class="voice-demo-tag">AI VOICE DEMO</span><button type="button" data-voice-close aria-label="Close voice demo">×</button></div><div class="voice-phone-person"><div class="voice-avatar-wrap"><div class="voice-avatar-ring"></div><div class="voice-avatar">S<span>AI</span></div></div><h2 id="voice-demo-title">SalesSathi AI</h2><p class="voice-phone-subtitle">Verified call · বাংলা</p><strong class="voice-demo-time" data-voice-time>00:00</strong><p class="voice-remaining" data-voice-remaining>05:00 remaining</p><p class="voice-phone-status" data-voice-status role="status">Ready for a demo call.</p></div><section class="voice-phone-precall" data-voice-precall><div class="voice-demo-note"><b>Sample conversation only</b><p>Ask about sample notebook (৳120, 12 in stock) or pen (৳25, stock 30). No real order or customer information is accessed.</p></div><label class="voice-consent"><input type="checkbox" data-voice-consent> আমি ১৮ বা তার বেশি বয়সী পরীক্ষক। আমার মাইকের শব্দ Google Gemini-এর ফ্রি সেবায় যাবে; Google তা উন্নত করতে ব্যবহার করতে পারে ও মানব পর্যালোচনা করতে পারে। নাম, ফোন, ঠিকানা, অর্ডার নম্বর, OTP বা পেমেন্ট তথ্য বলব না।</label><button class="voice-start-call" data-voice-start disabled>'+icon.start+'<span>Start call</span></button></section><section class="voice-phone-live" data-voice-live-controls hidden><div class="voice-control"><button class="voice-round mute" data-voice-mute aria-pressed="false" disabled><span data-mute-icon>'+icon.mic+'</span><span class="voice-control-label" data-mute-label>Mute mic</span></button></div><div class="voice-control"><button class="voice-round speaker" data-voice-speaker aria-pressed="false" disabled>'+icon.speaker+'<span class="voice-control-label" data-speaker-label>Speaker</span></button></div><div class="voice-control"><button class="voice-round hang-up" data-voice-end disabled>'+icon.end+'<span class="voice-control-label">End call</span></button></div></section><section class="voice-output-panel" data-output-panel hidden><p data-output-status role="status"></p><div class="voice-output-choices" data-output-choices hidden><label for="voice-output-select">Audio output</label><select id="voice-output-select" data-output-select></select><button type="button" data-output-apply>Apply</button></div><button type="button" data-output-native hidden>Choose audio device</button><button type="button" class="voice-output-dismiss" data-output-dismiss>Done</button></section><div class="voice-phone-footer">AI call: ৭ সেকেন্ড নীরব থাকলে শেষ হবে। অপেক্ষা চাইলে বলুন “একটু অপেক্ষা করো।” • No audio or transcript saved by SalesSathi</div></div>';
  document.body.append(dialog);
  dialog.querySelector('[data-voice-close]').addEventListener('click',closeVoiceDemo);
  dialog.querySelector('[data-voice-consent]').addEventListener('change',paint);
  dialog.querySelector('[data-voice-start]').addEventListener('click',()=>void start());
  dialog.querySelector('[data-voice-mute]').addEventListener('click',toggleMute);
  dialog.querySelector('[data-voice-speaker]').addEventListener('click',()=>void toggleSpeaker());
  dialog.querySelector('[data-output-apply]').addEventListener('click',()=>{const c=call;if(c)void changeOutput(c,$('[data-output-select]').value,c.outputs);});
  dialog.querySelector('[data-output-native]').addEventListener('click',()=>void nativeOutput());
  dialog.querySelector('[data-output-dismiss]').addEventListener('click',()=>{$('[data-output-panel]').hidden=true;});
  dialog.querySelector('[data-voice-end]').addEventListener('click',()=>finish());
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeVoiceDemo();});
  dialog.addEventListener('close',()=>{if(call)finish();});
 }
 $('[data-voice-consent]').checked=false;$('[data-output-panel]').hidden=true;dialog.dataset.ended='false';$('[data-voice-time]').textContent='00:00';$('[data-voice-remaining]').textContent='05:00 remaining';
 status('Ready for a demo call.');dialog.showModal();paint();
 if(routed){$('[data-voice-consent]').checked=true;paint();return start(routed);}
}
window.addEventListener('pagehide',()=>{if(call)finish('Call ended safely.');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&call)finish('Call ended because the page was hidden.');});
