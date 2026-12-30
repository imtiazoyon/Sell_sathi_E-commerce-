import {clearCheckoutCoupon} from '../seller/coupons.js';
import {clearChatOrder} from '../inbox/chat-order.js';
import { state, persist } from '../core/state.js';
import { exactProduct,canChoose,quantityOf,cartCount } from '../storefront/shopping-model.js';
import {mountCart,unmountCart} from '../storefront/typed/catalog-react.js';
import { toast, $, closeModal, requestRender,app } from '../core/ui.js';
import { cfg } from '../seller/settings.js';
// Compatibility router bridge; React owns the cart view and the existing
// delegated event handlers still own authorized local cart state.
export {unmountCart};
export function cartView(){mountCart(app,{products:state.data.products,cart:state.cart,maintenance:cfg().maintenance});}
export function addToCart(id, qty = 1) {
  if (state.role !== 'buyer') {
    toast('Please log in as user to shop.');
    return false;
  }
  const p = exactProduct(state.data.products,id);
  qty=quantityOf(qty);
  if (!canChoose(p,qty,state.cart[id]||0)) {
    toast('Choose a valid quantity within available stock.');
    return false;
  }
  state.cart[id] = (state.cart[id] || 0) + qty;
  persist();
  $('cartCount').textContent = cartCount(state.cart);
  toast('Added to cart');
  return true;
}

export function clearQuickBuy(){
  if(state.quickBuy){state.quickBuy=null;state.checkoutDraft=null;clearCheckoutCoupon();}
}

function detailFeedback(text){
  const status=document.querySelector('[data-product-status]');
  if(status)status.textContent=text;
}

export function handleCartClick(e, d) {
  if (d.add) {
    addToCart(+d.add);
    return true;
  }
  if (d.addDetail) {
    if(addToCart(+d.addDetail, +$('detailQty').value))closeModal();
    else detailFeedback('Choose a valid quantity within available stock, including items already in your cart.');

    return true;
  }
  if (d.buyDetail) {
    const p=exactProduct(state.data.products,d.buyDetail),qty=quantityOf($('detailQty')?.value);
    if(state.role!=='buyer'||!canChoose(p,qty)||cfg().maintenance){
      detailFeedback('Checkout unavailable. Check quantity and available stock.');return true;
    }
    clearChatOrder();clearQuickBuy();clearCheckoutCoupon();
    state.quickBuy={id:p.id,quantity:qty,price:p.price};
    state.checkoutDraft=null;closeModal(true);state.page='checkout';requestRender();window.scrollTo(0,0);
    return true;
  }
  if (d.remove) {
    delete state.cart[d.remove];
    persist();
    requestRender();
    return true;
  }
  if (d.checkout !== undefined) {
    if(state.role!=='buyer'||cfg().maintenance){toast('Checkout unavailable.');return true;}
    clearChatOrder();clearQuickBuy();
    state.page = 'checkout';
    requestRender();
    window.scrollTo(0,0);
    return true;
  }
  return false;
}

export function handleCartChange(e) {
  if (e.target.dataset.qty) {
    const id = e.target.dataset.qty,
      p = exactProduct(state.data.products,id),
      v = quantityOf(e.target.value);
    if (state.role==='buyer'&&canChoose(p,v)) {
      state.cart[id] = v;
      persist();
      requestRender();
    } else {
      toast('Invalid quantity');
      e.target.value=state.cart[id]??'';
      requestRender();
    }
  }
  return false;
}
