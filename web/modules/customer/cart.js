import {clearCheckoutCoupon} from '../seller/coupons.js';
import {clearChatOrder} from '../inbox/chat-order.js';
import { state, persist } from '../core/state.js';
import { product, pic,variantLabel } from '../storefront/products.js';
import { esc, money, toast, $, closeModal, requestRender } from '../core/ui.js';
import { cfg } from '../seller/settings.js';
export function cartView() {
  const entries = Object.entries(state.cart).map(([id, qty]) => ({
    p: product(id),
    qty,
  }));
  const total = entries.reduce((n, x) => n + (x.p?.price || 0) * x.qty, 0);
  return (
    '<div class="panel"><h1>Shopping cart</h1><p class="muted">Preview checkout only. No payment will be charged or delivery arranged.</p>' +
    entries
      .map(({ p, qty }) =>
        p
          ? '<div class="cartrow">' +
            pic(p) +
            '<div class="info"><b>' +
            esc(p.title) +
            '</b>'+(variantLabel(p)?'<small class="muted">'+esc(variantLabel(p))+' · SKU #'+esc(p.id)+'</small>':'')+'<p class="muted">' +
            money(p.price) +
            ' each · Stock ' +
            p.stock +
            '</p></div><input type="number" min="1" max="99" data-qty="' +
            p.id +
            '" value="' +
            qty +
            '" aria-label="Quantity"><button class="danger" data-remove="' +
            p.id +
            '">Remove</button></div>'
          : '',
      )
      .join('') +
    (entries.length
      ? '<div class="section-head"><h2>Total ' +
        money(total) +
        '</h2><button class="primary" data-checkout ' +
        (cfg().maintenance ? 'disabled' : '') +
        '>Proceed to checkout</button></div>'
      : '<p style="margin:15px 0">Your cart is empty.</p><button class="primary" data-nav="store">Continue shopping</button>') +
    '</div>'
  );
}

export function addToCart(id, qty = 1) {
  if (state.role !== 'buyer') {
    toast('Please log in as user to shop.');
    return false;
  }
  const p = product(id);
  qty = Number(qty);
  if (
    !p ||
    !p.active ||
    !Number.isInteger(qty) ||
    qty < 1 ||
    (state.cart[id] || 0) + qty > Math.min(p.stock, 99)
  ) {
    toast('Choose a valid quantity within available stock.');
    return false;
  }
  state.cart[id] = (state.cart[id] || 0) + qty;
  persist();
  $('cartCount').textContent = Object.values(state.cart).reduce((a, b) => a + b, 0);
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
    const p=product(+d.buyDetail),qty=Number($('detailQty')?.value);
    if(state.role!=='buyer'||!p?.active||!Number.isInteger(qty)||qty<1||qty>Math.min(p.stock,99)||cfg().maintenance){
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
      p = product(id),
      v = Number(e.target.value);
    if (p && Number.isInteger(v) && v >= 1 && v <= Math.min(99, p.stock)) {
      state.cart[id] = v;
      persist();
      requestRender();
    } else {
      toast('Invalid quantity');
      requestRender();
    }
  }
  return false;
}
