import {state} from '../core/state.js';
import {currentAccess,session} from '../core/account-session.js';
import {MODEL,MAX_CALL_MS,voiceSocketURL,audioFrame,readProviderMessage} from './protocol.js';
const MINT='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/voice-demo';
let dialog=null,call=null;
const $=selector=>dialog?.querySelector(selector);
const status=text=>{const e=$('[data-voice-status]');if(e)e.textContent=text;};
const timeLabel=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
function paint(){
 const running=!!call,ready=!!call?.ready;
 if(!$('[data-voice-start]'))return;
 $('[data-voice-start]').disabled=running||!$('[data-voice-consent]').checked;
 $('[data-voice-consent]').disabled=running;
 $('[data-voice-mute]').disabled=!ready;
 $('[data-voice-mute]').textContent=call?.muted?'Unmute mic':'Mute mic';
 $('[data-voice-end]').disabled=!running;
}
function stopPlayback(c){
 for(const x of c.sources){try{x.stop();}catch{}}
 c.sources.clear();c.next=0;
}
function finish(message='Call ended.'){
 const c=call;call=null;
 if(c){
  clearTimeout(c.connectTimer);clearInterval(c.timer);c.abort.abort();
  if(c.socket){c.socket.onopen=c.socket.onmessage=c.socket.onerror=c.socket.onclose=null;try{c.socket.close(1000,'Demo ended');}catch{}}
  stopPlayback(c);if(c.node){c.node.port.onmessage=null;try{c.node.disconnect();}catch{}}
  try{c.source?.disconnect();}catch{}
  for(const track of c.stream?.getTracks()||[])track.stop();
  if(c.context)void c.context.close().catch(()=>{});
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
 c.sources.add(source);source.onended=()=>c.sources.delete(source);
}
function validSession(c){return call===c&&dialog?.open&&['buyer','admin'].includes(state.role)&&state.data.email===c.account&&session&&!session.recovery&&state.page==='chat'&&!document.hidden;}
function send(c,message){
 if(!validSession(c)||Date.now()>=c.expiresAt)return finish('Five-minute demo limit reached.');
 if(c.socket?.readyState!==WebSocket.OPEN)return;
 if(c.socket.bufferedAmount>256_000){finish('Network is slow; call ended safely.');return;}
 c.socket.send(JSON.stringify(message));
}
async function incoming(c,event){
 if(!validSession(c))return;
 try{
  const raw=typeof event.data==='string'?event.data:new TextDecoder().decode(event.data);
  const m=readProviderMessage(JSON.parse(raw));if(!validSession(c))return;
  if(m.error||m.goAway){finish('Voice provider ended the demo. Please try later.');return;}
  if(m.ready&&!c.ready){c.ready=true;clearTimeout(c.connectTimer);status('Connected · speak in Bangla');paint();}
  if(m.interrupted)stopPlayback(c);
  for(const chunk of m.audio){if(!validSession(c))break;playback(c,chunk);}
 }catch{finish('Voice connection returned an invalid message.');}
}
async function start(){
 if(call||!dialog?.open||!$('[data-voice-consent]').checked||!['buyer','admin'].includes(state.role)||!session||session.recovery)return;
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode||!window.WebSocket){status('এই browser-এ microphone call সমর্থিত নয়। Chrome ব্যবহার করো।');return;}
 const c={account:state.data.email,abort:new AbortController(),stream:null,context:null,socket:null,source:null,node:null,sources:new Set(),next:0,muted:false,ready:false,expiresAt:Date.now()+MAX_CALL_MS};
 call=c;paint();status('Requesting microphone permission…');$('[data-voice-time]').textContent='5:00';
 try{
  c.context=new AudioContext();
  await c.context.resume();
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(!validSession(c)){for(const track of stream.getTracks())track.stop();return;}
  c.stream=stream;
  await c.context.audioWorklet.addModule(new URL('./capture-worklet.js',import.meta.url));
  if(!validSession(c))return;
  c.source=c.context.createMediaStreamSource(stream);
  c.node=new AudioWorkletNode(c.context,'salessathi-voice-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  c.source.connect(c.node);c.node.connect(c.context.destination);
  c.node.port.onmessage=e=>{if(validSession(c)&&c.ready&&!c.muted){try{send(c,audioFrame(e.data,16000));}catch{finish('Microphone format unavailable.');}}};
  for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{if(call===c)finish('Microphone stopped.');},{once:true});
  status('Connecting to Gemini demo…');
  const access=await currentAccess();if(!validSession(c))return;
  const timer=setTimeout(()=>c.abort.abort(),12_000);
  let response;try{response=await fetch(MINT,{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({consent:'sample-audio-google-v1'}),signal:c.abort.signal});}finally{clearTimeout(timer);}
  const data=await response.json().catch(()=>null);
  if(!validSession(c))return;
  if(!response.ok){finish(response.status===403?'Sign in with a verified account to use the demo.':response.status===429?'Free demo quota reached. Try later.':'Voice demo is not configured or unavailable.');return;}
  if(data?.setup?.model!==MODEL||!Number.isFinite(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+MAX_CALL_MS+1000||!Number.isFinite(data.newSessionExpiresAt)||data.newSessionExpiresAt<=Date.now()){finish('Voice session expired or invalid.');return;}
  c.expiresAt=data.expiresAt;
  c.socket=new WebSocket(voiceSocketURL(data.token));c.socket.binaryType='arraybuffer';
  c.socket.onopen=()=>{if(validSession(c)){try{send(c,{setup:data.setup});}catch{finish('Could not configure voice session.');}}};
  c.socket.onmessage=e=>void incoming(c,e);
  c.socket.onerror=()=>{if(call===c)finish('Voice connection failed. Check internet or free quota.');};
  c.socket.onclose=()=>{if(call===c)finish('Call disconnected.');};
  c.connectTimer=setTimeout(()=>{if(call===c&&!c.ready)finish('Could not connect in time. Try again.');},Math.min(25_000,data.newSessionExpiresAt-Date.now()));
  c.timer=setInterval(()=>{if(!validSession(c)){finish('Call ended safely.');return;}const remaining=c.expiresAt-Date.now();$('[data-voice-time]').textContent=timeLabel(remaining);if(remaining<=0)finish('Five-minute demo limit reached.');},250);
 }catch(e){
  if(call===c)finish(e?.name==='NotAllowedError'?'Microphone permission denied. Allow it to start a call.':'Voice demo could not start. Check microphone and connection.');
 }
}
function toggleMute(){
 const c=call;if(!c?.ready)return;
 c.muted=!c.muted;
 if(c.muted){for(const t of c.stream.getAudioTracks())t.enabled=false;send(c,{realtimeInput:{audioStreamEnd:true}});status('Microphone muted.');}
 else{for(const t of c.stream.getAudioTracks())t.enabled=true;status('Connected · speak in Bangla');}
 paint();
}
export function openVoiceDemo(){
 if(!['buyer','admin'].includes(state.role)||state.page!=='chat'||!session||session.recovery)return;
 if(dialog?.open)return;
 if(!dialog){
  dialog=document.createElement('dialog');dialog.className='voice-demo-dialog';dialog.setAttribute('aria-labelledby','voice-demo-title');
  dialog.innerHTML='<div class="voice-demo-head"><span class="voice-demo-mark">☎</span><div><h2 id="voice-demo-title">SalesSathi AI Call</h2><small>Verified-account demo · বাংলা · audio only</small></div><button data-voice-close aria-label="Close voice demo">×</button></div><div class="voice-demo-body"><strong class="voice-demo-time" data-voice-time>5:00</strong><p data-voice-status role="status">Ready for a demo call.</p><div class="voice-demo-note"><b>Sample conversation only</b><p>Ask about sample notebook (৳120, 12 in stock) or pen (৳25, 30 in stock). No real customer record or order is accessed.</p></div><label class="voice-consent"><input type="checkbox" data-voice-consent> I agree to send my microphone audio to Google Gemini’s free tier, where it may be used to improve services. I will not share personal, order, or payment information.</label><div class="voice-demo-actions"><button class="primary" data-voice-start disabled>Start call</button><button data-voice-mute disabled>Mute mic</button><button class="danger" data-voice-end disabled>End call</button></div><small>SalesSathi does not save this audio or transcript. Free quota may end calls sooner.</small></div>';
  document.body.append(dialog);
  dialog.querySelector('[data-voice-close]').addEventListener('click',closeVoiceDemo);
  dialog.querySelector('[data-voice-consent]').addEventListener('change',paint);
  dialog.querySelector('[data-voice-start]').addEventListener('click',()=>void start());
  dialog.querySelector('[data-voice-mute]').addEventListener('click',toggleMute);
  dialog.querySelector('[data-voice-end]').addEventListener('click',()=>finish());
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeVoiceDemo();});
  dialog.addEventListener('close',()=>{if(call)finish();});
 }
 $('[data-voice-consent]').checked=false;$('[data-voice-time]').textContent='5:00';
 status('Ready for a demo call.');dialog.showModal();paint();
}
window.addEventListener('pagehide',()=>{if(call)finish('Call ended safely.');});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&call)finish('Call ended because the page was hidden.');});
