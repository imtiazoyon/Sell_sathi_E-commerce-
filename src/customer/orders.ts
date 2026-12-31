import {variantLabel} from '../catalog/model';
import type {AccountRole} from './account';
type R=Record<string,unknown>;
const record=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const str=(x:unknown)=>typeof x==='string'?x:'';
const num=(x:unknown)=>typeof x==='number'||typeof x==='string'&&x.trim()!==''?Number(x):NaN;
const id=(x:unknown)=>Number.isSafeInteger(num(x))&&num(x)>0?num(x):null;
const safe=(x:unknown)=>Number.isFinite(num(x))?Math.max(0,num(x)):0;
const stages:Record<string,string>={pending:'Pending',confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled',return_requested:'Return requested',returned:'Returned',cod_recorded_preview:'COD simulation recorded',refund_recorded_preview:'Refund simulation recorded'};
export const orderLabel=(s:string)=>Object.hasOwn(stages,s)?stages[s]:s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())||'Pending';
export const orderTime=(s:string)=>{const v=new Date(s);return Number.isNaN(v.getTime())?'':v.toLocaleString('en-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})};
export const orderAmount=(o:{total:number;discount_amount:number;delivery_fee:number})=>Math.max(0,o.total-Math.min(o.total,o.discount_amount))+o.delivery_fee;
export type OrderItem={product_id:number;title:string;quantity:number;price:number;variant:string};
export type OrderEvent={event:string;at:string};
type Delivery={name:string;phone:string;street:string;area:string;district:string;postal:string;notes:string};
export type Order={id:number;status:string;fulfillment_version:0|1;fulfillment_status:string;total:number;discount_amount:number;delivery_fee:number;coupon_code:string;paid:boolean;refund_status:string;source_channel:string;buyer_name:string;tracking_number:string;courier_name:string;created_at:string;payment_method:string;delivery_address:Delivery|null;fulfillment_events:OrderEvent[];items:OrderItem[]};
export type Action='invoice'|'confirm'|'pay'|'cancel'|'pack'|'ship'|'deliver'|'receive_return'|'receive_return_damaged'|'refund_preview'|'buyer_cancel'|'request_return';
type Button={action:Action;label:string;danger?:boolean};
export const orderState=(o:Order)=>o.fulfillment_version===1?o.fulfillment_status:o.status;
export function decodeOrders(input:unknown,role:AccountRole):Order[]|null{
 if(!Array.isArray(input))return null;
 const out:Order[]=[],seen=new Set<number>();
 for(const raw of input as unknown[]){
  const o=record(raw);if(!o)return null;
  const key=id(o.id),version=o.fulfillment_version??0,state=str(o.status),phase=str(o.fulfillment_status);
  if(key===null||seen.has(key)||!(version===0||version===1)||!['pending','confirmed','cancelled'].includes(state)||version===1&&!['pending','confirmed','packed','shipped','delivered','cancelled','return_requested','returned'].includes(phase)||typeof o.paid!=='boolean'||!Array.isArray(o.items)||!Number.isFinite(num(o.total))||num(o.total)<0)return null;
  const items:OrderItem[]=[];for(const rawItem of o.items as unknown[]){const i=record(rawItem);if(!i)return null;const product_id=id(i.product_id),quantity=id(i.quantity),price=id(i.price);if(product_id===null||quantity===null||quantity>99||price===null||!str(i.title))return null;items.push({product_id,title:str(i.title),quantity,price,variant:variantLabel(i)})}
  const fulfillment_events:OrderEvent[]=[];if(Array.isArray(o.fulfillment_events))for(const evt of o.fulfillment_events as unknown[]){const e=record(evt);if(e&&str(e.event)&&str(e.at))fulfillment_events.push({event:str(e.event),at:str(e.at)})}
  const a=record(o.delivery_address);const delivery_address=a?{name:str(a.name),phone:str(a.phone),street:str(a.street),area:str(a.area),district:str(a.district),postal:str(a.postal),notes:str(a.notes)}:null;
  seen.add(key);out.push({id:key,status:state,fulfillment_version:version,fulfillment_status:phase,total:safe(o.total),discount_amount:safe(o.discount_amount),delivery_fee:safe(o.delivery_fee),coupon_code:str(o.coupon_code),paid:o.paid,refund_status:str(o.refund_status),source_channel:str(o.source_channel),buyer_name:role==='admin'?str(o.buyer_name):'',tracking_number:str(o.tracking_number),courier_name:str(o.courier_name),created_at:str(o.created_at),payment_method:str(o.payment_method),delivery_address,fulfillment_events,items});
 }
 return out;
}
export function orderActions(o:Order,role:AccountRole):Button[]{
 const out:Button[]=[{action:'invoice',label:'Download order summary'}],s=orderState(o);
 const add=(action:Action,label:string,danger=false)=>out.push({action,label,danger});
 if(o.fulfillment_version!==1){if(role==='admin'){if(s==='pending')add('confirm','Confirm');else if(s==='confirmed'&&!o.paid)add('pay','Record payment simulation');if(s!=='cancelled')add('cancel','Cancel',true)}return out}
 if(role==='admin'){
  if(s==='pending')add('confirm','Confirm');
  if(s==='confirmed')add('pack','Mark packed');
  if(s==='packed')add('ship','Record dispatch');
  if(s==='shipped')add('deliver','Mark delivered');
  if(s==='delivered'&&!o.paid)add('pay','Record COD simulation');
  if(['pending','confirmed','packed'].includes(s))add('cancel','Cancel',true);
  if(['return_requested','shipped'].includes(s)){add('receive_return','Receive return + restock');add('receive_return_damaged','Receive return (no restock)')}
  if(s==='returned'&&o.refund_status==='pending_preview')add('refund_preview','Record refund simulation');
 }else{if(['pending','confirmed'].includes(s))add('buyer_cancel','Cancel order',true);if(s==='delivered')add('request_return','Request return')}
 return out;
}
export const orderUpdates=(orders:Order[])=>orders.flatMap(o=>o.fulfillment_events.map(e=>({id:o.id,...e}))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.id-a.id).slice(0,8);
export const itemCaption=(i:OrderItem)=>i.title+(i.variant?' · '+i.variant:'')+' · SKU #'+i.product_id;
