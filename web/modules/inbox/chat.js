import {openGeminiTextTest,closeGeminiTextTest,handleGeminiTextSubmit} from './gemini-text-test.js';
import {calls} from '../voice/calling.js';
import {callDuration,validCallId} from '../voice/call-records.js';
import {closeVoiceDemo} from '../voice/voice-demo.js';
import {startChatOrder} from './chat-order.js';
import {orderDraftCard} from './chat-order-card.js';
import {state} from '../core/state.js';
import {session,currentAccess} from '../core/account-session.js';
import {rpc} from '../core/api.js';
import {esc,requestRender,run,toast} from '../core/ui.js';

const fresh=()=>({owner:null,threads:[],selected:null,messages:[],calls:[],hasMore:false,loadedOlder:false,loading:false,busy:false,pending:new Map(),drafts:new Map(),timer:null,version:0,lastPaint:''});
let chat=fresh(), nextVersion=0;
const owner=()=>session&&!session.recovery&&state.role&&state.data.email?state.role+':'+state.data.email:null;
const active=()=>state.page==='chat'&&owner()===chat.owner&&!!chat.owner;
const byId=id=>document.getElementById(id);
const draftKey=()=>chat.selected||'new';
const dateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});
const timeFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dhaka',hour:'numeric',minute:'2-digit'});
const safeTime=(d,f)=>{try{return f.format(new Date(d));}catch{return '';}};
const initials=n=>String(n||'S').trim().split(/\s+/).map(x=>Array.from(x)[0]||'').slice(0,2).join('').toUpperCase();
const selectedThread=()=>chat.threads.find(t=>t.id===chat.selected);
const accountReady=()=>!!owner();
function stopTimer(){if(chat.timer!==null)clearInterval(chat.timer);chat.timer=null;}
export function stopChat(){closeGeminiTextTest();closeVoiceDemo();stopTimer();chat=fresh();chat.version=++nextVersion;}
function ensureOwner(){const key=owner();if(chat.owner!==key){stopChat();chat.owner=key;}}
function status(s){const el=byId('chat-status');if(el)el.textContent=s;}

function listMarkup(){
 if(!chat.threads.length)return '<div class="chat-empty-list"><span>✉</span><p>No conversations yet.</p><small>Customer messages will appear here.</small></div>';
 return chat.threads.map(t=>'<button class="chat-thread'+(chat.selected===t.id?' is-selected':'')+'" data-chat-thread="'+esc(t.id)+'"><span class="chat-avatar">'+esc(initials(t.buyer_name))+'</span><span class="chat-thread-text"><b>'+esc(t.buyer_name)+'</b><small>'+esc((t.last_role==='admin'?'Human: ':t.last_role==='ai'?'SalesSathi AI: ':'')+(t.preview||'Conversation'))+'</small><small class="chat-thread-ref">Chat '+esc(t.id.slice(0,6))+'</small></span><time>'+esc(safeTime(t.last_message_at,timeFmt))+'</time></button>').join('');
}

