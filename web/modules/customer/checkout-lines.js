import {state} from '../core/state.js';

// One selection source for the checkout summary, coupon quotes and server submit.
export function currentCheckoutLines(){
 if(state.chatOrderDraft)return state.chatOrderDraft.items.map(i=>({...i}));
 const quick=state.quickBuy;
 const entries=quick?[[quick.id,quick.quantity]]:Object.entries(state.cart||{});
 return entries.map(([id,quantity])=>{
  const p=state.data.products.find(x=>Number(x.id)===Number(id));
  if(!p||!p.active||!Number.isInteger(quantity)||quantity<1||quantity>Math.min(p.stock,99))throw Error('Cart changed. Review your items.');
  if(quick&&p.price!==quick.price)throw Error('Product price changed. Open the product and review again.');
  return {id:Number(id),quantity,price:p.price,title:p.title,variant_family:p.variant_family??null,variant_size:p.variant_size??null,variant_color:p.variant_color??null};
 });
}
