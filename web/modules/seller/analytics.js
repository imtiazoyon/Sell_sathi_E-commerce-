// Pure analytics derived from the authorized Market snapshot, never from customer identity.
// Payment date is the recorded event date, not the order-created date.
const toBn=new Intl.NumberFormat('en-BD',{maximumFractionDigits:0});
const taka=n=>'৳'+toBn.format(n);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0;
const dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'});
function dateKey(input){const d=new Date(input);if(!input||Number.isNaN(d.getTime()))return null;const p=Object.fromEntries(dayFmt.formatToParts(d).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
const daysFor=(days,now)=>{const key=dateKey(now);if(!key)throw Error('Invalid analytics date');const base=new Date(key+'T00:00:00Z').getTime();return Array.from({length:days},(_,i)=>new Date(base-(days-i-1)*86400000).toISOString().slice(0,10));};
const eventTime=(o,name)=>Array.isArray(o.fulfillment_events)?o.fulfillment_events.find(e=>e.event===name)?.at:null;
const status=o=>o.fulfillment_version===1?o.fulfillment_status:o.status;
export const itemNet=o=>Math.max(0,safe(o.total)-Math.min(safe(o.total),safe(o.discount_amount)));
export const amountDue=o=>itemNet(o)+safe(o.delivery_fee);
export function buildAnalytics(snapshot={},days=30,now=new Date()){
 if(![7,30,90].includes(days))days=30;
 const keys=daysFor(days,now),series=new Map(keys.map(key=>[key,{date:key,orders:0,merchandise:0,collected:0,refund:0}]));
 const orders=Array.isArray(snapshot.orders)?snapshot.orders:[],audit=Array.isArray(snapshot.audit)?snapshot.audit:[];
 const bySku=new Map();let orderCount=0,cancelled=0,returned=0,delivered=0,pending=0,datedPaid=0,undatedPaid=0,undatedNet=0,discounts=0,gross=0,net=0,delivery=0,collected=0,refunds=0,refundPending=0;
 for(const o of orders){
  const state=status(o), created=series.get(dateKey(o.created_at));
  if(created){created.orders++;orderCount++;if(state==='cancelled')cancelled++;if(state==='returned')returned++;if(state==='delivered')delivered++;if(state==='pending')pending++;}
  if(o.refund_status==='pending_preview')refundPending+=amountDue(o);
  const refund=series.get(dateKey(eventTime(o,'refund_recorded_preview')));
  if(o.refund_status==='refunded_preview'&&refund){refund.refund+=amountDue(o);refunds+=amountDue(o);}
  // Only still-paid, confirmed/delivered orders count in net recorded sales; refunded/returned are not revenue.
  if(o.paid!==true||o.status!=='confirmed'||['cancelled','returned'].includes(state))continue;
  const payTime=eventTime(o,'cod_recorded_preview')||audit.find(a=>a.kind==='pay'&&String(a.result?.order_id)===String(o.id))?.created_at;
  if(!dateKey(payTime)){undatedPaid++;undatedNet+=itemNet(o);continue;}
  const paid=series.get(dateKey(payTime));if(!paid)continue;
  const subtotal=safe(o.total),discount=Math.min(subtotal,safe(o.discount_amount)),merch=itemNet(o),fee=safe(o.delivery_fee);
  datedPaid++;gross+=subtotal;discounts+=discount;net+=merch;delivery+=fee;collected+=merch+fee;paid.merchandise+=merch;paid.collected+=merch+fee;
  for(const i of Array.isArray(o.items)?o.items:[]){
   const id=Number(i.product_id);if(!Number.isSafeInteger(id)||id<1)continue;
   const row=bySku.get(id)||{id,title:String(i.title??'Product'),units:0,gross:0};
   row.units+=safe(i.quantity);row.gross+=safe(i.price)*safe(i.quantity);bySku.set(id,row);
  }
 }
 const top=[...bySku.values()].sort((a,b)=>b.units-a.units||b.gross-a.gross||a.id-b.id).slice(0,8);
 const low=(Array.isArray(snapshot.products)?snapshot.products:[]).filter(p=>p.active===true&&safe(p.stock)<=5).map(p=>({id:p.id,title:String(p.title??'Product'),stock:safe(p.stock),sold:bySku.get(Number(p.id))?.units||0})).sort((a,b)=>a.stock-b.stock||b.sold-a.sold||Number(a.id)-Number(b.id)).slice(0,12);
 return {days,from:keys[0],to:keys.at(-1),series:[...series.values()],orderCount,cancelled,returned,delivered,pending,datedPaid,undatedPaid,undatedNet,gross,discounts,net,delivery,collected,refunds,refundPending,avg:datedPaid?Math.round(net/datedPaid):0,top,low};
}
let selectedDays=30;
export function analyticsView(snapshot,days=selectedDays){
 const a=buildAnalytics(snapshot,days),scale=Math.max(1,...a.series.map(d=>d.merchandise));
 const metrics=[['Orders created',a.orderCount],['Delivered (of orders created)',a.delivered],['Cancelled / returned',a.cancelled+' / '+a.returned],['Dated paid orders',a.datedPaid],['Gross merchandise',taka(a.gross)],['Coupon discounts',taka(a.discounts)],['Net merchandise sales',taka(a.net)],['Delivery fees recorded',taka(a.delivery)],['Demo COD/payment total',taka(a.collected)],['Avg net paid order',taka(a.avg)],['Refunds recorded',taka(a.refunds)],['All pending demo refunds',taka(a.refundPending)]];
 const cards=metrics.map(([l,v])=>'<div class="analytics-card"><small>'+esc(l)+'</small><strong>'+esc(v)+'</strong></div>').join('');
 const bars=a.series.map(d=>'<div class="analytics-bar" title="'+esc(d.date+' · '+taka(d.merchandise)+' net')+'"><span style="height:'+Math.round(d.merchandise/scale*100)+'%"></span></div>').join('');
 const table='<details class="analytics-data"><summary>Daily data</summary><div class="analytics-scroll"><table><thead><tr><th>Date (Dhaka)</th><th>Orders created</th><th>Net sales</th><th>Recorded total</th><th>Refunds</th></tr></thead><tbody>'+a.series.slice().reverse().map(d=>'<tr><td>'+esc(d.date)+'</td><td>'+d.orders+'</td><td>'+taka(d.merchandise)+'</td><td>'+taka(d.collected)+'</td><td>'+taka(d.refund)+'</td></tr>').join('')+'</tbody></table></div></details>';
 const top=a.top.length?'<div class="analytics-scroll"><table><thead><tr><th>SKU / product</th><th>Paid units</th><th>Gross item value</th></tr></thead><tbody>'+a.top.map(p=>'<tr><td>#'+p.id+' · '+esc(p.title)+'</td><td>'+p.units+'</td><td>'+taka(p.gross)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">No dated, paid product sales in this period.</p>';
 const low=a.low.length?'<div class="analytics-scroll"><table><thead><tr><th>SKU / product</th><th>Stock now</th><th>Recorded paid units</th></tr></thead><tbody>'+a.low.map(p=>'<tr><td>#'+esc(p.id)+' · '+esc(p.title)+'</td><td>'+p.stock+'</td><td>'+p.sold+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted">No active item with 5 or fewer units.</p>';
 return '<section class="panel analytics-panel"><div class="analytics-head"><div><h2>Market analytics</h2><p class="muted">Preview statistics • Asia/Dhaka • '+a.from+' to '+a.to+'</p></div><div class="analytics-period" aria-label="Date range">'+[7,30,90].map(n=>'<button type="button" data-analytics-days="'+n+'" aria-pressed="'+(n===a.days)+'" class="'+(n===a.days?'primary':'')+'">'+n+' days</button>').join('')+'</div></div><div class="analytics-grid">'+cards+'</div>'+(a.undatedPaid?'<p class="analytics-note">'+a.undatedPaid+' legacy paid order(s), '+taka(a.undatedNet)+' net value, have no known payment date. Excluded from dated sales.</p>':'')+'<h3>Daily net merchandise sales</h3><p class="muted">Recorded payment date; excludes cancelled and returned orders. Shipping and refunds reported separately.</p><div class="analytics-chart" role="img" aria-label="Daily net sales bar chart; use Daily data for exact values">'+bars+'</div><div class="analytics-axis"><small>'+a.from+'</small><small>'+a.to+'</small></div>'+table+'<h3>Top paid SKUs</h3><p class="muted">Gross item value before order-wide coupon. Based on dated paid orders.</p>'+top+'<h3>Low stock now</h3><p class="muted">Current stock and paid units in the selected period. Not a demand forecast.</p>'+low+'</section>';
}
export function handleAnalyticsClick(d,render){const days=Number(d.analyticsDays);if(![7,30,90].includes(days))return false;selectedDays=days;render();return true;}
export function resetAnalytics(){selectedDays=30;}
