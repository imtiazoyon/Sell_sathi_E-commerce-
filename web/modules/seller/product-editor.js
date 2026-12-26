import {product,detail} from '../storefront/products.js';
import {esc,showModal,run,closeModal,toast,requestRender} from '../core/ui.js';
import {doAction,mutate,refresh} from '../core/api.js';
import {variantEditor,saveVariant} from '../storefront/variants.js';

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
