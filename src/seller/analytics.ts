// Preview analytics, not a demand forecast. Payment date is recorded event
// date in Asia/Dhaka, not order-created date; returned orders are excluded.
type R=Record<string,unknown>;
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const rows=(v:unknown):R[]=>Array.isArray(v)?(v as unknown[]).map(rec).filter((x):x is R=>!!x):[];
const str=(v:unknown):string=>typeof v==='string'?v:'';
const num=(v:unknown):number=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const safe=(v:unknown)=>Number.isFinite(num(v))?Math.max(0,num(v)):0;
const dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'});
function dateKey(input:unknown):string|null{if(!input||!(typeof input==='string'||typeof input==='number'||input instanceof Date))return null;const d=new Date(input);if(Number.isNaN(d.getTime()))return null;const p=Object.fromEntries(dayFmt.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
const daysFor=(days:number,now:unknown)=>{const key=dateKey(now);if(!key)throw Error('Invalid analytics date');const base=new Date(key+'T00:00:00Z').getTime();return Array.from({length:days},(_,i)=>new Date(base-(days-i-1)*86400000).toISOString().slice(0,10))};
const eventTime=(o:R,name:string)=>rows(o.fulfillment_events).find(e=>e.event===name)?.at;
const status=(o:R)=>o.fulfillment_version===1?str(o.fulfillment_status):str(o.status);
export const itemNet=(input:unknown)=>{const o=rec(input);return Math.max(0,safe(o?.total)-Math.min(safe(o?.total),safe(o?.discount_amount)))};
export const amountDue=(input:unknown)=>itemNet(input)+safe(rec(input)?.delivery_fee);
export function buildAnalytics(snapshot:unknown={},days=30,now:unknown=new Date()){
 if(![7,30,90].includes(days))days=30;
 const data=rec(snapshot)||{},keys=daysFor(days,now),series=new Map(keys.map(key=>[key,{date:key,orders:0,merchandise:0,collected:0,refund:0}]));
 const orders=rows(data.orders),audit=rows(data.audit),products=rows(data.products);
 const bySku=new Map<number,{id:number;title:string;units:number;gross:number}>();
 let orderCount=0,cancelled=0,returned=0,delivered=0,pending=0,datedPaid=0,undatedPaid=0,undatedNet=0,discounts=0,gross=0,net=0,delivery=0,collected=0,refunds=0,refundPending=0,invalidRows=0;
 for(const o of orders){
  const state=status(o),createdKey=dateKey(o.created_at),created=createdKey?series.get(createdKey):undefined;
  if(!['pending','confirmed','packed','shipped','delivered','cancelled','return_requested','returned'].includes(state)||!Number.isFinite(num(o.total))||num(o.total)<0){invalidRows++;continue}
  if(created){created.orders++;orderCount++;if(state==='cancelled')cancelled++;if(state==='returned')returned++;if(state==='delivered')delivered++;if(state==='pending')pending++}
  if(o.refund_status==='pending_preview')refundPending+=amountDue(o);
  const refundDate=dateKey(eventTime(o,'refund_recorded_preview')),refund=refundDate?series.get(refundDate):undefined;
  if(o.refund_status==='refunded_preview'&&refund){refund.refund+=amountDue(o);refunds+=amountDue(o)}
  if(o.paid!==true||o.status!=='confirmed'||['cancelled','returned'].includes(state))continue;
  const payTime=eventTime(o,'cod_recorded_preview')||audit.find(a=>a.kind==='pay'&&String(rec(a.result)?.order_id)===String(o.id))?.created_at;
  const paidKey=dateKey(payTime);
  if(!paidKey){undatedPaid++;undatedNet+=itemNet(o);continue}
  const paid=series.get(paidKey);if(!paid)continue;
  const subtotal=safe(o.total),discount=Math.min(subtotal,safe(o.discount_amount)),merch=itemNet(o),fee=safe(o.delivery_fee);
  datedPaid++;gross+=subtotal;discounts+=discount;net+=merch;delivery+=fee;collected+=merch+fee;paid.merchandise+=merch;paid.collected+=merch+fee;
  for(const i of rows(o.items)){const id=num(i.product_id),qty=num(i.quantity),price=num(i.price);if(!Number.isSafeInteger(id)||id<1||!Number.isFinite(qty)||qty<0||!Number.isFinite(price)||price<0){invalidRows++;continue}const row=bySku.get(id)||{id,title:str(i.title)||'Product',units:0,gross:0};row.units+=qty;row.gross+=price*qty;bySku.set(id,row)}
 }
 const top=[...bySku.values()].sort((a,b)=>b.units-a.units||b.gross-a.gross||a.id-b.id).slice(0,8);
 const low=products.filter(p=>p.active===true&&Number.isFinite(num(p.stock))&&num(p.stock)>=0&&num(p.stock)<=5&&Number.isSafeInteger(num(p.id))&&num(p.id)>0).map(p=>({id:num(p.id),title:str(p.title)||'Product',stock:safe(p.stock),sold:bySku.get(num(p.id))?.units||0})).sort((a,b)=>a.stock-b.stock||b.sold-a.sold||a.id-b.id).slice(0,12);
 return {days,from:keys[0],to:keys[keys.length-1],series:[...series.values()],orderCount,cancelled,returned,delivered,pending,datedPaid,undatedPaid,undatedNet,gross,discounts,net,delivery,collected,refunds,refundPending,avg:datedPaid?Math.round(net/datedPaid):0,top,low,invalidRows};
}
export type Analytics=ReturnType<typeof buildAnalytics>;
