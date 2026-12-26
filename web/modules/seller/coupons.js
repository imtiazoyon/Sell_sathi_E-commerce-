// Sample coupons: only the server can quote or apply a discount. No payment gateway.
import {state} from '../core/state.js';
import {rpc} from '../core/api.js';
import {esc,money,run,toast,requestRender} from '../core/ui.js';

const scope=()=>state.role&&state.data?.email ? state.role+':'+state.data.email : null;
const codeOf=v=>String(v||'').trim().toUpperCase();
const day=(add=0)=>new Date(Date.now()+(6+24*add)*3600000).toISOString().slice(0,10);
const normalizeLine=i=>({id:Number(i.id),quantity:Number(i.quantity),price:Number(i.price),variant_family:i.variant_family??null,variant_size:i.variant_size??null,variant_color:i.variant_color??null});
const fingerprint=lines=>JSON.stringify(lines.map(normalizeLine).sort((a,b)=>a.id-b.id));
let applied=null;
function currentLines(){
 if(state.chatOrderDraft)return state.chatOrderDraft.items.map(normalizeLine);
 return Object.entries(state.cart||{}).map(([id,quantity])=>{
  const p=state.data?.products?.find(x=>Number(x.id)===Number(id));
  if(!p||!p.active||!Number.isInteger(quantity)||quantity<1||quantity>p.stock)throw Error('Cart changed. Review your items.');
  return normalizeLine({...p,quantity});
 });
}
function quoteFor(lines,rawCode=null){
 if(!applied||state.role!=='buyer'||!scope()||scope()!==applied.scope||fingerprint(lines)!==applied.fingerprint)return null;
 if(rawCode!==null&&codeOf(rawCode)!==applied.quote.coupon_code)return null;
 return applied.quote;
}
export function checkoutCouponDiscount(lines,online=false){
 return online?0:Number(quoteFor(lines)?.discount_amount||0);
}
export function checkoutCouponMarkup(lines,online=false){
 const q=quoteFor(lines);
 return '<section id="couponControls" '+(online?'hidden':'')+' aria-label="Sample COD coupon" style="margin:12px 0"><label for="checkoutCouponCode">Coupon code (optional, demo COD)</label><div class="row" style="flex-wrap:wrap;gap:8px"><input id="checkoutCouponCode" name="coupon_entry" autocomplete="off" maxlength="20" placeholder="Enter seller coupon" value="'+esc(q?.coupon_code||'')+'"><button type="button" data-apply-coupon>Apply</button><button type="button" data-remove-coupon '+(q?'':'hidden')+'>Remove</button></div><p id="checkoutCouponMessage" class="muted" aria-live="polite">'+(q?'Applied '+esc(q.coupon_code)+'. No actual payment.':'Seller-issued coupons apply to item subtotal, not delivery.')+'</p></section>';
}
export function updateCouponSummary(form){
 if(form?.dataset.form!=='delivery-checkout')return;
 const online=form.elements.payment_method.value==='online_preview',control=form.querySelector('#couponControls');
 if(control)control.hidden=online;
 let q=null;
 if(!online){try{q=quoteFor(currentLines(),form.elements.coupon_entry?.value||'')}catch{}}
 const discount=Number(q?.discount_amount||0);
 const row=form.querySelector('#checkoutDiscountLine'),val=form.querySelector('#checkoutDiscount'),total=form.querySelector('#checkoutTotal');
 if(row)row.hidden=online||!q;
 if(val)val.textContent='−'+money(discount);
 if(total){
  const district=form.elements.district.value,fee=online?0:district?district==='Dhaka'?60:120:null;
  total.textContent=fee===null?'Select district':money(Number(total.dataset.subtotal)+fee-discount);
 }
 const message=form.querySelector('#checkoutCouponMessage'),input=form.elements.coupon_entry,remove=form.querySelector('[data-remove-coupon]');
 if(message)message.textContent=q?'Applied '+q.coupon_code+'. No actual payment.':input?.value.trim()?'Apply coupon before placing the order.':'Seller-issued coupons apply to item subtotal, not delivery.';
 if(remove)remove.hidden=!input?.value&&!(applied&&applied.scope===scope());
}
export function checkoutCouponParams(form,lines,method){
 if(method==='online_preview')return {};
 const code=codeOf(form.elements.coupon_entry?.value);
 if(!code)return {};
 const q=quoteFor(lines,code);
 if(!q)throw Error('Apply the coupon again or remove it before checkout.');
 return {coupon_code:q.coupon_code,coupon_revision:q.coupon_revision,discount_quote:q.discount_amount};
}
export function clearCheckoutCoupon(){applied=null;}
export function handleCouponInput(e){
 if(e.target.id==='checkoutCouponCode'){updateCouponSummary(e.target.form);return true;}return false;
}
function applyCheckoutCoupon(button){
 const form=button.closest('form');if(state.role!=='buyer'||form?.dataset.form!=='delivery-checkout')return;
 run(async()=>{
  if(form.elements.payment_method.value!=='cod_preview')throw Error('Coupons are for demo COD only.');
  const raw=codeOf(form.elements.coupon_entry.value),lines=currentLines(),before=scope();
  if(!/^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(raw))throw Error('Enter a valid coupon code.');
  applied=null;updateCouponSummary(form);
  try{
   const q=await rpc('account_coupon_quote',{p_code:raw,p_items:lines},true);
   if(before!==scope()||state.role!=='buyer'||!form.isConnected)return;
   const subtotal=lines.reduce((t,i)=>t+i.price*i.quantity,0);
   if(q?.coupon_code!==raw||!Number.isSafeInteger(q.coupon_revision)||q.coupon_revision<1||
    !Number.isSafeInteger(q.discount_amount)||q.discount_amount<1||q.discount_amount>subtotal||q.subtotal!==subtotal)throw Error('Coupon quote unavailable.');
   applied={scope:before,fingerprint:fingerprint(lines),quote:q};form.elements.coupon_entry.value=raw;updateCouponSummary(form);toast('Sample coupon applied.');
  }catch(e){updateCouponSummary(form);throw e;}
 });
}

