// Typed client-side sample delivery model. SQL remains authoritative.
import type {CheckoutLine} from '../catalog/shopping';
export const districts=Object.freeze('Bagerhat,Bandarban,Barguna,Barishal,Bhola,Bogura,Brahmanbaria,Chandpur,Chattogram,Chuadanga,Cox’s Bazar,Cumilla,Dhaka,Dinajpur,Faridpur,Feni,Gaibandha,Gazipur,Gopalganj,Habiganj,Jamalpur,Jashore,Jhalokati,Jhenaidah,Joypurhat,Khagrachhari,Khulna,Kishoreganj,Kurigram,Kushtia,Lakshmipur,Lalmonirhat,Madaripur,Magura,Manikganj,Meherpur,Moulvibazar,Munshiganj,Mymensingh,Naogaon,Narail,Narayanganj,Narsingdi,Natore,Netrokona,Nilphamari,Noakhali,Pabna,Panchagarh,Patuakhali,Pirojpur,Rajbari,Rajshahi,Rangamati,Rangpur,Satkhira,Shariatpur,Sherpur,Sirajganj,Sunamganj,Sylhet,Tangail,Thakurgaon,Chapainawabganj'.split(',').sort());
export const addressFields=['name','phone','district','area','street','postal','notes'] as const;
export type Address=Record<typeof addressFields[number],string>;
export type PaymentMethod='cod_preview'|'online_preview';
type Simulation='approved'|'declined'|'cancelled';
type UnknownRecord=Record<string,unknown>;
const record=(v:unknown):UnknownRecord|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as UnknownRecord:null;
const string=(v:unknown)=>typeof v==='string'?v:'';
const len=(v:string)=>Array.from(v).length;
const bounded=(v:string,min:number,max:number)=>len(v)>=min&&len(v)<=max;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const integer=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function deliveryFee(d:unknown):number|null {
 return typeof d==='string'&&districts.includes(d)?(d==='Dhaka'?60:120):null;
}
export function addressDraft(raw:unknown):Address{
 const o=record(raw);
 return Object.fromEntries(addressFields.map(k=>[k,string(o?.[k])])) as Address;
}
export function validateAddress(raw:unknown):Address{
 const original=record(raw);if(!original||addressFields.some(k=>typeof original[k]!=='string'&&!(original[k]==null&&(k==='postal'||k==='notes'))))throw Error('Invalid sample delivery address.');
 const a=Object.fromEntries(addressFields.map(k=>[k,string(original[k]).trim()])) as Address;
 if(!bounded(a.name,2,100)||!/^01[3-9][0-9]{8}$/.test(a.phone)||deliveryFee(a.district)===null||
    !bounded(a.area,2,100)||!bounded(a.street,5,250)||!/^([0-9]{4})?$/.test(a.postal)||len(a.notes)>200)throw Error('Invalid recipient, Bangladesh mobile number, or sample delivery address.');
 return a;
}
export function readAddressForm(data:FormData):Address{
 return addressDraft(Object.fromEntries(addressFields.map(k=>[k,data.get(k)])));
}
export function addressLabel(v:unknown):string{
 const s=string(v).trim();if(!bounded(s,1,40)||/[\x00-\x1f\x7f]/.test(s))throw Error('Enter a label of 1–40 characters.');return s;
}
export type SavedAddress={id:string;label:string;address:Address;revision:number};
export function decodeSavedAddresses(raw:unknown):SavedAddress[]{
 if(!Array.isArray(raw)||raw.length>5)throw Error('Invalid address response');
 const seen=new Set<string>();
 return raw.map(v=>{
  const o=record(v);if(!o||!uuid(o.id)||seen.has(o.id)||typeof o.label!=='string'||!integer(o.revision,1,2147483647))throw Error('Invalid address response');
  seen.add(o.id);return {id:o.id,label:addressLabel(o.label),revision:o.revision,address:validateAddress(o.address)};
 });
}
export type AddressAction='create'|'update'|'delete';
export function addressChange(action:unknown,id:unknown,revision:unknown,label:unknown,address:unknown){
 if((action!=='create'&&action!=='update'&&action!=='delete')||!uuid(id)||!integer(revision,action==='create'?0:1,2147483646)||(action==='create'&&revision!==0))throw Error('Invalid address request.');
 return {p_action:action,p_id:id,p_revision:revision,p_label:action==='delete'?null:addressLabel(label),p_address:action==='delete'?null:validateAddress(address)};
}
export function addressReceipt(raw:unknown,request:ReturnType<typeof addressChange>):boolean{
 const o=record(raw);
 return !!o&&o.id===request.p_id&&(request.p_action==='delete'?o.deleted===true:o.revision===request.p_revision+1);
}
export type CheckoutDraft=Address&{payment_method:PaymentMethod;simulation_result:Simulation};
export function formDraft(raw:unknown,ai=false):CheckoutDraft{
 const o=record(raw),payment:PaymentMethod=!ai&&o?.payment_method==='online_preview'?'online_preview':'cod_preview';
 const result=o?.simulation_result;
 return {...addressDraft(o),payment_method:payment,simulation_result:result==='declined'||result==='cancelled'?result:'approved'};
}
export function captureCheckout(form:HTMLFormElement,ai:boolean):CheckoutDraft{
 const data=new FormData(form);return formDraft({...readAddressForm(data),payment_method:data.get('payment_method'),simulation_result:data.get('simulation_result')},ai);
}
export function checkoutSubmission(data:FormData,ai:boolean){
 const raw={...Object.fromEntries(addressFields.map(k=>[k,data.get(k)])),payment_method:data.get('payment_method'),simulation_result:data.get('simulation_result')};
 if(raw.payment_method!=='cod_preview'&&raw.payment_method!=='online_preview')throw Error('Choose a sample payment method.');
 if(ai&&raw.payment_method!=='cod_preview')throw Error('AI order drafts support sample COD only.');
 if(data.get('preview_ack')!=='on')throw Error('Confirm that this is a preview order only.');
 const method=raw.payment_method;
 const simulation=raw.simulation_result;
 if(method==='online_preview'&&simulation!=='approved'&&simulation!=='declined'&&simulation!=='cancelled')throw Error('Choose a simulated payment result.');
 return {address:validateAddress(raw),method,simulation:method==='online_preview'?simulation as Simulation:null,previewAck:true as const};
}
export type CouponQuote={coupon_code:string;coupon_revision:number;discount_amount:number;subtotal:number};
export function couponCode(v:unknown):string{return string(v).trim().toUpperCase()}
export function couponFingerprint(lines:Omit<CheckoutLine,'title'>[]):string{
 return JSON.stringify(lines.map(i=>({id:i.id,quantity:i.quantity,price:i.price,variant_family:i.variant_family??null,variant_size:i.variant_size??null,variant_color:i.variant_color??null})).sort((a,b)=>a.id-b.id));
}
export function decodeCouponQuote(raw:unknown,code:string,subtotal:number):CouponQuote{
 const o=record(raw);
 if(!o||o.coupon_code!==code||!integer(o.coupon_revision,1)||!integer(o.discount_amount,1,subtotal)||o.subtotal!==subtotal)throw Error('Coupon quote unavailable.');
 return {coupon_code:code,coupon_revision:o.coupon_revision,discount_amount:o.discount_amount,subtotal};
}
export function previewTotal(subtotal:number,discount:number,district:unknown,online:boolean){
 const fee=online?0:deliveryFee(district);
 if(!integer(subtotal,0)||!integer(discount,0,subtotal))throw Error('Invalid preview quote.');
 const total=fee===null?null:subtotal+fee-(online?0:discount);
 if(total!==null&&!integer(total,0))throw Error('Invalid preview quote.');
 return {fee,total};
}
export function orderReceipt(raw:unknown):number{
 const o=record(raw),n=typeof o?.order_id==='string'&&/^[1-9]\d*$/.test(o.order_id)?Number(o.order_id):o?.order_id;
 if(!integer(n,1))throw Error('Order receipt unavailable. Refresh your orders before retrying.');
 return n;
}
