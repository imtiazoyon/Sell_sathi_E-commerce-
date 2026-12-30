import {state} from '../core/state.js';
import {rpc} from '../core/api.js';
import {requestRender,toast} from '../core/ui.js';
import {clearCheckoutCoupon} from '../seller/coupons.js';

let draftPending=null;
export function clearChatOrder(){
 if(state.chatOrderDraft){state.chatOrderDraft=null;state.checkoutDraft=null;clearCheckoutCoupon();draftPending=null;}
}
export function startChatOrder(d){
 if(state.role!=='buyer'||!Number.isSafeInteger(Number(d?.id))||d.status!=='pending'||!(Date.parse(d.expires_at)>Date.now())||!Array.isArray(d.items)||!d.items.length||d.items.length>3){
  toast('This order draft is no longer available. Ask AI again.');return;
 }
 if(d.items.some(i=>!Number.isSafeInteger(Number(i.id))||Number(i.id)<1||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>99||!Number.isInteger(i.price)||i.price<1)){
  toast('Invalid order draft. Ask AI for a new quote.');return;
 }
 clearChatOrder();state.quickBuy=null;state.chatOrderDraft={id:Number(d.id),expires_at:d.expires_at,items:d.items.map(i=>({...i}))};
 state.checkoutDraft=null;clearCheckoutCoupon();draftPending=null;
 state.page='checkout';requestRender();window.scrollTo(0,0);
}
export async function confirmChatOrder(d,form,guard=null,validateReceipt=null){
 if(state.role!=='buyer'||!d||state.chatOrderDraft!==d||(guard&&!guard()))throw Error('Order draft is unavailable.');
 // Reuse attempt key after a network error; database also enforces one order per draft.
 const finger=JSON.stringify(['chat-order',d.id,form]);
 if(draftPending?.finger!==finger)draftPending={finger,key:crypto.randomUUID()};
 const result=await rpc('market_chat_order_confirm',{p_draft:d.id,p_form:form,p_key:draftPending.key},true,false,guard);
 if(validateReceipt)validateReceipt(result);
 draftPending=null;return result;
}