function chatBody(m){
 const value=String(m.body??'');
 if(m.sender_role!=='ai')return esc(value);
 // Only exact, server-generated Market product URLs become anchors.
 const pattern=/https:\/\/salessathi-commerce-lab\.imtiazahmedoyon\.workers\.dev\/\?product=([1-9]\d{0,15})(?![\w&=/?#%.:-])/g;
 let i=0,out='';for(const hit of value.matchAll(pattern)){
  const id=Number(hit[1]);if(!Number.isSafeInteger(id))continue;
  out+=esc(value.slice(i,hit.index))+'<a class="chat-product-link" href="'+esc(hit[0])+'"' + '' + '>পণ্য #'+id+' দেখুন →</a>';
  i=hit.index+hit[0].length;
 }return out+esc(value.slice(i));
}

const outcomes=Object.freeze({declined:'Declined',missed:'Missed call',cancelled:'Cancelled',ended:'Call ended',ai_unavailable:'No answer / AI unavailable',ai_ended:'Ended by SalesSathi AI',user_ended:'Ended by caller',timeout:'Demo time ended',disconnected:'Disconnected',connection_lost:'Connection lost'});
function voiceRecordMarkup(m){
 return '<div class="chat-call-record" role="note"><div class="chat-call-symbol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg></div><div><b>'+(m.kind==='human'?'Human voice call':'SalesSathi AI Call')+'</b><small>'+esc(callDuration(m.duration_seconds))+' · '+esc(outcomes[m.outcome]||'Call ended')+'</small><time>'+esc(safeTime(m.sent_at,timeFmt))+'</time></div></div>';
}
function messagesMarkup(){
 const chunks=[];let lastDate='';
 if(chat.hasMore)chunks.push('<div class="chat-load"><button data-chat-older>Load older messages</button></div>');
 const timeline=[...chat.messages,...chat.calls.map(c=>({...c,voiceCall:true}))].sort((a,b)=>Date.parse(a.sent_at)-Date.parse(b.sent_at)||((a.voiceCall===b.voiceCall)?String(a.id).localeCompare(String(b.id),undefined,{numeric:true}):a.voiceCall?1:-1));
 for(const m of timeline){
  const day=safeTime(m.sent_at,dateFmt);
  if(day!==lastDate){chunks.push('<div class="chat-date"><span>'+esc(day)+'</span></div>');lastDate=day;}
  if(m.voiceCall){chunks.push('<div class="chat-line '+((m.direction==='admin'?'admin':'buyer')===state.role?'outgoing':'incoming')+'">'+voiceRecordMarkup(m)+'</div>');continue;}
  const mine=m.sender_role===state.role;
  // AI replies belong to the seller side; attribution remains per-message.
  const outgoing=mine||(state.role==='admin'&&m.sender_role==='ai');
  const attribution=m.sender_role==='ai'?'SalesSathi AI':m.sender_role==='admin'?'Human':'';
  chunks.push('<div class="chat-line '+(outgoing?'outgoing':'incoming')+'"><div class="chat-bubble"><span class="chat-text">'+chatBody(m)+'</span>'+orderDraftCard(m,state.role)+'<span class="chat-time">'+esc(safeTime(m.sent_at,timeFmt))+(mine?' <span class="chat-check" aria-label="Sent">✓</span>':'')+'</span>'+(attribution?'<small class="chat-attribution">'+esc(attribution)+'</small>':'')+'</div></div>');
 }
 if(!chat.messages.length&&!chat.calls.length)chunks.push('<div class="chat-welcome"><span>👋</span><b>'+ (state.role==='buyer'?'Need help?':'Start the conversation') +'</b><p>'+ (state.role==='buyer'?'Send a message to SalesSathi Support. AI and the seller can both reply.':'Send a reply to your customer.') +'</p></div>');
 return chunks.join('');
}
function paint({older=false,forceBottom=false}={}){
 if(!active())return;
 const list=byId('chat-threads');if(list){const html=listMarkup();if(list.innerHTML!==html)list.innerHTML=html;}
 const stream=byId('chat-stream');if(!stream)return;
 const html=messagesMarkup();
 if(html!==chat.lastPaint||stream.innerHTML!==html){
  const oldHeight=stream.scrollHeight,oldTop=stream.scrollTop;
  const nearBottom=oldHeight-oldTop-stream.clientHeight<70||!chat.lastPaint;
  stream.innerHTML=html;chat.lastPaint=html;
  if(older)stream.scrollTop=oldTop+stream.scrollHeight-oldHeight;
  else if(nearBottom||forceBottom)stream.scrollTop=stream.scrollHeight;
 }
}
function merge(messages){
 const map=new Map(chat.messages.map(m=>[m.id,m]));
 for(const m of messages||[])map.set(m.id,m);
 chat.messages=[...map.values()].sort((a,b)=>a.id-b.id);
}
async function refreshChat(force=false){
 if(!active()||chat.loading||(!force&&(state.busy||document.hidden)))return;
 const version=chat.version, beforeSelected=chat.selected;
 chat.loading=true;
 try{
  const threads=await rpc('market_chat_list',{},true);
  if(!active()||chat.version!==version)return;
  chat.threads=Array.isArray(threads)?threads:[];
  if(state.role==='buyer'&&!chat.selected&&chat.threads.length){
   const text=byId('chat-message')?.value||chat.drafts.get('new')||'';
   chat.selected=chat.threads[0].id;
   if(text)chat.drafts.set(chat.selected,text);
  }
  if(state.role==='admin'&&chat.selected!==beforeSelected)return;
  if(state.role==='buyer'||chat.selected){
   const requested=chat.selected;
   const result=await rpc('market_chat_history',{p_thread:requested,p_before:null},true);
   if(!active()||chat.version!==version||requested!==chat.selected)return;
   if(!chat.selected&&result.thread_id)chat.selected=result.thread_id;
   merge(result.messages);if(!chat.loadedOlder)chat.hasMore=!!result.has_more;
   // Render saved text immediately; unrelated call summaries must not delay it.
   paint();
   // Separate call metadata is not text, never enters AI history or human-priority logic.
   try{
    const thread=chat.selected??null;
    const [records,human]=await Promise.all([rpc('market_voice_call_records',{p_thread:thread},true),rpc('market_human_call_history',{p_thread:thread},true).catch(()=>[])]);
    if(!active()||chat.version!==version||thread!==chat.selected)return;
    chat.calls=[...(Array.isArray(records)?records:[]),...(Array.isArray(human)?human:[])].filter(x=>validCallId(x.id)&&Number.isFinite(Date.parse(x.sent_at))&&Object.hasOwn(outcomes,x.outcome));
   }catch{}
  }
  const threadMode=selectedThread();
  const until=Date.parse(threadMode?.ai_wait_until||'');
  const humanUntil=Date.parse(threadMode?.human_until||'');
  status(until>Date.now()?'Human priority · AI waits '+Math.max(1,Math.ceil((until-Date.now())/1000))+'s':humanUntil>Date.now()?'Human support active · AI waits for reply':'Updated · refreshes every 4 seconds');
  paint();
 }catch(e){if(active()&&chat.version===version)status('Could not refresh. Trying again…');}
 finally{if(chat.version===version)chat.loading=false;}
}
export function activateChat(){
 ensureOwner();if(!active())return;
 chat.lastPaint='';
 paint({forceBottom:true});
 if(chat.timer===null)chat.timer=setInterval(()=>refreshChat(),4000);
 refreshChat(true);
}
export function chatView(){
 if(!accountReady())return '<div class="portal panel"><h1>Inbox</h1><p class="muted">Sign in with a verified email account to message SalesSathi.</p><button class="primary" data-logout>Back to login</button></div>';
 ensureOwner();
 if(state.role==='buyer'&&state.productQuestion){
  if(!chat.drafts.get(draftKey()))chat.drafts.set(draftKey(),state.productQuestion);
  state.productQuestion=null;
 }
 const admin=state.role==='admin', selected=!!chat.selected, thread=selectedThread(),name=admin?(thread?.buyer_name||'Customer'):'SalesSathi Support';
 const conversation=(!admin||selected)?'<section class="chat-conversation"><div class="chat-head"><button class="chat-round" data-chat-back aria-label="Back">←</button><div class="chat-person"><span class="chat-avatar">'+esc(initials(name))+'</span><div><strong>'+esc(name)+'</strong><small id="chat-status">Connecting…</small></div></div>'+'<button class="chat-voice-demo" data-human-call aria-label="Voice call" title="Voice call"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg></button>'+'<button class="chat-round" data-chat-refresh aria-label="Refresh conversation">↻</button></div><div class="chat-stream" id="chat-stream" role="log" aria-live="polite">'+messagesMarkup()+'</div><div class="chat-composer-wrap"><div class="chat-emojis" id="chat-emojis" hidden>'+['😀','😊','👍','❤️','🙏','🎉','✅','👋'].map(x=>'<button type="button" data-chat-emoji="'+x+'">'+x+'</button>').join('')+'</div><form class="chat-composer" data-form="market-chat"><button type="button" class="chat-emoji" data-chat-emoji-toggle aria-label="Emoji">☺</button><textarea id="chat-message" name="message" rows="1" maxlength="'+(admin?2000:1200)+'" placeholder="Message" aria-label="Message" required>'+esc(chat.drafts.get(draftKey())||'')+'</textarea><button class="chat-send" aria-label="Send message" type="submit">➤</button></form><small class="chat-safety">'+(admin?'Your replies are labelled Human.':'SalesSathi AI may answer automatically. If a human is helping, AI waits 2 minutes for their reply. Don’t share private information, addresses, passwords or payment details.')+'</small><button type="button" class="quiet" data-gemini-text-test>Gemini Text Test</button></div></section>':'<section class="chat-placeholder"><span>💬</span><h2>Your Inbox</h2><p>Select a customer to open the conversation.</p></section>';
 return '<div class="chat-shell '+(admin?'chat-admin':'chat-buyer')+(admin&&selected?' chat-selected':'')+'">'+(admin?'<aside class="chat-sidebar"><div class="chat-sidebar-head"><button class="chat-round" data-chat-exit aria-label="Back to dashboard">←</button><div><h1>Inbox</h1><p>Customer conversations</p><button class="chat-voice-demo" data-voice-demo-open aria-label="AI call demo" title="AI Call Demo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg></button></div>'+(selected?'':'<button class="chat-round" data-chat-refresh aria-label="Refresh Inbox">↻</button>')+'</div><div class="chat-thread-list" id="chat-threads">'+listMarkup()+'</div></aside>':'')+conversation+'</div>';
}
function saveDraft(){const el=byId('chat-message');if(el)chat.drafts.set(draftKey(),el.value);}
let threadHistoryURL=null;
function openThread(id){
 saveDraft();if(!chat.threads.some(t=>t.id===id))return;
 if(state.role==='admin'&&!chat.selected&&!history.state?.ssThread){threadHistoryURL=location.href;history.pushState({...history.state,ssThread:true},'',location.href);}
 chat.selected=id;chat.messages=[];chat.calls=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;chat.version=++nextVersion;requestRender();
}
async function older(){
 if(!chat.hasMore||!chat.messages.length||!active())return;
 const version=chat.version, id=chat.selected;
 const result=await rpc('market_chat_history',{p_thread:id,p_before:chat.messages[0].id},true);
 if(!active()||chat.version!==version)return;
 merge(result.messages);chat.loadedOlder=true;chat.hasMore=!!result.has_more;paint({older:true});
}
export function handleChatClick(d){
 if(d.geminiTextTest!==undefined){if(active())openGeminiTextTest();return true;}
 if(d.humanCall!==undefined){calls.dial(chat.selected);return true;}
 if(d.reviewChatDraft!==undefined){const m=chat.messages.find(x=>x.sender_role==='ai'&&String(x.id)===String(d.reviewChatDraft));startChatOrder(m?.order_draft);return true;}
 if(d.chatThread){openThread(d.chatThread);return true;}
 if(d.chatBack!==undefined){
  if(state.role==='admin'&&chat.selected&&history.state?.ssThread&&threadHistoryURL===location.href){history.back();return true;}
  saveDraft();
  if(state.role==='admin'){chat.selected=null;chat.messages=[];chat.calls=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;chat.version=++nextVersion;requestRender();}
  else{state.page='store';requestRender();}return true;
 }
 if(d.chatExit!==undefined){state.page='admin';requestRender();return true;}
 if(d.chatRefresh!==undefined){run(()=>refreshChat(true));return true;}
 if(d.chatOlder!==undefined){run(older);return true;}
 if(d.chatEmojiToggle!==undefined){const el=byId('chat-emojis');if(el)el.hidden=!el.hidden;return true;}
 if(d.chatEmoji){const el=byId('chat-message');if(el){if(el.value.length+d.chatEmoji.length<=2000)el.value+=d.chatEmoji;el.focus();saveDraft();}return true;}
 return false;
}
export function handleChatInput(e){if(e.target.id==='chat-message'&&active())saveDraft();}
export function handleChatSubmit(f,d){
 if(handleGeminiTextSubmit(f,d))return true;
 if(f.dataset.form!=='market-chat')return false;
 const text=String(d.get('message')||'').trim(), thread=chat.selected, version=chat.version;
 const askAI=state.role==='buyer';
 if(askAI&&text.length>1200){toast('AI questions must be 1200 characters or less.');return true;}
 if(!text){toast('Write a message first.');return true;}
 const finger=JSON.stringify([state.role==='buyer'?'buyer':thread,text]);
 if(!chat.pending.has(finger))chat.pending.set(finger,crypto.randomUUID());
 const key=chat.pending.get(finger);
 run(async()=>{
  const result=await rpc('market_chat_send',{p_thread:thread,p_text:text,p_key:key},true);
  if(!active()||chat.version!==version)return;
  chat.selected=result.thread_id;
  merge([result]);
  chat.pending.delete(finger);
  chat.drafts.delete('new');chat.drafts.delete(draftKey());
  const el=byId('chat-message');if(el&&el.value.trim()===text)el.value='';
  else if(el)saveDraft();
  const picker=byId('chat-emojis');if(picker)picker.hidden=true;
  paint({forceBottom:true});
  // Send the persisted message ID to AI immediately; do not wait on four
  // unrelated inbox/history RPCs before starting the model.
  if(askAI){
   status('SalesSathi AI is preparing a reply…');
   try{
    const token=await currentAccess();
    const response=await fetch('https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({threadId:result.thread_id,messageId:result.id}),cache:'no-store'});
    const answer=await response.json().catch(()=>null);
    if(!active()||chat.version!==version)return;
    if(!response.ok)toast(answer?.error||'AI unavailable. Your message is still in the Inbox.');
    else if(answer?.reason==='human-priority')toast('Human support has priority. AI will reply if no human responds in 2 minutes.');
    await refreshChat(true);
   }catch(e){if(active()&&chat.version===version){toast('AI unavailable. Your message is still in the Inbox.');await refreshChat(true);}}
  }else await refreshChat(true);
 });
 return true;
}

window.addEventListener('salessathi-voice-recorded',()=>{if(active())void refreshChat(true);});

window.addEventListener('popstate',e=>{if(threadHistoryURL===location.href&&!history.state?.ssThread&&active()&&state.role==='admin'&&chat.selected){threadHistoryURL=null;e.stopImmediatePropagation();handleChatClick({chatBack:''});}});
