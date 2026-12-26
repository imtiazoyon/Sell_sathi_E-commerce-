import {variantLabel} from '../storefront/variants.js';
import {amountDue} from './analytics.js';
import {state} from '../core/state.js';
import {esc,money,pretty,run,toast} from '../core/ui.js';
import {doAction} from '../core/api.js';

const stages={pending:'Pending',confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled',return_requested:'Return requested',returned:'Returned',cod_recorded_preview:'COD collection recorded (demo)',refund_recorded_preview:'Refund recorded (demo)'};
const label=s=>stages[s]||pretty(s||'Pending');
const phase=o=>o.fulfillment_version===1;
const current=o=>phase(o)?o.fulfillment_status:o.status;
const asTime=s=>{const v=new Date(s);return Number.isNaN(v.getTime())?'':v.toLocaleString('en-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'});};
const amount=amountDue;
const itemTitle=i=>esc(i.title)+(variantLabel(i)?' · '+esc(variantLabel(i)):'')+' · SKU #'+esc(i.product_id);
const button=(o,a,t,danger=false)=>'<button type="button" data-order="'+esc(o.id)+'" data-action="'+a+'"'+(danger?' class="danger"':'')+'>'+t+'</button>';
function deliveryDetails(o){
 const a=o.delivery_address;if(!a)return '';
 return '<details class="order-delivery"><summary>Delivery details · '+(o.payment_method==='online_preview'?'Online payment simulation':'Cash on delivery preview')+'</summary><p>'+esc(a.name)+' · '+esc(a.phone)+'</p><p>'+esc([a.street,a.area,a.district,a.postal].filter(Boolean).join(', '))+'</p>'+(a.notes?'<p>Notes: '+esc(a.notes)+'</p>':'')+'<small>No shipment or real payment.</small></details>';
}
function timeline(o){
 const events=Array.isArray(o.fulfillment_events)?o.fulfillment_events:[];
 if(!events.length)return '';
 const running=['pending','confirmed','packed','shipped','delivered'];
 const end=running.indexOf(current(o));
 const track=end>=0?'<ol class="fulfillment-steps" aria-label="Order tracking">'+running.map((s,i)=>'<li class="'+(i<=end?'done':'')+'"'+(i===end?' aria-current="step"':'')+'>'+esc(label(s))+'</li>').join('')+'</ol>':'';
 return track+'<details class="order-delivery order-history"><summary>Order updates ('+events.length+')</summary><ol>'+events.map(e=>'<li><strong>'+esc(label(e.event))+'</strong> <time>'+esc(asTime(e.at))+'</time></li>').join('')+'</ol></details>';
}
function updates(orders,admin){
 const entries=orders.flatMap(o=>(Array.isArray(o.fulfillment_events)?o.fulfillment_events:[]).map(e=>({id:o.id,...e}))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||Number(b.id)-Number(a.id)).slice(0,8);
 if(!entries.length)return '';
 const attention=admin?orders.filter(o=>phase(o)&&['pending','return_requested'].includes(current(o))).length:0;
 return '<section class="order-updates"><div class="order-updates-head"><h3>Order updates</h3>'+(admin?'<span class="pill">'+attention+' need action</span>':'')+'</div><p class="muted">Updates appear here while viewing orders. No SMS, email or push is sent.</p><ul>'+entries.map(e=>'<li><span>Order #'+esc(e.id)+' · '+esc(label(e.event))+'</span><time>'+esc(asTime(e.at))+'</time></li>').join('')+'</ul></section>';
}
function actions(o,admin){
 const s=current(o);let out=button(o,'invoice','Download demo invoice');
 if(!phase(o)){
  if(admin){if(o.status==='pending')out+=button(o,'confirm','Confirm');else if(o.status==='confirmed'&&!o.paid)out+=button(o,'pay','Record preview payment');if(o.status!=='cancelled')out+=button(o,'cancel','Cancel',true);}
  return out;
 }
 if(admin){
  if(s==='pending')out+=button(o,'confirm','Confirm');
  if(s==='confirmed')out+=button(o,'pack','Mark packed');
  if(s==='packed')out+=button(o,'ship','Dispatch demo courier');
  if(s==='shipped')out+=button(o,'deliver','Mark delivered');
  if(s==='delivered'&&!o.paid)out+=button(o,'pay','Record COD (demo)');
  if(['pending','confirmed','packed'].includes(s))out+=button(o,'cancel','Cancel',true);
  if(['return_requested','shipped'].includes(s))out+=button(o,'receive_return','Receive return + restock')+button(o,'receive_return_damaged','Receive return (no restock)');
  if(s==='returned'&&o.refund_status==='pending_preview')out+=button(o,'refund_preview','Record demo refund');
 }else{
  if(['pending','confirmed'].includes(s))out+=button(o,'buyer_cancel','Cancel order',true);
  if(s==='delivered')out+=button(o,'request_return','Request return');
 }
 return out;
}
export function orderList(admin=false){
 const orders=state.data.orders||[];
 if(!orders.length)return '<p class="muted">No orders yet.</p>';
 return updates(orders,admin)+orders.map(o=>{
  const s=current(o);
  const fee=phase(o)?'<p>Subtotal '+money(o.total)+(Number(o.discount_amount)>0?' · Coupon '+esc(o.coupon_code)+' −'+money(o.discount_amount):'')+' · Demo delivery '+money(o.delivery_fee)+'</p>':'';
  const refund=o.refund_status==='pending_preview'?' · Demo refund pending':o.refund_status==='refunded_preview'?' · Demo refund recorded':'';
  return '<article class="order fulfillment-order"><div><b>Order #'+esc(o.id)+'</b> <span class="pill '+(['confirmed','delivered'].includes(s)?'success':'')+'">'+esc(phase(o)?label(s):s)+'</span>'+(o.source_channel==='chat_ai'?'<small class="pill">AI-assisted order</small>':'')+
  (admin&&o.buyer_name?'<p class="muted">Buyer: '+esc(o.buyer_name)+'</p>':'')+'<p class="muted">'+(o.items||[]).map(i=>itemTitle(i)+' × '+esc(i.quantity)).join(', ')+'</p>'+fee+
  '<p><strong>'+money(amount(o))+'</strong> · '+(o.paid?'Payment recorded (preview)':'Not paid')+esc(refund)+'</p>'+
  (o.tracking_number?'<p class="order-track"><strong>Demo tracking:</strong> '+esc(o.tracking_number)+' · '+esc(o.courier_name)+'</p>':'')+deliveryDetails(o)+timeline(o)+'</div><div class="row order-actions">'+actions(o,admin)+'</div></article>';
 }).join('');
}
// Export only the selected, authorized snapshot order (no other customers' data).
export function invoiceMarkup(o){
 const ref='SS-DEMO-'+o.id,items=(o.items||[]).map(i=>'<tr><td>'+itemTitle(i)+'</td><td>'+esc(i.quantity)+'</td><td>'+money(i.price)+'</td><td>'+money(Number(i.quantity)*Number(i.price))+'</td></tr>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SalesSathi demo invoice '+esc(ref)+'</title><style>body{font:16px system-ui,sans-serif;max-width:720px;margin:40px auto;padding:20px;color:#123a31}table{border-collapse:collapse;width:100%}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}aside{background:#f2f6f3;padding:16px;margin:16px 0}h1{font-size:24px}@media print{body{margin:0;padding:0}}</style></head><body><h1>SalesSathi Market · Demo invoice'+(o.paid?' / receipt':'')+'</h1><p><b>'+esc(ref)+'</b> · Order #'+esc(o.id)+' · '+esc(asTime(o.created_at))+'</p><aside>Preview document only. Not a tax invoice. No real payment or shipment. Use your browser print command to save PDF.</aside><p>Order: '+esc(label(current(o)))+'<br>Payment: '+(o.paid?'Recorded (demo)':'Not paid')+'<br>Refund: '+esc(o.refund_status||'none')+'</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+items+'</tbody></table><p>Item subtotal: '+money(o.total)+(Number(o.discount_amount)>0?'<br>Demo coupon '+esc(o.coupon_code)+': −'+money(o.discount_amount):'')+'<br>Demo delivery fee: '+money(o.delivery_fee||0)+'<br><strong>Demo total: '+money(amount(o))+'</strong>'+(o.paid?'<br>Demo collection recorded: '+money(amount(o)):'')+(o.refund_status==='refunded_preview'?'<br>Demo refund recorded: '+money(amount(o)):'')+'</p>'+(o.tracking_number?'<p>Demo tracking: '+esc(o.tracking_number)+'</p>':'')+'</body></html>';
}
function downloadInvoice(o){
 const url=URL.createObjectURL(new Blob([invoiceMarkup(o)],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='SalesSathi-demo-invoice-'+o.id+'.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function handleOrdersClick(e,d){
 if(!d.order)return false;
 const o=(state.data.orders||[]).find(v=>String(v.id)===String(d.order));if(!o)return true;
 if(d.action==='invoice'){downloadInvoice(o);toast('Demo invoice downloaded. Open it to print or save as PDF.');return true;}
 const valid=['confirm','cancel','pay','pack','ship','deliver','buyer_cancel','request_return','receive_return','receive_return_damaged','refund_preview'];
 if(!valid.includes(d.action))return true;
 const a=d.action==='receive_return_damaged'?'receive_return':d.action;
 if(confirm(pretty(d.action.replace(/_/g,'-'))+' preview order #'+o.id+'? No real money or delivery.')){
  run(()=>doAction(a,{order_id:o.id,...(a==='receive_return'?{restock:d.action==='receive_return'}:{})}));
 }
 return true;
}
