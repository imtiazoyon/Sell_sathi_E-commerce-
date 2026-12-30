// Compatibility navigation bridge: React owns the storefront; existing
// delegated actions retain their state, permissions and history behavior.
import { state } from '../core/state.js';
import { requestRender, $, closeModal, app } from '../core/ui.js';
import { product, detail } from './products.js';
import { cfg } from '../seller/settings.js';
import { HERO_ART } from './hero-art.js';
import { publicProducts } from './catalog-model.js';
import { mountStorefront, unmountStorefront } from './typed/catalog-react.js';
export {unmountStorefront};
export function categories() {
  return [...new Set(publicProducts(state.data.products).map(p=>p.category))].sort();
}
export function storeView() {
  mountStorefront(app,{
    products:state.data.products,role:state.role,
    query:{q:state.q,cat:state.cat,sort:state.sort,limit:state.limit},
    config:cfg(),art:HERO_ART
  });
}
export function handleCatalogClick(e, d) {
  if (d.product) {
    e.preventDefault();
    const p = product(d.product);
    if (p) detail(p);
    return true;
  }
  if (d.category !== undefined) {
    state.cat = d.category;
    state.q = '';
    state.limit = 24;
    state.page = 'store';
    requestRender();
    $('products')?.scrollIntoView({
      block: 'start',
    });
    return true;
  }
  if (d.clear !== undefined) {
    state.cat = state.q = '';
    $('search').value = '';
    state.limit = 24;
    requestRender();
    return true;
  }
  if (d.more !== undefined) {
    state.limit += 24;
    requestRender();
    return true;
  }
  if (d.jump) {
    $(d.jump)?.scrollIntoView({
      behavior: 'smooth',
    });
    return true;
  }
  return false;
}

export function handleCatalogSubmit(f, d) {
  if (f.id === 'searchForm' || f.dataset.form==='detail-search') {
    if(f.dataset.form==='detail-search'){ $('search').value=String(d.get('q')||'');closeModal(); }
    state.q = $('search').value.trim();
    state.cat = '';
    state.limit = 24;
    state.page = 'store';
    requestRender();
    $('products')?.scrollIntoView({
      block: 'start',
    });
    return true;
  }
  return false;
}

export function handleCatalogChange(e) {
  if (e.target.id === 'categoryFilter') {
    state.cat = e.target.value;
    state.limit = 24;
    requestRender();
  }
  if (e.target.id === 'sort') {
    state.sort = e.target.value;
    state.limit = 24;
    requestRender();
  }
  return false;
}
