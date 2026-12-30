import type * as D from '../customer/delivery.js';
import type {CheckoutLine} from '../catalog/shopping.js';
import type * as M from './tools.js';
import type {paintTools} from '../ui/seller-tools.js';
type Line=Omit<CheckoutLine,'title'>;
type Cache={scope:string;rows:M.CouponRow[]|null;editing:string|null;error:string;loading:boolean};
type Port=Pick<typeof D,'couponFingerprint'|'couponCode'|'decodeCouponQuote'|'previewTotal'>&Pick<typeof M,'decodeCoupons'|'couponSave'|'couponReceipt'>&{state:{role:'buyer'|'admin'|null;data:{email?:unknown};page:string;adminTab:string};session:()=>{access_token:string;recovery?:boolean}|null;generation:()=>number;subject:(v:unknown)=>string|null;currentCheckoutLines:()=>CheckoutLine[];rpc:(name:string,args:unknown,auth:boolean,retry:boolean,guard:()=>boolean)=>Promise<unknown>;money:(v:number)=>string;run:(fn:()=>Promise<unknown>)=>unknown;toast:(s:string)=>void;requestRender:()=>void;sellerScope:()=>string|null;paintTools:typeof paintTools};
export function createCoupons(p:Port){
const {state,subject,currentCheckoutLines,couponFingerprint,couponCode,decodeCouponQuote,previewTotal,rpc,money,run,toast,requestRender,sellerScope,decodeCoupons,couponSave,couponReceipt,paintTools}=p;
const field=(form:HTMLFormElement,name:string)=>{const node=form.elements.namedItem(name);return node instanceof HTMLInputElement||node instanceof HTMLSelectElement||node instanceof RadioNodeList?node:null};
const scope=()=>{const session=p.session();return session&&!session.recovery&&state.role&&state.data?.email ? JSON.stringify([p.generation(),subject(session.access_token),state.role,state.data.email]) : null};
const codeOf=couponCode;
const normalizeLine=(i:CheckoutLine):Line=>({id:Number(i.id),quantity:Number(i.quantity),price:Number(i.price),variant_family:i.variant_family??null,variant_size:i.variant_size??null,variant_color:i.variant_color??null});
const fingerprint=couponFingerprint;
let applied:{scope:string;fingerprint:string;quote:D.CouponQuote}|null=null;
const currentLines=()=>currentCheckoutLines().map(normalizeLine);
function quoteFor(lines:Line[],rawCode:unknown=null){
 if(!applied||state.role!=='buyer'||!scope()||scope()!==applied.scope||fingerprint(lines)!==applied.fingerprint)return null;
 if(rawCode!==null&&codeOf(rawCode)!==applied.quote.coupon_code)return null;
 return applied.quote;
}
function checkoutCouponDiscount(lines:Line[],online=false){
 return online?0:Number(quoteFor(lines)?.discount_amount||0);
}
function checkoutCouponCode(lines:Line[]){return quoteFor(lines)?.coupon_code||'';}
function updateCouponSummary(form:HTMLFormElement|null){
 if(form?.dataset.form!=='delivery-checkout')return;
 const online=field(form,'payment_method')?.value==='online_preview',control=form.querySelector<HTMLElement>('#couponControls');
 if(control)control.hidden=online;
 let q:D.CouponQuote|null=null;
 if(!online){try{q=quoteFor(currentLines(),field(form,'coupon_entry')?.value||'')}catch{}}
 const discount=Number(q?.discount_amount||0);
 const row=form.querySelector<HTMLElement>('#checkoutDiscountLine'),val=form.querySelector('#checkoutDiscount'),total=form.querySelector<HTMLElement>('#checkoutTotal');
 if(row)row.hidden=online||!q;
 if(val)val.textContent='−'+money(discount);
 if(total){
  const district=field(form,'district')?.value,{fee,total:due}=previewTotal(Number(total.dataset.subtotal),discount,district,online);
  total.textContent=fee===null?'Select district':money(due??0);
 }
 const message=form.querySelector('#checkoutCouponMessage'),input=field(form,'coupon_entry'),remove=form.querySelector<HTMLElement>('[data-remove-coupon]');
 if(message)message.textContent=q?'Applied '+q.coupon_code+'. No actual payment.':input?.value.trim()?'Apply coupon before placing the order.':'Seller-issued coupons apply to item subtotal, not delivery.';
 if(remove)remove.hidden=!input?.value&&!(applied&&applied.scope===scope());
}
function checkoutCouponParams(form:HTMLFormElement,lines:Line[],method:unknown){
 if(method==='online_preview')return {};
 const code=codeOf(field(form,'coupon_entry')?.value);
 if(!code)return {};
 const q=quoteFor(lines,code);
 if(!q)throw Error('Apply the coupon again or remove it before checkout.');
 return {coupon_code:q.coupon_code,coupon_revision:q.coupon_revision,discount_quote:q.discount_amount};
}
function clearCheckoutCoupon(){applied=null;}
function handleCouponInput(e:Event){
 if(e.target instanceof HTMLInputElement&&e.target.id==='checkoutCouponCode'){updateCouponSummary(e.target.form);return true;}return false;
}
function applyCheckoutCoupon(button:Element|null){
 const form=button?.closest<HTMLFormElement>('form');if(state.role!=='buyer'||form?.dataset.form!=='delivery-checkout')return;
 run(async()=>{
  if(field(form,'payment_method')?.value!=='cod_preview')throw Error('Coupons are for demo COD only.');
  const raw=codeOf(field(form,'coupon_entry')?.value),lines=currentLines(),before=scope(),selection=fingerprint(lines);
  if(!/^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(raw))throw Error('Enter a valid coupon code.');
  applied=null;updateCouponSummary(form);
  const guard=()=>{try{return !!before&&before===scope()&&state.role==='buyer'&&state.page==='checkout'&&form.isConnected&&field(form,'payment_method')?.value==='cod_preview'&&codeOf(field(form,'coupon_entry')?.value)===raw&&fingerprint(currentLines())===selection;}catch{return false;}};
  try{
   const result=await rpc('account_coupon_quote',{p_code:raw,p_items:lines},true,false,guard);
   if(!guard())return;
   const q=decodeCouponQuote(result,raw,lines.reduce((t,i)=>t+i.price*i.quantity,0));
   if(!before)return;applied={scope:before,fingerprint:selection,quote:q};const input=field(form,'coupon_entry');if(input)input.value=raw;updateCouponSummary(form);toast('Sample coupon applied.');
  }catch(e){if(guard()){updateCouponSummary(form);throw e;}}
 });
}

// Admin coupon list/edit. The buyer quote path above is unchanged.
let adminCache:Cache|null=null,pendingSave:{fp:string;key:string}|null=null;
const onCoupons=()=>state.page==='admin'&&state.adminTab==='coupons';
function cache(){
 const scope=sellerScope();if(!scope)return null;
 if(!adminCache||adminCache.scope!==scope)adminCache={scope,rows:null,editing:null,error:'',loading:false};
 return adminCache;
}
function resetCouponState(){adminCache=null;pendingSave=null;applied=null;}
const clearCouponState=resetCouponState;
const current=(c:Cache)=>c===adminCache&&sellerScope()===c.scope;
async function fetchAdmin(c:Cache|null){
 if(!c||c.loading)return;
 c.loading=true;c.error='';
 const guard=()=>current(c);
 try{
  const raw=await rpc('account_coupons',{},true,false,guard),rows=decodeCoupons(raw);
  if(!rows)throw Error('Coupon list unavailable.');
  if(guard())c.rows=rows;
 }catch(e){if(guard()){c.error=(e instanceof Error?e.message:'')||'Could not load coupons.';c.rows=null;}}
 finally{c.loading=false;}
}
function couponAdminView(host:HTMLElement){
 const c=cache();if(!c){paintTools(host,{kind:'denied'});return;}
 if(c.rows===null&&!c.loading&&!c.error){
  queueMicrotask(async()=>{if(!current(c)||c.loading||c.rows!==null||!onCoupons())return;await fetchAdmin(c);if(current(c)&&onCoupons())requestRender();});
 }
 const row=c.editing?(c.rows||[]).find(x=>x.code===c.editing):null;
 paintTools(host,{kind:'coupons',view:{rows:c.rows,editing:row||null,loading:c.loading,error:c.error}});
}
function handleCouponClick(e:Event,d:DOMStringMap){
 if(d.applyCoupon!==undefined){applyCheckoutCoupon(e.target instanceof Element?e.target.closest('button'):null);return true;}
 if(d.removeCoupon!==undefined){
  const form=e.target instanceof Element?e.target.closest<HTMLFormElement>('form'):null;if(form?.dataset.form==='delivery-checkout'){clearCheckoutCoupon();const input=field(form,'coupon_entry');if(input)input.value='';updateCouponSummary(form);}return true;
 }
 if(d.refreshCoupons!==undefined){
  const c=onCoupons()?cache():null;if(c)run(async()=>{await fetchAdmin(c);if(current(c)&&onCoupons())requestRender();});return true;
 }
 if(d.editCoupon!==undefined||d.newCoupon!==undefined){
  const c=onCoupons()?cache():null;if(c){c.editing=d.editCoupon&&(c.rows||[]).some(x=>x.code===d.editCoupon)?d.editCoupon:null;requestRender();}return true;
 }
 return false;
}
function handleCouponSubmit(form:HTMLFormElement,d:FormData){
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

return {checkoutCouponDiscount,checkoutCouponCode,updateCouponSummary,checkoutCouponParams,clearCheckoutCoupon,handleCouponInput,resetCouponState,clearCouponState,couponAdminView,handleCouponClick,handleCouponSubmit};
}
