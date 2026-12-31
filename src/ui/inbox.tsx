import {isProviderEnabled} from '../core/ai-provider.js';
import {Fragment} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {type Thread,type Message,type CallRecord,type Role,messageParts,draftPresentation,timeline,outgoing,outcomes} from '../inbox/model.js';
export {decodeThreads,decodeMessage,decodeHistory,decodeSend,decodeCalls,messageParts,draftPresentation,timeline,outgoing,mergeMessages} from '../inbox/model.js';
const dateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});
const timeFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dhaka',hour:'numeric',minute:'2-digit'});
const safeTime=(d:string,f:Intl.DateTimeFormat)=>{try{return f.format(new Date(d))}catch{return ''}};
const initials=(n:string)=>String(n||'S').trim().split(/\s+/).map(x=>Array.from(x)[0]||'').slice(0,2).join('').toUpperCase();
const duration=(s:number|null)=>s===null?'Duration unknown':Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
function PhoneIcon(){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg>}
function ThreadList({threads,selected}:{threads:Thread[];selected:string|null}){
 if(!threads.length)return <div className="chat-empty-list"><span>✉</span><p>No conversations yet.</p><small>Customer messages will appear here.</small></div>;
 return <>{threads.map(t=><button key={t.id} className={'chat-thread'+(selected===t.id?' is-selected':'')} data-chat-thread={t.id}><span className="chat-avatar">{initials(t.buyer_name)}</span><span className="chat-thread-text"><b>{t.buyer_name}</b><small>{(t.last_role==='admin'?'Human: ':t.last_role==='ai'?'SalesSathi AI: ':'')+(t.preview||'Conversation')}</small><small className="chat-thread-ref">Chat {t.id.slice(0,6)}</small></span><time>{safeTime(t.last_message_at,timeFmt)}</time></button>)}</>;
}
export function OrderDraftCard({message,viewer}:{message:Message;viewer:Role}){
 const v=draftPresentation(message,viewer);if(!v)return null;
 return <div className="chat-order-card">{v.kind==='ordered'?<><b>✓ Order #{v.orderId} created</b>{v.canOpen&&<button type="button" data-nav="account">My orders</button>}</>:v.kind==='unavailable'?<small>Order draft {v.label} · Ask AI for a new quote.</small>:<><small>Pending COD draft · expires after 30 min.</small>{v.canReview?<button type="button" className="primary" data-review-chat-draft={v.id}>Review order</button>:<small>Buyer must review and confirm.</small>}</>}</div>
}
function CallCard({record:m}:{record:CallRecord}){
 return <div className="chat-call-record" role="note"><div className="chat-call-symbol"><PhoneIcon/></div><div><b>{m.kind==='human'?'Human voice call':'SalesSathi AI Call'}</b><small>{duration(m.duration_seconds)} · {outcomes[m.outcome]}</small><time>{safeTime(m.sent_at,timeFmt)}</time></div></div>
}
function MessageBubble({message:m,viewer,assistant=false}:{message:Message;viewer:Role;assistant?:boolean}){
 const mine=m.sender_role===viewer,attribution=m.sender_role==='ai'?'SalesSathi AI':m.sender_role==='admin'?'Human':'';
 return <div className="chat-bubble"><span className="chat-text">{assistant?m.body:messageParts(m).map((p,i)=>p.kind==='product'?<a key={i} className="chat-product-link" href={p.href}>পণ্য #{p.id} দেখুন →</a>:<Fragment key={i}>{p.text}</Fragment>)}</span>{!assistant&&<OrderDraftCard message={m} viewer={viewer}/>}<span className="chat-time">{safeTime(m.sent_at,timeFmt)}{mine&&<> <span className="chat-check" aria-label="Sent">✓</span></>}</span>{attribution&&<small className="chat-attribution">{attribution}</small>}</div>
}
function Timeline({messages,calls,viewer,hasMore,assistant=false}:{messages:Message[];calls:CallRecord[];viewer:Role;hasMore:boolean;assistant?:boolean}){
 let lastDate='';
 return <>{hasMore&&<div className="chat-load"><button data-chat-older>Load older messages</button></div>}{timeline(messages,calls).map(entry=>{
  const date=safeTime(entry.row.sent_at,dateFmt),newDay=date!==lastDate;lastDate=date;
  return <Fragment key={entry.kind+':'+entry.row.id}>{newDay&&<div className="chat-date"><span>{date}</span></div>}<div className={'chat-line '+(outgoing(entry,viewer)?'outgoing':'incoming')}>{entry.kind==='call'?<CallCard record={entry.row}/>:<MessageBubble message={entry.row} viewer={viewer} assistant={assistant}/>}</div></Fragment>
 })}{!messages.length&&!calls.length&&<div className="chat-welcome"><span>👋</span><b>{assistant?'How can I help?':viewer==='buyer'?'Need help?':'Start the conversation'}</b><p>{assistant?'Ask a general product or shopping question.':viewer==='buyer'?'Send a message to SalesSathi Support.':'Send a reply to your customer.'}</p></div>}</>
}
type View={viewer:Role|null;threads:Thread[];selected:string|null;messages:Message[];calls:CallRecord[];hasMore:boolean;draft:string;version:number;privateBuyer?:boolean;assistant?:boolean;consented?:boolean;assistantBusy?:boolean;assistantStatus?:string};
const emojis=['😀','😊','👍','❤️','🙏','🎉','✅','👋'];
function Inbox({data:d}:{data:View}){
 if(!d.viewer)return <div className="portal panel"><h1>Inbox</h1><p className="muted">Sign in with a verified email account to message SalesSathi.</p><button className="primary" data-logout>Back to login</button></div>;
 const providerEnabled=isProviderEnabled(),viewer=d.viewer,admin=viewer==='admin',selected=!!d.selected,name=admin?(d.threads.find(t=>t.id===d.selected)?.buyer_name||'Customer'):d.assistant?'SalesSathi AI':'SalesSathi Support';
 return <div className={'chat-shell '+(admin?'chat-admin':'chat-buyer')+(admin&&selected?' chat-selected':'')}>
 {admin&&<aside className="chat-sidebar"><div className="chat-sidebar-head"><button className="chat-round" data-chat-exit aria-label="Back to dashboard">←</button><div><h1>Inbox</h1><p>Customer conversations</p>{providerEnabled&&<button className="chat-voice-demo" data-voice-demo-open aria-label="AI voice call" title="AI voice call"><PhoneIcon/></button>}</div>{!selected&&<button className="chat-round" data-chat-refresh aria-label="Refresh Inbox">↻</button>}</div><div className="chat-thread-list" id="chat-threads"><ThreadList threads={d.threads} selected={d.selected}/></div></aside>}
 {(!admin||selected)?<section key={d.version} className="chat-conversation"><div className="chat-head"><button className="chat-round" data-chat-back aria-label="Back">←</button><div className="chat-person"><span className="chat-avatar">{initials(name)}</span><div><strong>{name}</strong><small id="chat-status">{d.assistant?d.assistantStatus:d.privateBuyer?'Support':'Connecting…'}</small></div></div>{!d.assistant&&<><button className="chat-voice-demo" data-human-call aria-label="Voice call" title="Voice call"><PhoneIcon/></button><button className="chat-round" data-chat-refresh aria-label="Refresh conversation">↻</button></>}</div>
 {d.privateBuyer&&<nav className="chat-tabs" aria-label="Conversation type"><button data-chat-mode="ai" aria-pressed={!!d.assistant}>AI assistant</button><button data-chat-mode="human" aria-pressed={!d.assistant}>Support</button></nav>}
 <div className="chat-stream" id="chat-stream" role="log" aria-live="polite"><Timeline messages={d.messages} calls={d.calls} viewer={viewer} hasMore={d.hasMore} assistant={d.assistant}/></div>
 <div className="chat-composer-wrap">{d.assistant&&!d.consented&&<section className="chat-consent"><p>Gemini receives your message and uses fictional product examples. Google may use free-tier input to improve its services. Do not enter private details, order information or passwords.</p><button type="button" data-chat-consent>I’m 18 or older · Agree &amp; continue</button></section>}<div className="chat-emojis" id="chat-emojis" hidden>{emojis.map(x=><button key={x} type="button" data-chat-emoji={x}>{x}</button>)}</div><form className="chat-composer" data-form="market-chat"><button type="button" className="chat-emoji" data-chat-emoji-toggle aria-label="Emoji">☺</button><textarea id="chat-message" name="message" rows={1} maxLength={admin?2000:1200} disabled={d.assistant&&(!d.consented||d.assistantBusy)} placeholder="Message" aria-label="Message" required defaultValue={d.draft}/><button className="chat-send" aria-label="Send message" type="submit" disabled={d.assistant&&(!d.consented||d.assistantBusy)}>➤</button></form>{!d.assistant&&<small className="chat-safety">{admin?'Replies are labelled Human.':providerEnabled?'AI may respond. Human support has priority.':'Messages are saved to the shared seller Inbox.'}</small>}</div></section>:<section className="chat-placeholder"><span>💬</span><h2>Your Inbox</h2><p>Select a customer to open the conversation.</p></section>}
 </div>
}
let root:Root|null=null,host:HTMLElement|null=null;
export function unmountInbox(){if(root){root.unmount();root=null;host=null}}
export function paintInbox(container:HTMLElement,data:View){
 if(host!==container||!root){unmountInbox();root=createRoot(container);host=container}
 const current=root;flushSync(()=>current.render(<Inbox data={data}/>));
}
