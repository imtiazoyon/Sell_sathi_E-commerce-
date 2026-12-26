import {confirmChatOrder,clearChatOrder} from '../inbox/chat-order.js';
import {savedAddressPicker} from './saved-addresses.js';
import {state,persist} from '../core/state.js';
import {product} from '../storefront/products.js';
import {esc,money,toast,requestRender,run} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {cfg} from '../seller/settings.js';
import {checkoutCouponMarkup, checkoutCouponDiscount, checkoutCouponParams, clearCheckoutCoupon, updateCouponSummary} from '../seller/coupons.js';

const districts='Bagerhat,Bandarban,Barguna,Barishal,Bhola,Bogura,Brahmanbaria,Chandpur,Chattogram,Chuadanga,Cox’s Bazar,Cumilla,Dhaka,Dinajpur,Faridpur,Feni,Gaibandha,Gazipur,Gopalganj,Habiganj,Jamalpur,Jashore,Jhalokati,Jhenaidah,Joypurhat,Khagrachhari,Khulna,Kishoreganj,Kurigram,Kushtia,Lakshmipur,Lalmonirhat,Madaripur,Magura,Manikganj,Meherpur,Moulvibazar,Munshiganj,Mymensingh,Naogaon,Narail,Narayanganj,Narsingdi,Natore,Netrokona,Nilphamari,Noakhali,Pabna,Panchagarh,Patuakhali,Pirojpur,Rajbari,Rajshahi,Rangamati,Rangpur,Satkhira,Shariatpur,Sherpur,Sirajganj,Sunamganj,Sylhet,Tangail,Thakurgaon,Chapainawabganj'.split(',').sort();
const values=()=>state.checkoutDraft||{};
// Demo quote only. Server recomputes and rejects altered quotes.
const deliveryFee=d=>d?d==='Dhaka'?60:120:null;
const field=(name,label,opts='')=>'<label>'+label+'<input name="'+name+'" '+opts+' value="'+esc(values()[name]||'')+'"></label>';
const items=()=>state.chatOrderDraft?state.chatOrderDraft.items.map(i=>({...i})):Object.entries(state.cart).map(([id,quantity])=>{
 const p=product(id);if(!p||!p.active||quantity>p.stock||!Number.isInteger(quantity)||quantity<1)throw Error('Cart changed. Review your items.');
 return {id:+id,quantity,price:p.price,title:p.title,variant_family:p.variant_family??null,variant_size:p.variant_size??null,variant_color:p.variant_color??null};
});
export function checkoutView(){
 const chatDraft=state.chatOrderDraft;
 if(chatDraft&&!(Date.parse(chatDraft.expires_at)>Date.now()))return '<section class="panel"><h2>Order draft expired</h2><p>Ask AI for a fresh quote. No order created.</p><button data-nav="chat">Back to Inbox</button></section>';
 let lines;try{lines=items()}catch(e){return '<section class="panel"><h2>'+esc(e.message)+'</h2><button data-nav="cart">Back to cart</button></section>'}
 if(!lines.length)return '<section class="panel"><h2>Your cart is empty</h2><button data-nav="store">Continue shopping</button></section>';
 const total=lines.reduce((s,i)=>s+i.price*i.quantity,0),online=!chatDraft&&values().payment_method==='online_preview',fee=online?0:deliveryFee(values().district),discount=checkoutCouponDiscount(lines,online);
 return '<div class="checkout-heading"><button class="secondary" data-nav="'+(chatDraft?'chat':'cart')+'">← Back to '+(chatDraft?'Inbox':'cart')+'</button><h1>'+(chatDraft?'Review AI order':'Checkout')+'</h1><p class="muted">'+(chatDraft?'AI drafted these items. Verify delivery and total; only your confirmation creates the order. Other cart items are not included. ':'')+'Preview only • No money charged or delivery arranged. Use sample details.</p></div><form class="checkout-layout" data-form="delivery-checkout"><section class="panel checkout-fields"><h2>1. Delivery address</h2>'+savedAddressPicker()+'<div class="checkout-grid">'+
 field('name','Recipient name','autocomplete="name" required minlength="2" maxlength="100"')+
 field('phone','Mobile number','type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="01XXXXXXXXX" required pattern="01[3-9][0-9]{8}" maxlength="11"')+
 '<label>District<select name="district" required><option value="">Select district</option>'+districts.map(d=>'<option '+(values().district===d?'selected':'')+'>'+esc(d)+'</option>').join('')+'</select></label>'+
 field('area','Upazila / Thana / Area','required minlength="2" maxlength="100"')+
 '<label class="checkout-wide">House, road, village or full address<textarea name="street" required minlength="5" maxlength="250" rows="3">'+esc(values().street||'')+'</textarea></label>'+
 field('postal','Postal code (optional)','inputmode="numeric" pattern="[0-9]{4}" maxlength="4"')+
 field('notes','Delivery instructions (optional)','maxlength="200"')+
 '</div><h2>2. Payment method</h2>'+(chatDraft?'<input type="hidden" name="payment_method" value="cod_preview"><p>Sample cash on delivery only</p>':'<label class="checkout-radio"><input type="radio" name="payment_method" value="cod_preview" required '+(values().payment_method!=='online_preview'?'checked':'')+'> Cash on delivery <small>Preview only</small></label><label class="checkout-radio"><input type="radio" name="payment_method" value="online_preview" required '+(values().payment_method==='online_preview'?'checked':'')+'> Online payment simulation <small>No gateway connection</small></label><div class="checkout-simulation" id="checkoutSimulation" '+(values().payment_method==='online_preview'?'':'hidden')+'><label>Simulate payment result<select name="simulation_result"><option value="approved">Approved (simulation)</option><option value="declined">Declined (simulation)</option><option value="cancelled">Cancelled (simulation)</option></select></label><small>No payment credentials or money are used.</small></div>')+'</section>'+
 '<aside class="panel checkout-summary"><h2>3. Order summary</h2>'+lines.map(i=>'<div class="checkout-line"><span>'+esc(i.title)+(i.variant_family?'<small class="muted"> · '+esc([i.variant_size,i.variant_color].filter(Boolean).join(' / '))+'</small>':'')+' × '+i.quantity+'</span><b>'+money(i.price*i.quantity)+'</b></div>').join('')+
 checkoutCouponMarkup(lines,online)+'<div class="checkout-line"><span>Item subtotal</span><b>'+money(total)+'</b></div><div class="checkout-line" id="checkoutDiscountLine" '+(discount?'':'hidden')+'><span>Sample coupon discount</span><b id="checkoutDiscount">−'+money(discount)+'</b></div><div class="checkout-line"><span>Demo delivery fee</span><span id="checkoutFee">'+(fee===null?'Select district':money(fee))+'</span></div><div class="checkout-line checkout-total"><b>Preview total</b><b id="checkoutTotal" data-subtotal="'+total+'">'+(fee===null?'Select district':money(total+fee-discount))+'</b></div><small class="muted">Illustrative rates: Dhaka district ৳60; other districts ৳120. Online simulation excludes delivery fee. No money or shipment.</small><label class="checkout-radio"><input name="preview_ack" type="checkbox" required> I understand this creates a preview order only. No payment or shipment.</label><a href="./policies.html" target="_blank" rel="noopener noreferrer">Demo terms, privacy & return policy</a><button class="primary checkout-place" type="submit" '+(cfg().maintenance?'disabled':'')+'>'+(chatDraft?'Confirm sample COD order':'Place preview order')+'</button></aside></form>';
}
export function handleCheckoutSubmit(form,data){
 if(form.dataset.form!=='delivery-checkout')return false;
 if(!form.reportValidity())return true;
 const chatDraft=state.chatOrderDraft;
 const f=Object.fromEntries(data),d={name:f.name.trim(),phone:f.phone.trim(),district:f.district,area:f.area.trim(),street:f.street.trim(),postal:f.postal.trim(),notes:f.notes.trim()};
 state.checkoutDraft={...d,payment_method:f.payment_method};
 if(f.payment_method==='online_preview'&&f.simulation_result!=='approved'){toast('Simulated payment '+(f.simulation_result==='declined'?'declined':'cancelled')+'. No order was created. Try again.');return true;}
 run(async()=>{
  if(state.role!=='buyer'||cfg().maintenance)throw Error('Checkout unavailable.');
  const lines=items().map(({title,...line})=>line);
  if(!lines.length)throw Error('Cart is empty.');
  const coupon=checkoutCouponParams(form,lines,f.payment_method);
  const res=chatDraft?await confirmChatOrder(chatDraft,{...coupon,delivery_address:d,delivery_fee_quote:deliveryFee(d.district),preview_ack:data.has('preview_ack')}):
    await mutate('checkout',{...coupon,items:lines,delivery_address:d,payment_method:f.payment_method,simulation_result:f.payment_method==='online_preview'?'approved':null,preview_ack:data.has('preview_ack'),...(f.payment_method==='cod_preview'?{fulfillment_version:1,delivery_fee_quote:deliveryFee(d.district)}:{})});
  clearCheckoutCoupon();
  if(chatDraft){clearChatOrder();state.page='chat';}
  else{state.cart={};state.checkoutDraft=null;persist();state.page='account';}
  toast('Preview order #'+res.order_id+' created. No money charged.');
  try{await refresh()}catch{toast('Order created. Refresh to view it.')}
  requestRender();
 });
 return true;
}

export function handleCheckoutChange(e){
 const form=e.target.form;if(form?.dataset.form!=='delivery-checkout'||!['payment_method','district'].includes(e.target.name))return;
 const online=form.elements.payment_method.value==='online_preview';
 const box=document.getElementById('checkoutSimulation');if(box)box.hidden=!online;
 const fee=online?0:deliveryFee(form.elements.district.value),feeEl=document.getElementById('checkoutFee'),totalEl=document.getElementById('checkoutTotal');
 if(feeEl&&totalEl){feeEl.textContent=fee===null?'Select district':money(fee);}
 updateCouponSummary(form);
}