// Admin coupon list/edit. Cache is scoped to the current verified admin email;
// buyer/guest screens cannot render or mutate coupon administration.
let adminCache=null,pendingSave=null;
function cache(){
 if(state.role!=='admin'||!scope())return null;
 if(!adminCache||adminCache.scope!==scope())adminCache={scope:scope(),rows:null,editing:null,error:'',loading:false};
 return adminCache;
}
export function resetCouponState(){adminCache=null;pendingSave=null;applied=null;}
export const clearCouponState=resetCouponState;
async function fetchAdmin(c){
 if(!c||c.loading)return;
 c.loading=true;c.error='';
 try{const rows=await rpc('account_coupons',{},true);if(!Array.isArray(rows))throw Error('Coupon list unavailable.');if(c===adminCache&&scope()===c.scope)c.rows=rows;}
 catch(e){if(c===adminCache&&scope()===c.scope){c.error=e.message||'Could not load coupons.';c.rows=c.rows||[];}}
 finally{c.loading=false;}
}
function input(name,label,value,attrs=''){
 return '<label>'+label+'<input name="'+name+'" value="'+esc(value??'')+'" '+attrs+'></label>';
}
export function couponAdminView(){
 const c=cache();if(!c)return '<section class="panel"><p>Seller access required.</p></section>';
 if(c.rows===null&&!c.loading){
  queueMicrotask(async()=>{if(c!==adminCache||c.loading||c.rows!==null||scope()!==c.scope)return;await fetchAdmin(c);if(c===adminCache&&scope()===c.scope&&document.querySelector('[data-form="coupon-save"]'))requestRender();});
 }
 const row=c.editing&&(c.rows||[]).find(x=>x.code===c.editing),x=row||{code:'',kind:'percent',value:10,min_subtotal:0,max_discount:null,starts_on:day(),ends_on:day(30),max_uses:20,per_buyer_limit:1,active:true,revision:0};
 const list=(c.rows||[]).map(p=>'<article class="order"><div><b>'+esc(p.code)+' · '+esc(p.kind==='percent'?p.value+'%':money(p.value))+'</b><small>'+esc(p.active?'Enabled':'Disabled')+' · '+esc(p.starts_on)+' through '+esc(p.ends_on)+' (BD time)</small><p class="muted">Minimum '+money(p.min_subtotal)+' · Cap '+(p.max_discount==null?'item subtotal':money(p.max_discount))+' · Uses '+esc(p.uses)+'/'+esc(p.max_uses)+' · Per buyer '+esc(p.per_buyer_limit)+'</p></div><button type="button" data-edit-coupon="'+esc(p.code)+'">Edit</button></article>').join('');
 return '<section class="panel"><div class="row" style="justify-content:space-between;flex-wrap:wrap"><h2>Sample COD coupons</h2><button type="button" data-refresh-coupons>Refresh coupons</button></div><p class="muted">Create one code per checkout. Item discounts never reduce demo delivery charges. Each created order uses the coupon, even after cancellation/return; no actual money, shipment or payment service.</p>'+
 (c.error?'<p class="callout">'+esc(c.error)+'</p>':'')+
 '<form class="form" data-form="coupon-save"><h3>'+(row?'Edit '+esc(row.code):'Create coupon')+'</h3>'+
 '<input type="hidden" name="revision" value="'+esc(x.revision)+'">'+
 input('code','Coupon code',x.code,'required minlength="3" maxlength="20" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,19}" '+(row?'readonly':''))+
 '<label>Discount type<select name="kind"><option value="percent" '+(x.kind==='percent'?'selected':'')+'>Percentage</option><option value="fixed" '+(x.kind==='fixed'?'selected':'')+'>Fixed BDT</option></select></label>'+
 input('value','Discount value (% or ৳)',x.value,'type="number" required min="1" max="100000000" step="1"')+
 input('min_subtotal','Minimum item subtotal (৳)',x.min_subtotal,'type="number" required min="0" max="100000000000" step="1"')+
 input('max_discount','Maximum discount (৳, optional)',x.max_discount,'type="number" min="1" max="100000000000" step="1"')+
 input('starts_on','Starts on (Bangladesh date)',x.starts_on,'required type="date"')+
 input('ends_on','Ends on (inclusive, Bangladesh date)',x.ends_on,'required type="date"')+
 input('max_uses','Total order use limit',x.max_uses,'type="number" required min="1" max="100" step="1"')+
 input('per_buyer_limit','Per-customer use limit',x.per_buyer_limit,'type="number" required min="1" max="100" step="1"')+
 '<label class="row"><input type="checkbox" style="width:auto" name="active" '+(x.active?'checked':'')+'> Coupon enabled</label>'+
 '<div class="row" style="flex-wrap:wrap"><button class="primary" type="submit" '+(c.rows===null||c.loading?'disabled':'')+'>'+(row?'Save changes':'Create sample coupon')+'</button>'+(row?'<button type="button" data-new-coupon>Cancel edit</button>':'')+'</div></form></section>'+
 '<section class="panel"><h3>Seller-issued codes</h3>'+(c.rows===null?'<p class="muted">Loading coupons…</p>':list||'<p class="muted">No coupons yet.</p>')+'</section>';
}
export function handleCouponClick(e,d){
 if(d.applyCoupon!==undefined){applyCheckoutCoupon(e.target.closest('button'));return true;}
 if(d.removeCoupon!==undefined){
  const form=e.target.closest('form');if(form?.dataset.form==='delivery-checkout'){clearCheckoutCoupon();form.elements.coupon_entry.value='';updateCouponSummary(form);}return true;
 }
 if(d.refreshCoupons!==undefined){
  const c=cache();if(c)run(async()=>{await fetchAdmin(c);requestRender();});return true;
 }
 if(d.editCoupon!==undefined||d.newCoupon!==undefined){
  const c=cache();if(c){c.editing=d.editCoupon&&(c.rows||[]).some(x=>x.code===d.editCoupon)?d.editCoupon:null;requestRender();}return true;
 }
 return false;
}
export function handleCouponSubmit(form,d){
 if(form.dataset.form!=='coupon-save')return false;
 if(state.role!=='admin'||!form.reportValidity())return true;
 run(async()=>{
  const c=cache();if(!c)throw Error('Seller access required.');
  const p={code:codeOf(d.get('code')),kind:String(d.get('kind')),value:Number(d.get('value')),min_subtotal:Number(d.get('min_subtotal')),
   max_discount:d.get('max_discount')?Number(d.get('max_discount')):null,starts_on:String(d.get('starts_on')),ends_on:String(d.get('ends_on')),
   max_uses:Number(d.get('max_uses')),per_buyer_limit:Number(d.get('per_buyer_limit')),active:d.has('active'),revision:Number(d.get('revision'))};
  const fp=JSON.stringify([c.scope,p]);if(!pendingSave||pendingSave.fp!==fp)pendingSave={fp,key:crypto.randomUUID()};
  await rpc('account_coupon_save',{p_data:p,p_key:pendingSave.key},true);
  pendingSave=null;
  if(c===adminCache&&scope()===c.scope){c.editing=null;await fetchAdmin(c);requestRender();toast('Sample coupon saved.');}
 });
 return true;
}
