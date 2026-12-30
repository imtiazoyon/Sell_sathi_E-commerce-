import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {CheckoutLines} from './catalog';
import {type CheckoutLine} from '../catalog/shopping';
import {districts,type Address,type CheckoutDraft,type SavedAddress,previewTotal} from '../customer/delivery';
export {districts,addressFields,deliveryFee,addressDraft,validateAddress,readAddressForm,addressLabel,decodeSavedAddresses,addressChange,addressReceipt,formDraft,captureCheckout,checkoutSubmission,couponCode,couponFingerprint,decodeCouponQuote,previewTotal,orderReceipt} from '../customer/delivery';
const money=(n:number)=>'৳'+n.toLocaleString('en-BD');
function AddressFields({values,editor=false}:{values:Address;editor?:boolean}){
 const a=values;
 return <><label>Recipient name<input name="name" autoComplete={editor?'off':'name'} required minLength={2} maxLength={100} defaultValue={a.name}/></label>
 <label>Mobile number<input name="phone" type="tel" inputMode="numeric" autoComplete={editor?'off':'tel-national'} placeholder="01XXXXXXXXX" required pattern="01[3-9][0-9]{8}" maxLength={11} defaultValue={a.phone}/></label>
 <label>District<select name="district" required defaultValue={a.district}><option value="">Select district</option>{districts.map(d=><option key={d} value={d}>{d}</option>)}</select></label>
 <label>Upazila / Thana / Area<input name="area" required minLength={2} maxLength={100} autoComplete={editor?'off':undefined} defaultValue={a.area}/></label>
 <label className="checkout-wide">House, road, village or full address<textarea name="street" required minLength={5} maxLength={250} rows={3} defaultValue={a.street}/></label>
 <label>Postal code (optional)<input name="postal" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete={editor?'off':undefined} defaultValue={a.postal}/></label>
 <label>Delivery instructions (optional)<input name="notes" maxLength={200} autoComplete={editor?'off':undefined} defaultValue={a.notes}/></label></>
}
type Editor={id:string;revision:number;values:Address&{label:string}};
type AddressView={loaded:boolean;failed:boolean;records:SavedAddress[];editor:Editor|null;capture:(form:HTMLFormElement)=>void};
const Retry=()=> <button type="button" className="secondary" data-address-retry>Retry</button>;
function AddressPanel({view:v}:{view:AddressView}){
 return <section className="panel" data-saved-address-panel><h2>Saved sample addresses</h2><p className="muted">Keep up to five fictional delivery addresses. They are private to your buyer account. Use only sample details.</p><div data-saved-address-content aria-live="polite">
 {!v.loaded?(v.failed?<>Could not load addresses. <Retry/></>:'Loading sample addresses…'):<>{v.records.length?<div className="saved-address-list">{v.records.map(a=><div className="saved-address-card" key={a.id}><div><b>{a.label}</b><p>{a.address.name} · {a.address.phone}</p><p>{a.address.street}, {a.address.area}, {a.address.district}{a.address.postal?' '+a.address.postal:''}</p>{a.address.notes&&<p className="muted"><small>{a.address.notes}</small></p>}</div><div className="row"><button type="button" data-address-edit={a.id}>Edit</button><button type="button" className="danger" data-address-delete={a.id}>Delete</button></div></div>)}</div>:<p className="muted">No addresses saved yet.</p>}
 {v.editor?<form key={v.editor.id+':'+v.editor.revision} className="form saved-address-editor" data-form="saved-address-change" onInput={e=>v.capture(e.currentTarget)} onChange={e=>v.capture(e.currentTarget)}><h3>{v.editor.revision?'Edit sample address':'Add sample address'}</h3><p className="muted"><small>This stores fictional details for reuse. No payment or actual delivery.</small></p><div className="checkout-grid"><label>Address label<input name="label" required maxLength={40} autoComplete="off" placeholder="Demo home" defaultValue={v.editor.values.label}/></label><AddressFields editor values={v.editor.values}/></div><div className="row"><button type="submit" className="primary">Save sample address</button><button type="button" data-address-cancel>Cancel</button></div></form>:v.records.length<5?<button type="button" className="primary" data-address-new>Add sample address</button>:<p className="muted">Five sample addresses saved. Delete one before adding another.</p>}</>}
 </div></section>
}
function AddressPicker({view:v}:{view:AddressView}){
 return <section className="saved-address-picker" data-saved-address-picker><p><b>Choose a saved sample address</b></p><div data-saved-address-options aria-live="polite">{!v.loaded?(v.failed?<>Could not load saved addresses; enter details manually. <Retry/></>:'Loading sample addresses…'):v.records.length?<div className="saved-address-list">{v.records.map(a=><button key={a.id} type="button" className="secondary saved-address-option" data-address-use={a.id}>Use {a.label} · {a.address.district} / {a.address.area}</button>)}</div>:<small className="muted">No saved sample addresses. You can enter details manually.</small>}</div><p className="muted"><small>Optional. Nothing is selected automatically. Manage saved addresses in My account.</small></p></section>
}
let addressRoot:Root|null=null,addressHost:HTMLElement|null=null;
export function unmountAddressView(){if(addressRoot){addressRoot.unmount();addressRoot=null;addressHost=null}}
export function mountAddressView(host:HTMLElement,mode:'picker'|'panel',view:AddressView){
 if(!addressRoot||host!==addressHost){unmountAddressView();addressRoot=createRoot(host);addressHost=host}
 const root=addressRoot;flushSync(()=>root.render(mode==='panel'?<AddressPanel view={view}/>:<AddressPicker view={view}/>))
}
type CheckoutView={kind:'expired'|'error'|'empty';message?:string}|{kind:'checkout';mode:'cart'|'quick'|'ai';lines:CheckoutLine[];values:CheckoutDraft;couponCode:string;discount:number;maintenance:boolean;buyer:boolean};
function Coupon({online,code}:{online:boolean;code:string}){
 return <section id="couponControls" hidden={online} aria-label="Sample COD coupon" style={{margin:'12px 0'}}><label htmlFor="checkoutCouponCode">Coupon code (optional, demo COD)</label><div className="row" style={{flexWrap:'wrap',gap:8}}><input id="checkoutCouponCode" name="coupon_entry" autoComplete="off" maxLength={20} placeholder="Enter seller coupon" defaultValue={code}/><button type="button" data-apply-coupon>Apply</button><button type="button" data-remove-coupon hidden={!code}>Remove</button></div><p id="checkoutCouponMessage" className="muted" aria-live="polite">{code?'Applied '+code+'. No actual payment.':'Seller-issued coupons apply to item subtotal, not delivery.'}</p></section>
}
function Checkout({v}:{v:CheckoutView}){
 if(v.kind==='expired')return <section className="panel"><h2>Order draft expired</h2><p>Ask AI for a fresh quote. No order created.</p><button data-nav="chat">Back to Inbox</button></section>
 if(v.kind==='error')return <section className="panel"><h2>{v.message}</h2><button data-nav="cart">Back to cart</button></section>
 if(v.kind==='empty')return <section className="panel"><h2>Your cart is empty</h2><button data-nav="store">Continue shopping</button></section>
 if(v.kind!=='checkout')return null;
 const ai=v.mode==='ai',quick=v.mode==='quick',online=!ai&&v.values.payment_method==='online_preview',total=v.lines.reduce((n,l)=>n+l.price*l.quantity,0),{fee,total:due}=previewTotal(total,v.discount,v.values.district,online);
 return <><div className="checkout-heading"><button className="secondary" data-nav={ai?'chat':quick?'store':'cart'}>← Back to {ai?'Inbox':quick?'store':'cart'}</button><h1>{ai?'Review AI order':quick?'Buy Now · Checkout':'Checkout'}</h1><p className="muted">{ai?'AI drafted these items. Verify delivery and total; only your confirmation creates the order. Other cart items are not included. ':quick?'Only the selected product is included. Your cart is unchanged. ':''}Preview only • No money charged or delivery arranged. Use sample details.</p></div>
 <form className="checkout-layout" data-form="delivery-checkout"><section className="panel checkout-fields"><h2>1. Delivery address</h2>{v.buyer&&<div data-saved-address-picker-host/>}<div className="checkout-grid"><AddressFields values={v.values}/></div><h2>2. Payment method</h2>
 {ai?<><input type="hidden" name="payment_method" value="cod_preview"/><p>Sample cash on delivery only</p></>:<><label className="checkout-radio"><input type="radio" name="payment_method" value="cod_preview" required defaultChecked={!online}/> Cash on delivery <small>Preview only</small></label><label className="checkout-radio"><input type="radio" name="payment_method" value="online_preview" required defaultChecked={online}/> Online payment simulation <small>No gateway connection</small></label><div className="checkout-simulation" id="checkoutSimulation" hidden={!online}><label>Simulate payment result<select name="simulation_result" defaultValue={v.values.simulation_result}><option value="approved">Approved (simulation)</option><option value="declined">Declined (simulation)</option><option value="cancelled">Cancelled (simulation)</option></select></label><small>No payment credentials or money are used.</small></div></>}
 </section><aside className="panel checkout-summary"><h2>3. Order summary</h2><div data-react-checkout-lines><CheckoutLines lines={v.lines}/></div><Coupon online={online} code={v.couponCode}/><div className="checkout-line"><span>Item subtotal</span><b>{money(total)}</b></div><div className="checkout-line" id="checkoutDiscountLine" hidden={!v.discount}><span>Sample coupon discount</span><b id="checkoutDiscount">−{money(v.discount)}</b></div><div className="checkout-line"><span>Demo delivery fee</span><span id="checkoutFee">{fee===null?'Select district':money(fee)}</span></div><div className="checkout-line checkout-total"><b>Preview total</b><b id="checkoutTotal" data-subtotal={total}>{due===null?'Select district':money(due)}</b></div><small className="muted">Illustrative rates: Dhaka district ৳60; other districts ৳120. Online simulation excludes delivery fee. No money or shipment.</small><label className="checkout-radio"><input name="preview_ack" type="checkbox" required/> I understand this creates a preview order only. No payment or shipment.</label><a href="./policies.html" target="_blank" rel="noopener noreferrer">Demo terms, privacy &amp; return policy</a><button className="primary checkout-place" type="submit" disabled={v.maintenance}>{ai?'Confirm sample COD order':'Place preview order'}</button></aside></form></>
}
let checkoutRoot:Root|null=null,checkoutHost:HTMLElement|null=null;
export function unmountCheckoutPage(){if(checkoutRoot){checkoutRoot.unmount();checkoutRoot=null;checkoutHost=null}}
export function paintCheckout(host:HTMLElement,v:CheckoutView,identity:string){
 if(checkoutRoot&&checkoutHost!==host)unmountCheckoutPage();
 if(!checkoutRoot){checkoutRoot=createRoot(host);checkoutHost=host}
 const root=checkoutRoot;flushSync(()=>root.render(<Checkout key={identity} v={v}/>))
}
