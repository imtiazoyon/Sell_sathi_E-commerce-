import {engagementPanel,mountEngagement} from './engagement.js';
import { state } from '../core/state.js';
import { esc, money, showModal, pretty } from '../core/ui.js';
import {variantLabel,variantOptions} from './variants.js';
export {variantLabel,variantEditor,saveVariant} from './variants.js';
export function product(id) {
  return state.data.products.find((p) => Number(p.id) === Number(id));
}

export function safeImg(src) {
  src = String(src || '');
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) && src.length <= 110000)
    return src;
  try {
    const u = new URL(src);
    if (
      u.origin === 'https://cdn.dummyjson.com' &&
      u.pathname.startsWith('/product-images/') &&
      u.pathname.endsWith('.webp') &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    )
      return u.href;
  } catch {}
  return '';
}

export function pic(p) {
  const s = safeImg(p.image);
  return s
    ? '<img loading="lazy" referrerpolicy="no-referrer" src="' +
        esc(s) +
        '" alt="' +
        esc(p.title) +
        '">'
    : '<span class="placeholder">📦</span>';
}

export function card(p) {
  return (
    '<article class="card"><button class="imagebtn" data-product="' +
    p.id +
    '" aria-label="' +
    esc(p.title) +
    '">' +
    pic(p) +
    (p.discount ? '<span class="badge">-' + p.discount + '%</span>' : '') +
    '</button><div class="cardbody"><a class="title" href="#product-' +
    p.id +
    '" data-product="' +
    p.id +
    '">' +
    esc(p.title) +
    '</a>' + (variantLabel(p)?'<small class="muted">'+esc(variantLabel(p))+'</small>':'') + '<div class="price">' +
    money(p.price) +
    '</div><div class="rate">★ ' +
    Number(p.rating).toFixed(1) +
    ' <span>· Illustrative rating</span></div><div class="cardfooter"><small>' +
    (p.stock > 0 ? 'In stock: ' + p.stock : 'Sold out') +
    '</small><button class="add" data-add="' +
    p.id +
    '" ' +
    (p.stock <= 0 || state.role !== 'buyer' ? 'disabled' : '') +
    '>+ Cart</button></div></div></article>'
  );
}

export function detail(p) {
  const rel = state.data.products
    .filter((x) => x.active && x.id !== p.id && x.category === p.category)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 4);
  showModal(
    '<div class="detail-grid"><div style="min-height:200px">' +
      pic(p) +
      '</div><div><span class="pill">' +
      esc(pretty(p.category)) +
      '</span><h2>' +
      esc(p.title) +
      '</h2><p class="price">' +
      money(p.price) +
      '</p><p>★ ' +
      Number(p.rating).toFixed(1) +
      ' (illustrative) • ' +
      p.stock +
      ' in stock</p><p>' +
      ('SKU #'+esc(p.id)+' · Sample catalog<br>')+esc(p.description) +
      '</p>'+variantOptions(p)+'<div class="row"><input id="detailQty" type="number" min="1" max="' +
      Math.min(p.stock, 99) +
      '" value="1" aria-label="Quantity"><button class="primary" data-add-detail="' +
      p.id +
      '" ' +
      (p.stock === 0 || state.role !== 'buyer' ? 'disabled' : '') +
      '>Add to cart</button>' + (!state.role?'<button class="secondary" data-nav="login">Sign in to order</button>':'') + '</div><p class="muted">Catalog preview. Payment and delivery are not available.</p></div></div>' + engagementPanel(p) + '<h3>Related products</h3><div class="grid related">' +
      (rel.map(card).join('') || '<p>No related items.</p>') +
      '</div>',
  );
  void mountEngagement(p.id);
}

