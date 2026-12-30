// Sample coupons: only the server can quote or apply a discount. No payment gateway.
import {currentCheckoutLines} from '../customer/checkout-lines.js';
import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {couponFingerprint,couponCode,decodeCouponQuote,previewTotal} from '../customer/typed/checkout-react.js';
import {rpc} from '../core/api.js';
import {money,run,toast,requestRender} from '../core/ui.js';

const scope=()=>session&&!session.recovery&&state.role&&state.data?.email ? JSON.stringify([accountGeneration,subject(session.access_token),state.role,state.data.email]) : null;
const codeOf=couponCode;
const normalizeLine=i=>({id:Number(i.id),quantity:Number(i.quantity),price:Number(i.price),variant_family:i.variant_family??null,variant_size:i.variant_size??null,variant_color:i.variant_color??null});
const fingerprint=couponFingerprint;
let applied=null;
const currentLines=()=>currentCheckoutLines().map(normalizeLine);
function quoteFor(lines,rawCode=null){
 if(!applied||state.role!=='buyer'||!scope()||scope()!==applied.scope||fingerprint(lines)!==applied.fingerprint)return null;
 if(rawCode!==null&&codeOf(rawCode)!==applied.quote.coupon_code)return null;
 return applied.quote;
}
export function checkoutCouponDiscount(lines,online=false){
 return online?0:Number(quoteFor(lines)?.discount_amount||0);
}
export function checkoutCouponCode(lines){return quoteFor(lines)?.coupon_code||'';}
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
  const district=form.elements.district.value,{fee,total:due}=previewTotal(Number(total.dataset.subtotal),discount,district,online);
  total.textContent=fee===null?'Select district':money(due);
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
  const raw=codeOf(form.elements.coupon_entry.value),lines=currentLines(),before=scope(),selection=fingerprint(lines);
  if(!/^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(raw))throw Error('Enter a valid coupon code.');
  applied=null;updateCouponSummary(form);
  const guard=()=>{try{return !!before&&before===scope()&&state.role==='buyer'&&state.page==='checkout'&&form.isConnected&&form.elements.payment_method.value==='cod_preview'&&codeOf(form.elements.coupon_entry.value)===raw&&fingerprint(currentLines())===selection;}catch{return false;}};
  try{
   const result=await rpc('account_coupon_quote',{p_code:raw,p_items:lines},true,false,guard);
   if(!guard())return;
   const q=decodeCouponQuote(result,raw,lines.reduce((t,i)=>t+i.price*i.quantity,0));
   applied={scope:before,fingerprint:selection,quote:q};form.elements.coupon_entry.value=raw;updateCouponSummary(form);toast('Sample coupon applied.');
  }catch(e){if(guard()){updateCouponSummary(form);throw e;}}
 });
}

// Admin coupon list/edit. The buyer quote path above is unchanged.
import {sellerScope} from './scope.js';
import {decodeCoupons,couponSave,couponReceipt,paintTools} from './typed/seller-tools-react.js';
let adminCache=null,pendingSave=null;
const onCoupons=()=>state.page==='admin'&&state.adminTab==='coupons';
function cache(){
 const scope=sellerScope();if(!scope)return null;
 if(!adminCache||adminCache.scope!==scope)adminCache={scope,rows:null,editing:null,error:'',loading:false};
 return adminCache;
}
export function resetCouponState(){adminCache=null;pendingSave=null;applied=null;}
export const clearCouponState=resetCouponState;
const current=c=>c===adminCache&&sellerScope()===c.scope;
async function fetchAdmin(c){
 if(!c||c.loading)return;
 c.loading=true;c.error='';
 const guard=()=>current(c);
 try{
  const raw=await rpc('account_coupons',{},true,false,guard),rows=decodeCoupons(raw);
  if(!rows)throw Error('Coupon list unavailable.');
  if(guard())c.rows=rows;
 }catch(e){if(guard()){c.error=e.message||'Could not load coupons.';c.rows=null;}}
 finally{c.loading=false;}
}
export function couponAdminView(host){
 const c=cache();if(!c){paintTools(host,{kind:'denied'});return;}
 if(c.rows===null&&!c.loading&&!c.error){
  queueMicrotask(async()=>{if(!current(c)||c.loading||c.rows!==null||!onCoupons())return;await fetchAdmin(c);if(current(c)&&onCoupons())requestRender();});
 }
 const row=c.editing?(c.rows||[]).find(x=>x.code===c.editing):null;
 paintTools(host,{kind:'coupons',view:{rows:c.rows,editing:row||null,loading:c.loading,error:c.error}});
}
export function handleCouponClick(e,d){
 if(d.applyCoupon!==undefined){applyCheckoutCoupon(e.target.closest('button'));return true;}
 if(d.removeCoupon!==undefined){
  const form=e.target.closest('form');if(form?.dataset.form==='delivery-checkout'){clearCheckoutCoupon();form.elements.coupon_entry.value='';updateCouponSummary(form);}return true;
 }
 if(d.refreshCoupons!==undefined){
  const c=onCoupons()?cache():null;if(c)run(async()=>{await fetchAdmin(c);if(current(c)&&onCoupons())requestRender();});return true;
 }
 if(d.editCoupon!==undefined||d.newCoupon!==undefined){
  const c=onCoupons()?cache():null;if(c){c.editing=d.editCoupon&&(c.rows||[]).some(x=>x.code===d.editCoupon)?d.editCoupon:null;requestRender();}return true;
 }
 return false;
}
export function handleCouponSubmit(form,d){
 if(form.dataset.form!=='coupon-save')return false;
 if(!onCoupons()||!sellerScope()||!form.reportValidity())return true;
 const c=cache();if(!c||!c.rows||c.loading)return true;
 const row=c.editing?c.rows.find(x=>x.code===c.editing):null;
 if(c.editing&&!row)return true;
 run(async()=>{
  const guard=()=>current(c);
  if(!guard()||!onCoupons()||!form.isConnected)throw Error('Account or view changed.');
  const p=couponSave(d,row||null);
  const fp=JSON.stringify([c.scope,p]);if(!pendingSave||pendingSave.fp!==fp)pendingSave={fp,key:crypto.randomUUID()};
  const result=await rpc('account_coupon_save',{p_data:p,p_key:pendingSave.key},true,false,guard);
  if(!guard())return;
  if(!couponReceipt(result,p))throw Error('Invalid coupon receipt. Refresh and verify.');
  pendingSave=null;c.editing=null;await fetchAdmin(c);
  if(guard()&&onCoupons()){requestRender();toast('Sample coupon saved.');}
 });
 return true;
}
