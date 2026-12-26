import {engagementPanel,mountEngagement} from './engagement.js';
import { state } from './state.js';
import { esc, money, showModal, pretty, run, closeModal, toast, requestRender } from './ui.js';
import { doAction, mutate, refresh } from './api.js';
import {variantLabel,variantOptions,variantEditor,saveVariant} from './variants.js';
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

export function productForm(p) {
  showModal(
    '<h2>' +
      (p ? 'Edit product' : 'Upload product') +
      '</h2><form class="form" data-form="product" data-id="' +
      (p ? p.id : '') +
      '"><label>Product name<input name="title" required maxlength="120" value="' +
      esc(p?.title || '') +
      '"></label><label>Category<input name="category" required maxlength="60" value="' +
      esc(p?.category || '') +
      '"></label><div class="row"><label>Price (৳)<input type="number" required name="price" min="1" max="100000000" value="' +
      (p?.price || '') +
      '"></label><label>Stock<input type="number" required name="stock" min="0" max="100000" value="' +
      (p?.stock ?? 0) +
      '"></label></div><label>Description<textarea name="description" maxlength="500">' +
      esc(p?.description || '') +
      '</textarea></label><label>Product image (optional)<input type="file" name="photo" accept="image/*"><small>Compressed to JPEG below 80 KB; Up to ten uploaded photos per store.</small></label><button class="primary">Save product</button></form>'+variantEditor(p),
  );
}

export async function photo(file) {
  if (!file || !file.size) return null;
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose an image smaller than 10 MB.');
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.75, 0.6, 0.45, 0.3]) {
      const u = canvas.toDataURL('image/jpeg', quality);
      if (u.startsWith('data:image/jpeg;base64,') && u.length <= 108000) return u;
    }
    throw new Error('Image is too large; choose a smaller one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function handleProductsClick(e, d) {
  if (d.variantSku) {const p=product(d.variantSku);if(p?.active===true && p.variant_family)detail(p);return true;}
  if (d.newProduct !== undefined) {
    productForm();
    return true;
  }
  if (d.edit) {
    productForm(product(d.edit));
    return true;
  }
  if (d.visibility) {
    const p = product(d.visibility);
    if (p && confirm((p.active ? 'Hide ' : 'Show ') + p.title + ' in the storefront?'))
      run(() =>
        doAction('product_hide', {
          id: p.id,
          revision: p.revision,
          active: !p.active,
        }),
      );
    return true;
  }
  if (d.delete) {
    const p = product(d.delete);
    if (
      p &&
      confirm(
        'Delete ' +
          p.title +
          ' from the store and admin catalog? Existing order history will be preserved.',
      )
    )
      run(() =>
        doAction('product_delete', {
          id: p.id,
          revision: p.revision,
        }),
      );
    return true;
  }
  return false;
}

export function handleProductsSubmit(f, d) {
  if(f.dataset.form==='product-variant'){
    run(async()=>{
      await saveVariant({id:Number(f.dataset.id),revision:Number(f.dataset.revision)},d);
      closeModal();toast('Variant details saved.');
      try{await refresh();}catch{toast('Variant saved. Refresh to view it.');}
      requestRender();
    });
    return true;
  }
  if (f.dataset.form === 'product') {
    run(async () => {
      const p = product(f.dataset.id),
        params = {
          title: String(d.get('title')).trim(),
          category: String(d.get('category')).trim(),
          description: String(d.get('description')),
          price: Number(d.get('price')),
          stock: Number(d.get('stock')),
        };
      const img = await photo(d.get('photo'));
      if (img) params.image = img;
      if (p) {
        params.id = p.id;
        params.revision = p.revision;
      }
      await mutate(p ? 'product_edit' : 'product_add', params);
      closeModal();
      toast('Product saved.');
      try {
        await refresh();
      } catch {
        toast('Product saved. Refresh to view it.');
      }
      requestRender();
    });
    return true;
  }
  return false;
}
