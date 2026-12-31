// Unknown RPC values are narrowed before private Inbox rendering or actions.
// Server-side authorization and sample checkout rules remain authoritative.
export type Role='buyer'|'admin';
export type Sender=Role|'ai';
type Dict=Record<string,unknown>;
const row=(v:unknown):Dict|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Dict:null;
export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const positiveId=(v:unknown):number|null=>{
 if(typeof v!=='number'&&!(typeof v==='string'&&/^[1-9]\d*$/.test(v)))return null;
 const n=Number(v);return Number.isSafeInteger(n)&&n>0?n:null;
};
export const role=(v:unknown):v is Role=>v==='admin'||v==='buyer';
const sender=(v:unknown):v is Sender=>role(v)||v==='ai';
const stamp=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const nullableText=(v:unknown):v is string|null|undefined=>v==null||typeof v==='string';
export interface Thread{id:string;buyer_name:string;last_message_at:string;preview:string|null;last_role:Sender|null;human_until:string|null;ai_wait_until:string|null}
interface Item{id:number;quantity:number;price:number;title:string;variant_family:string|null;variant_size:string|null;variant_color:string|null}
export interface Draft{id:number;items:Item[];expires_at:string;status:'pending'|'ordered'|'expired'|'superseded';order_id:number|null}
export interface Message{id:number;sender_role:Sender;body:string;sent_at:string;order_draft:Draft|null}
export interface CallRecord{id:string;sent_at:string;duration_seconds:number|null;direction:Role;kind:'human'|'ai';outcome:Outcome}
export const outcomes={declined:'Declined',missed:'Missed call',cancelled:'Cancelled',ended:'Call ended',ai_unavailable:'No answer / AI unavailable',ai_ended:'Ended by SalesSathi AI',user_ended:'Ended by caller',timeout:'Time limit reached',disconnected:'Disconnected',connection_lost:'Connection lost'} as const;
type Outcome=keyof typeof outcomes;
const outcome=(v:unknown):v is Outcome=>typeof v==='string'&&Object.hasOwn(outcomes,v);
const dateOrNull=(v:unknown)=>stamp(v)?v:null;
export function decodeThreads(v:unknown):Thread[]{
 if(!Array.isArray(v))throw Error('Inbox unavailable');
 const seen=new Set<string>();const out:Thread[]=[];
 for(const raw of v){
  const r=row(raw);if(!r||!uuid(r.id)||seen.has(r.id)||typeof r.buyer_name!=='string'||!stamp(r.last_message_at)||!nullableText(r.preview)||!(r.last_role==null||sender(r.last_role)))continue;
  seen.add(r.id);out.push({id:r.id,buyer_name:r.buyer_name,last_message_at:r.last_message_at,preview:r.preview??null,last_role:r.last_role??null,human_until:dateOrNull(r.human_until),ai_wait_until:dateOrNull(r.ai_wait_until)});
 }
 return out;
}
function decodeDraft(raw:unknown,messageId:number):Draft|null{
 const d=row(raw);if(!d||positiveId(d.id)!==messageId||!stamp(d.expires_at)||!(d.status==='pending'||d.status==='ordered'||d.status==='expired'||d.status==='superseded')||!Array.isArray(d.items)||!d.items.length||d.items.length>3)return null;
 const items:Item[]=[],seen=new Set<number>();
 for(const item of d.items){
  const r=row(item);if(!r)return null;
  const id=positiveId(r.id);
  if(id===null||seen.has(id)||typeof r.quantity!=='number'||!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>99||typeof r.price!=='number'||!Number.isSafeInteger(r.price)||r.price<1||!nullableText(r.title)||!nullableText(r.variant_family)||!nullableText(r.variant_size)||!nullableText(r.variant_color))return null;
  seen.add(id);items.push({id,quantity:r.quantity,price:r.price,title:r.title??'',variant_family:r.variant_family??null,variant_size:r.variant_size??null,variant_color:r.variant_color??null});
 }
 const orderId=positiveId(d.order_id);if(d.status==='ordered'&&orderId===null)return null;
 return {id:messageId,items,expires_at:d.expires_at,status:d.status,order_id:orderId};
}
export function decodeMessage(raw:unknown):Message|null{
 const r=row(raw);if(!r)return null;const id=positiveId(r.id);
 if(id===null||!sender(r.sender_role)||typeof r.body!=='string'||!stamp(r.sent_at))return null;
 return {id,sender_role:r.sender_role,body:r.body,sent_at:r.sent_at,order_draft:r.sender_role==='ai'?decodeDraft(r.order_draft,id):null};
}
export function decodeHistory(raw:unknown,requested:string|null):{thread_id:string|null;messages:Message[];has_more:boolean}{
 const r=row(raw);
 if(!r||!(r.thread_id===null||uuid(r.thread_id))||!Array.isArray(r.messages)||typeof r.has_more!=='boolean'||(requested!==null&&r.thread_id!==requested)||(!r.thread_id&&r.messages.length))throw Error('Conversation unavailable');
 return {thread_id:r.thread_id,messages:r.messages.map(decodeMessage).filter((m):m is Message=>m!==null),has_more:r.has_more};
}
export function decodeSend(raw:unknown,expected:Role,requested:string|null):{thread_id:string}&Message{
 const r=row(raw),m=decodeMessage(raw);
 if(!r||!uuid(r.thread_id)||(requested!==null&&r.thread_id!==requested)||!m||m.sender_role!==expected)throw Error('Message receipt unavailable');
 return {...m,thread_id:r.thread_id};
}
export function decodeCalls(legacy:unknown,routed:unknown):CallRecord[]{
 const map=new Map<string,CallRecord>();
 function add(input:unknown,old:boolean){
  if(!Array.isArray(input))return;
  for(const raw of input){
   const r=row(raw);if(!r||!uuid(r.id)||!stamp(r.sent_at)||!outcome(r.outcome))continue;
   // The old thread-scoped voice RPC can only include buyer calls to AI.
   // Routed history has explicit direction and kind; prefer it for duplicate IDs.
   const direction=old?'buyer':r.direction,kind=old?'ai':r.kind;
   if(!role(direction)||(kind!=='human'&&kind!=='ai'))continue;
   const d=r.duration_seconds;
   map.set(r.id,{id:r.id,sent_at:r.sent_at,duration_seconds:typeof d==='number'&&Number.isInteger(d)&&d>=0&&d<=300?d:null,outcome:r.outcome,direction,kind});
  }
 }
 add(legacy,true);add(routed,false);return [...map.values()];
}
export type BodyPart={kind:'text';text:string}|{kind:'product';id:number;href:string};
export function messageParts(m:Message):BodyPart[]{
 if(m.sender_role!=='ai')return [{kind:'text',text:m.body}];
 const pattern=/https:\/\/salessathi-commerce-lab\.imtiazahmedoyon\.workers\.dev\/\?product=([1-9]\d{0,15})(?![\w&=/?#%.:-])/g;
 let i=0;const out:BodyPart[]=[];
 for(const hit of m.body.matchAll(pattern)){
  const id=positiveId(hit[1]);if(id===null)continue;
  const start=hit.index??0;if(start>i)out.push({kind:'text',text:m.body.slice(i,start)});
  out.push({kind:'product',id,href:hit[0]});i=start+hit[0].length;
 }
 if(i<m.body.length)out.push({kind:'text',text:m.body.slice(i)});
 return out;
}
export function draftPresentation(m:Message,viewer:Role,now=Date.now()){
 const d=m.sender_role==='ai'?m.order_draft:null;
 if(!d||d.id!==m.id)return null;
 if(d.status==='ordered')return {kind:'ordered' as const,orderId:d.order_id,canOpen:viewer==='buyer'};
 if(d.status==='superseded'||d.status==='expired'||(d.status==='pending'&&Date.parse(d.expires_at)<=now))return {kind:'unavailable' as const,label:d.status==='superseded'?'replaced':'expired'};
 return {kind:'pending' as const,id:d.id,canReview:viewer==='buyer'};
}
export type TimelineRow={kind:'message';row:Message}|{kind:'call';row:CallRecord};
export function timeline(messages:Message[],calls:CallRecord[]):TimelineRow[]{
 return [...messages.map(row=>({kind:'message' as const,row})),...calls.map(row=>({kind:'call' as const,row}))].sort((a,b)=>Date.parse(a.row.sent_at)-Date.parse(b.row.sent_at)||(a.kind===b.kind?String(a.row.id).localeCompare(String(b.row.id),undefined,{numeric:true}):a.kind==='call'?1:-1));
}
export function outgoing(entry:TimelineRow,viewer:Role):boolean{return entry.kind==='call'?entry.row.direction===viewer:entry.row.sender_role===viewer||(viewer==='admin'&&entry.row.sender_role==='ai')}
export const mergeMessages=(old:Message[],incoming:Message[])=>[...new Map([...old,...incoming].map(m=>[m.id,m])).values()].sort((a,b)=>a.id-b.id);
