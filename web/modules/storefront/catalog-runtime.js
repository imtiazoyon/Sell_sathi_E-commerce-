export function createCatalog(p) {
    const { state, requestRender, $, closeModal, app, product, detail, cfg, HERO_ART, publicProducts, mountStorefront, unmountStorefront } = p;
    function categories() {
        return [...new Set(publicProducts(state.data.products).map(p => p.category))].sort();
    }
    function storeView() {
        mountStorefront(app, {
            products: state.data.products, role: state.role,
            query: { q: state.q, cat: state.cat, sort: state.sort, limit: state.limit },
            config: cfg(), art: HERO_ART
        });
    }
    function handleCatalogClick(e, d) {
        if (d.product) {
            e.preventDefault();
            const p = product(d.product);
            if (p)
                detail(p);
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
            const search = $('search');
            if (search instanceof HTMLInputElement)
                search.value = '';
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
    function handleCatalogSubmit(f, d) {
        if (f.id === 'searchForm' || f.dataset.form === 'detail-search') {
            const search = $('search');
            if (!(search instanceof HTMLInputElement))
                return true;
            if (f.dataset.form === 'detail-search') {
                search.value = String(d.get('q') || '');
                closeModal();
            }
            state.q = search.value.trim();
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
    function handleCatalogChange(e) {
        if (!(e.target instanceof HTMLSelectElement))
            return false;
        if (e.target.id === 'categoryFilter') {
            state.cat = e.target.value;
            state.limit = 24;
            requestRender();
        }
        if (e.target.id === 'sort') {
            const value = e.target.value;
            if (value === '' || value === 'price-low' || value === 'price-high' || value === 'rating')
                state.sort = value;
            state.limit = 24;
            requestRender();
        }
        return false;
    }
    return { categories, storeView, handleCatalogClick, handleCatalogSubmit, handleCatalogChange, unmountStorefront };
}
