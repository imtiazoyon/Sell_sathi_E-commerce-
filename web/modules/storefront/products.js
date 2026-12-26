import {cfg} from '../seller/settings.js';
import {engagementPanel,mountEngagement} from './engagement.js';
import { state } from '../core/state.js';
import { esc, money, showModal, pretty, modal } from '../core/ui.js';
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

const detailSections = [
  ['overview','Overview'], ['ratings','Ratings'], ['details','Product Details'], ['recommendations','Recommendations'],
];
const detailNav = () => detailSections.map(([id,label],i) =>
  '<button type="button" data-detail-section="'+id+'" aria-current="'+(i===0?'true':'false')+'">'+label+'</button>').join('');

export function detail(p) {
  if (!p?.active) return;
  const rel = state.data.products.filter(x=>x.active && x.id!==p.id && x.category===p.category)
    .sort((a,b)=>b.rating-a.rating).slice(0,8);
  const buyer = state.role==='buyer', available=p.stock>0, enabled=buyer&&available;
  const count=Object.values(state.cart).reduce((s,n)=>s+n,0);
  const disabled=enabled?'':' disabled';
  showModal(
    '<div class="product-page"><div class="product-page-top"><div class="product-toolbar"><span data-modal-close-slot></span><form data-form="detail-search" class="product-search"><input name="q" placeholder="Search in SalesSathi" aria-label="Search products"><button aria-label="Search" type="submit">⌕</button></form><button type="button" class="product-icon" data-product-share="'+esc(p.id)+'" aria-label="Copy product link">↗</button><button class="product-icon" type="button" data-nav="cart" aria-label="Cart">🛒<small>'+count+'</small></button></div><nav class="product-tabs" aria-label="Product sections">'+detailNav()+'</nav></div>'+
    '<section class="product-section" id="detail-overview"><div class="detail-grid product-overview"><div class="product-media">'+pic(p)+(safeImg(p.image)?'<span class="product-photo-label">Photo · 1/1</span>':'')+'</div><div class="product-overview-copy"><p class="price product-price">'+money(p.price)+'</p><h2>'+esc(p.title)+'</h2><p class="muted product-category">'+esc(pretty(p.category))+' · SKU #'+esc(p.id)+'</p><p class="product-stock">'+(available?'In stock: '+esc(p.stock):'Sold out')+'</p><p class="product-rating">★ '+Number(p.rating).toFixed(1)+' <small>Illustrative catalog rating</small></p>'+variantOptions(p)+
    '<label class="product-qty">Quantity <input id="detailQty" type="number" min="1" max="'+Math.max(1,Math.min(p.stock,99))+'" value="1" aria-label="Quantity" '+(!available?'disabled':'')+'></label>'+(!state.role?'<button class="secondary product-signin" data-nav="login">Sign in to order</button>':'')+
    '<aside class="product-preview-notice"><b>Preview store</b><p>No real payment or delivery is available.</p></aside></div></div></section>'+
    '<section class="product-section" id="detail-ratings"><h3>Ratings &amp; Reviews</h3>'+engagementPanel(p)+'<button class="product-support" data-nav="chat" data-product-question="'+esc(p.id)+'">💬 Ask a question about this product</button></section>'+
    '<section class="product-section" id="detail-details"><h3>Product Details</h3><dl class="product-specs"><div><dt>Category</dt><dd>'+esc(pretty(p.category))+'</dd></div><div><dt>SKU</dt><dd>#'+esc(p.id)+'</dd></div>'+(p.variant_family?'<div><dt>Variant</dt><dd>'+esc(variantLabel(p))+'</dd></div>':'')+'</dl><h4>Description</h4><p class="product-description">'+(esc(p.description)||'No description supplied.')+'</p></section>'+
    '<section class="product-section" id="detail-recommendations"><h3>Related products</h3><p class="muted">More from this category</p><div class="grid related">'+(rel.map(card).join('')||'<p>No related items.</p>')+'</div></section>'+
    '<div class="product-actions"><p class="product-feedback" data-product-status role="status"></p><button class="product-utility" type="button" data-detail-store>⌂<small>Store</small></button><button class="product-utility" type="button" data-nav="chat" data-product-question="'+esc(p.id)+'">💬<small>Chat</small></button><button class="product-buy" type="button" data-buy-detail="'+esc(p.id)+'"'+(cfg().maintenance?' disabled':disabled)+'>Buy Now<small data-buy-price>'+money(p.price)+'</small></button><button class="primary product-cart" type="button" data-add-detail="'+esc(p.id)+'"'+disabled+'>Add to Cart</button></div></div>',
    'product',
  );
  const quantity=modal.querySelector('#detailQty'),total=modal.querySelector('[data-buy-price]');
  quantity?.addEventListener('input',()=>{const q=Number(quantity.value);if(total)total.textContent=Number.isInteger(q)&&q>=1&&q<=Math.min(p.stock,99)?money(q*p.price):'Check quantity';});
  // The dialog is the only scroll container. Section navigation must never scroll the catalog.
  modal.onscroll = () => {
    if(modal.dataset.view!=='product')return;
    const root=modal.querySelector('.product-page-top');if(!root)return;
    const threshold=root.getBoundingClientRect().bottom+8;
    const sections=detailSections.map(([id])=>modal.querySelector('#detail-'+id));
    let active='overview';
    for(const node of sections)if(node&&node.getBoundingClientRect().top<=threshold)active=node.id.slice(7);
    if(modal.scrollTop+modal.clientHeight>=modal.scrollHeight-3)active='recommendations';
    modal.querySelectorAll('[data-detail-section]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.detailSection===active)));
  };
  void mountEngagement(p.id);
}

export function handleProductDetailClick(d) {
  if(d.detailSection){
    const section=modal.querySelector('#detail-'+d.detailSection),header=modal.querySelector('.product-page-top');
    if(section&&header)modal.scrollTo({top:modal.scrollTop+section.getBoundingClientRect().top-header.getBoundingClientRect().bottom,behavior:'smooth'});
    return true;
  }
  if(d.productShare){
    const url=new URL(location.pathname,location.origin);url.searchParams.set('product',d.productShare);
    const status=modal.querySelector('[data-product-status]');
    navigator.clipboard?.writeText(url.href).then(()=>{if(status)status.textContent='Product link copied.';},()=>{if(status)status.textContent=url.href;});
    if(!navigator.clipboard&&status)status.textContent=url.href;
    return true;
  }
  return false;
}
