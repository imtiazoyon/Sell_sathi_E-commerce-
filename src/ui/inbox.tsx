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
 return <div className="chat-order-card">{v.kind==='ordered'?<><b>✓ Sample order #{v.orderId} created</b>{v.canOpen&&<button type="button" data-nav="account">My orders</button>}</>:v.kind==='unavailable'?<small>Order draft {v.label} · Ask AI for a new quote.</small>:<><small>Pending sample COD draft · expires after 30 min.</small>{v.canReview?<button type="button" className="primary" data-review-chat-draft={v.id}>Review order</button>:<small>Buyer must review and confirm.</small>}</>}</div>
}
function CallCard({record:m}:{record:CallRecord}){
 return <div className="chat-call-record" role="note"><div className="chat-call-symbol"><PhoneIcon/></div><div><b>{m.kind==='human'?'Human voice call':'SalesSathi AI Call'}</b><small>{duration(m.duration_seconds)} · {outcomes[m.outcome]}</small><time>{safeTime(m.sent_at,timeFmt)}</time></div></div>
}
function MessageBubble({message:m,viewer}:{message:Message;viewer:Role}){
 const mine=m.sender_role===viewer,attribution=m.sender_role==='ai'?'SalesSathi AI':m.sender_role==='admin'?'Human':'';
 return <div className="chat-bubble"><span className="chat-text">{messageParts(m).map((p,i)=>p.kind==='product'?<a key={i} className="chat-product-link" href={p.href}>পণ্য #{p.id} দেখুন →</a>:<Fragment key={i}>{p.text}</Fragment>)}</span><OrderDraftCard message={m} viewer={viewer}/><span className="chat-time">{safeTime(m.sent_at,timeFmt)}{mine&&<> <span className="chat-check" aria-label="Sent">✓</span></>}</span>{attribution&&<small className="chat-attribution">{attribution}</small>}</div>
}
function Timeline({messages,calls,viewer,hasMore}:{messages:Message[];calls:CallRecord[];viewer:Role;hasMore:boolean}){
 let lastDate='';
 return <>{hasMore&&<div className="chat-load"><button data-chat-older>Load older messages</button></div>}{timeline(messages,calls).map(entry=>{
  const date=safeTime(entry.row.sent_at,dateFmt),newDay=date!==lastDate;lastDate=date;
  return <Fragment key={entry.kind+':'+entry.row.id}>{newDay&&<div className="chat-date"><span>{date}</span></div>}<div className={'chat-line '+(outgoing(entry,viewer)?'outgoing':'incoming')}>{entry.kind==='call'?<CallCard record={entry.row}/>:<MessageBubble message={entry.row} viewer={viewer}/>}</div></Fragment>
 })}{!messages.length&&!calls.length&&<div className="chat-welcome"><span>👋</span><b>{viewer==='buyer'?'Need help?':'Start the conversation'}</b><p>{viewer==='buyer'?(isProviderEnabled()?'Send a message to SalesSathi Support. Gemini and the seller can both reply.':'Send only a non-sensitive demo message. Gemini is disabled in this private QA.'):'Send a reply to your customer.'}</p></div>}</>
}
type View={viewer:Role|null;threads:Thread[];selected:string|null;messages:Message[];calls:CallRecord[];hasMore:boolean;draft:string;version:number};
const emojis=['😀','😊','👍','❤️','🙏','🎉','✅','👋'];
function Inbox({data:d}:{data:View}){
 if(!d.viewer)return <div className="portal panel"><h1>Inbox</h1><p className="muted">Sign in with a verified email account to message SalesSathi.</p><button className="primary" data-logout>Back to login</button></div>;
 const providerEnabled=isProviderEnabled(),viewer=d.viewer,admin=viewer==='admin',selected=!!d.selected,name=admin?(d.threads.find(t=>t.id===d.selected)?.buyer_name||'Customer'):'SalesSathi Support';
 return <div className={'chat-shell '+(admin?'chat-admin':'chat-buyer')+(admin&&selected?' chat-selected':'')}>
 {admin&&<aside className="chat-sidebar"><div className="chat-sidebar-head"><button className="chat-round" data-chat-exit aria-label="Back to dashboard">←</button><div><h1>Inbox</h1><p>Customer conversations</p>{providerEnabled&&<button className="chat-voice-demo" data-voice-demo-open aria-label="Gemini Live voice demo" title="Gemini Live voice demo"><PhoneIcon/></button>}</div>{!selected&&<button className="chat-round" data-chat-refresh aria-label="Refresh Inbox">↻</button>}</div><div className="chat-thread-list" id="chat-threads"><ThreadList threads={d.threads} selected={d.selected}/></div></aside>}
 {(!admin||selected)?<section key={d.version} className="chat-conversation"><div className="chat-head"><button className="chat-round" data-chat-back aria-label="Back">←</button><div className="chat-person"><span className="chat-avatar">{initials(name)}</span><div><strong>{name}</strong><small id="chat-status">Connecting…</small></div></div><button className="chat-voice-demo" data-human-call aria-label="Voice call" title="Voice call"><PhoneIcon/></button><button className="chat-round" data-chat-refresh aria-label="Refresh conversation">↻</button></div>
 <div className="chat-stream" id="chat-stream" role="log" aria-live="polite"><Timeline messages={d.messages} calls={d.calls} viewer={viewer} hasMore={d.hasMore}/></div>
 <div className="chat-composer-wrap"><div className="chat-emojis" id="chat-emojis" hidden>{emojis.map(x=><button key={x} type="button" data-chat-emoji={x}>{x}</button>)}</div><form className="chat-composer" data-form="market-chat"><button type="button" className="chat-emoji" data-chat-emoji-toggle aria-label="Emoji">☺</button><textarea id="chat-message" name="message" rows={1} maxLength={admin?2000:1200} placeholder="Message" aria-label="Message" required defaultValue={d.draft}/><button className="chat-send" aria-label="Send message" type="submit">➤</button></form><small className="chat-safety">{admin?'Your replies are labelled Human.':providerEnabled?'Gemini Flash-Lite may answer automatically; human support has priority for 2 minutes. Do not share private information, addresses, passwords or payment details.':'Private QA: Gemini text and voice are disabled. Shared test messages may trigger the old live scheduler. Use only non-sensitive demo text.'}</small></div></section>:<section className="chat-placeholder"><span>💬</span><h2>Your Inbox</h2><p>Select a customer to open the conversation.</p></section>}
 </div>
}
let root:Root|null=null,host:HTMLElement|null=null;
export function unmountInbox(){if(root){root.unmount();root=null;host=null}}
export function paintInbox(container:HTMLElement,data:View){
 if(host!==container||!root){unmountInbox();root=createRoot(container);host=container}
 const current=root;flushSync(()=>current.render(<Inbox data={data}/>));
}
