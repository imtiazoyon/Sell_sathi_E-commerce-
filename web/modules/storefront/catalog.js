import { state } from '../core/state.js';
import { esc, pretty, requestRender, $, closeModal } from '../core/ui.js';
import { pic, card, product, detail } from './products.js';
import { cfg } from '../seller/settings.js';
import { HERO_ART } from './hero-art.js';
export function categories() {
  return [...new Set(state.data.products.filter((p) => p.active).map((p) => p.category))].sort();
}

export function categoryButton(c) {
  const p = state.data.products.find((p) => p.category === c && p.active);
  return (
    '<button data-category="' +
    esc(c) +
    '">' +
    (p ? pic(p) : '📦') +
    '<span>' +
    esc(pretty(c)) +
    '</span></button>'
  );
}

export function storeView() {
  const all = state.data.products.filter((p) => p.active),
    cats = categories();
  let rows = all.filter(
    (p) =>
      (!state.cat || p.category === state.cat) &&
      (!state.q ||
        [p.title, p.category, p.description,p.variant_family,p.variant_size,p.variant_color,String(p.id)].some((t) =>
          String(t).toLowerCase().includes(state.q.toLowerCase()),
        )),
  );
  if (state.sort === 'price-low') rows.sort((a, b) => a.price - b.price);
  if (state.sort === 'price-high') rows.sort((a, b) => b.price - a.price);
  if (state.sort === 'rating') rows.sort((a, b) => b.rating - a.rating);
  const hero = all.find((p) => p.category === 'smartphones') || all[0];
  const featured = [...all].sort((a, b) => b.discount - a.discount).slice(0, 6);
  return (
    (cfg().maintenance
      ? '<div class="callout"><b>Maintenance mode:</b> browsing is available but checkout is paused.</div>'
      : '') +
    (!state.role
      ? '<div class="callout row" style="justify-content:space-between"><span>Welcome to SalesSathi Market. Sign in to save your orders and contact support.</span><button class="primary" data-nav="login">Sign in</button></div>'
      : '') +
    (!state.q && !state.cat
      ? '<div class="hero-wrap"><aside class="category-list"><b>SHOP BY CATEGORY</b>' +
        cats
          .slice(0, 8)
          .map(
            (c) =>
              '<button data-category="' +
              esc(c) +
              '">' +
              esc(pretty(c)) +
              ' <span>›</span></button>',
          )
          .join('') +
        '</aside><section class="hero"><div class="hero-copy"><span class="hero-kicker">DISCOVER THE MARKET</span><h1>' +
        esc(cfg().hero_title) +
        '</h1><p>' +
        esc(cfg().hero_subtitle) +
        '</p><button data-jump="products">Shop the collection →</button></div>' +
        '<div class="hero-visual" aria-label="Featured electronics and accessories"><div class="hero-disc"></div><div class="hero-laptop"><img src="' +
        HERO_ART.laptop +
        '" alt="Laptop"></div><div class="hero-phone"><img src="' +
        HERO_ART.phone +
        '" alt="Smartphone"></div><div class="hero-watch"><img src="' +
        HERO_ART.watch +
        '" alt="Watch"></div><span class="hero-label">EXPLORE THE MARKET</span></div>' +
        '</section></div><div class="features"><div><i>✓</i> Product catalog</div><div><i>🚚</i> Order preview</div><div><i>🛡</i> Secure accounts</div><div><i>⚡</i> Customer support</div></div><div class="section-head"><h2>⚡ Flash deals</h2><small>Illustrative product offers</small></div><section class="flash"><div class="flashbar"><span>On sale now</span><button class="secondary" data-jump="products">Shop all</button></div><div class="grid">' +
        featured.map(card).join('') +
        '</div></section><div class="section-head"><h2>Categories</h2><small>' +
        cats.length +
        ' available</small></div><div class="category-grid">' +
        cats.map(categoryButton).join('') +
        '</div>'
      : '') +
    '<div class="section-head" id="products"><div><h2>' +
    esc(
      state.q
        ? 'Search results for “' + state.q + '”'
        : state.cat
          ? pretty(state.cat)
          : 'Just for you',
    ) +
    '</h2><p class="muted">' +
    rows.length +
    ' products</p></div><div class="filters">' +
    (state.q || state.cat ? '<button data-clear>Clear filters</button>' : '') +
    '<select id="categoryFilter" aria-label="Filter category"><option value="">All categories</option>' +
    cats
      .map(
        (c) =>
          '<option ' +
          (c === state.cat ? 'selected' : '') +
          ' value="' +
          esc(c) +
          '">' +
          esc(pretty(c)) +
          '</option>',
      )
      .join('') +
    '</select><select id="sort" aria-label="Sort products"><option value="">Recommended</option><option value="price-low" ' +
    (state.sort === 'price-low' ? 'selected' : '') +
    '>Price: low to high</option><option value="price-high" ' +
    (state.sort === 'price-high' ? 'selected' : '') +
    '>Price: high to low</option><option value="rating" ' +
    (state.sort === 'rating' ? 'selected' : '') +
    '>Top rated</option></select></div></div><div class="grid">' +
    rows.slice(0, state.limit).map(card).join('') +
    '</div>' +
    (rows.length === 0
      ? '<div class="panel">No matching products. Try another search.</div>'
      : '') +
    (rows.length > state.limit
      ? '<div class="center"><button class="secondary" data-more>Load more · ' +
        Math.min(rows.length - state.limit, 24) +
        ' products</button></div>'
      : '')
  );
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
