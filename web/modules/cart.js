import { state, persist } from './state.js';
import { product, pic } from './products.js';
import { esc, money, toast, $, closeModal, requestRender, run } from './ui.js';
import { cfg } from './settings.js';
import { mutate, refresh } from './api.js';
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
            '</b><p class="muted">' +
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
        '>Create preview order</button></div>'
      : '<p style="margin:15px 0">Your cart is empty.</p><button class="primary" data-nav="store">Continue shopping</button>') +
    '</div>'
  );
}

export function addToCart(id, qty = 1) {
  if (state.role !== 'buyer') {
    toast('Please log in as user to shop.');
    return;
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
    return;
  }
  state.cart[id] = (state.cart[id] || 0) + qty;
  persist();
  $('cartCount').textContent = Object.values(state.cart).reduce((a, b) => a + b, 0);
  toast('Added to cart');
}

export function handleCartClick(e, d) {
  if (d.add) {
    addToCart(+d.add);
    return true;
  }
  if (d.addDetail) {
    addToCart(+d.addDetail, +$('detailQty').value);
    closeModal();
    return true;
  }
  if (d.remove) {
    delete state.cart[d.remove];
    persist();
    requestRender();
    return true;
  }
  if (d.checkout !== undefined) {
    run(async () => {
      const items = Object.entries(state.cart).map(([id, quantity]) => {
        const p = product(id);
        if (!p) throw new Error('Product unavailable.');
        return {
          id: +id,
          quantity,
          price: p.price,
        };
      });
      if (!items.length) return;
      const result = await mutate('checkout', {
        items,
      });
      state.cart = {};
      persist();
      state.page = 'account';
      toast('Preview order #' + result.order_id + ' created. No money charged.');
      try {
        await refresh();
      } catch {
        toast('Preview order created. Refresh to see it.');
      }
      requestRender();
    });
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
