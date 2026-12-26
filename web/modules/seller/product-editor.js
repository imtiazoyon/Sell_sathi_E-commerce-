import {state} from '../core/state.js';
import {product,detail,pic} from '../storefront/products.js';
import {esc,showModal,run,closeModal,toast,requestRender,modal} from '../core/ui.js';
import {doAction,mutate,refresh} from '../core/api.js';
import {variantEditor,saveVariant} from '../storefront/variants.js';

export function productForm(p) {
  if(state.role!=='admin'){toast('Seller access required.');return;}
  showModal(
    '<div class="product-editor-page"><header class="product-editor-head"><span data-modal-close-slot></span><h2>'+(p?'Edit product':'Add product')+'</h2></header>'+
    '<form class="form product-editor-form" data-form="product" data-id="'+(p?p.id:'')+'" data-revision="'+(p?esc(p.revision):'')+'">'+
    '<section class="editor-section"><h3>1. Product photo</h3><div class="editor-photo">'+(p?pic(p):'<span class="placeholder">＋</span>')+'</div><label>Upload image (optional)<input type="file" name="photo" accept="image/*"></label><small>One photo per SKU. JPEG compression below 80 KB; up to ten uploaded photos per store.</small><p class="muted" data-photo-status role="status"></p></section>'+
    '<section class="editor-section"><h3>2. Basic information</h3><label>Product name<input name="title" required maxlength="120" value="'+esc(p?.title||'')+'"></label><label>Category<input name="category" required maxlength="60" value="'+esc(p?.category||'')+'"></label></section>'+
    '<section class="editor-section"><h3>3. Price &amp; stock</h3><div class="editor-fields"><label>Price (৳)<input type="number" required name="price" min="1" max="100000000" value="'+(p?.price||'')+'"></label><label>Stock<input type="number" required name="stock" min="0" max="100000" value="'+(p?.stock??0)+'"></label></div></section>'+
    '<section class="editor-section"><h3>4. Product details</h3><label>Description<textarea name="description" maxlength="500" rows="6" placeholder="Write accurate product details, specifications and usage.">'+esc(p?.description||'')+'</textarea></label><small data-description-count>'+String(p?.description||'').length+' / 500</small></section>'+
    (!p?'<section class="editor-section editor-variant-section"><h3>5. Variants</h3>'+variantEditor(p)+'</section>':'')+
    '<footer class="editor-save"><p data-modal-status role="status" class="editor-feedback"></p><button class="secondary" type="button" data-detail-store>Cancel</button><button class="primary" type="submit">Save product</button></footer></form>'+
    (p?'<section class="editor-section editor-variant-section"><h3>5. Variants</h3>'+variantEditor(p)+'</section>':'')+'</div>','editor'
  );
  const form=modal.querySelector('[data-form="product"]');
  const description=form.elements.description;
  description.addEventListener('input',()=>{form.querySelector('[data-description-count]').textContent=description.value.length+' / 500';});
  const preview=form.querySelector('.editor-photo'),status=form.querySelector('[data-photo-status]');
  const initial=preview.innerHTML;
  let previewGeneration=0;
  form.elements.photo.addEventListener('change',()=>{
    const generation=++previewGeneration,file=form.elements.photo.files?.[0];
    preview.innerHTML=initial;status.textContent='';
    if(!file)return;
    if(file.size>10*1024*1024||!file.type.startsWith('image/')){status.textContent='Select an image under 10 MB.';form.elements.photo.value='';return;}
    const reader=new FileReader();
    reader.onload=()=>{if(!form.isConnected||generation!==previewGeneration)return;const img=new Image();img.alt='Selected product photo';img.onload=()=>{if(form.isConnected&&generation===previewGeneration)preview.replaceChildren(img);};img.onerror=()=>{if(form.isConnected&&generation===previewGeneration){status.textContent='This image could not be opened.';form.elements.photo.value='';}};img.src=reader.result;};
    reader.onerror=()=>{if(form.isConnected&&generation===previewGeneration){status.textContent='Image could not be read.';form.elements.photo.value='';}};
    reader.readAsDataURL(file);
  });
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
      if(state.role!=='admin')throw Error('Seller access required.');
      const p = product(f.dataset.id);
      if(f.dataset.id&&(!p||Number(p.revision)!==Number(f.dataset.revision)))throw Error('Product changed. Reopen and review before saving.');
      const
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
        params.revision = Number(f.dataset.revision);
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
