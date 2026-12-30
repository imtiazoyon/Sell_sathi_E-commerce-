export function createProducts(p) {
    const { state, cfg, safeImg, mountProductDetail, detailModel, mountEngagement, esc, showModal, modal, toast } = p;
    function product(id) {
        return state.data.products.find((p) => Number(p.id) === Number(id));
    }
    function pic(p) {
        const s = safeImg(p.image);
        return s
            ? '<img loading="lazy" referrerpolicy="no-referrer" src="' +
                esc(s) +
                '" alt="' +
                esc(p.title) +
                '">'
            : '<span class="placeholder">📦</span>';
    }
    const detailSections = [
        ['overview', 'Overview'], ['ratings', 'Ratings'], ['details', 'Product Details'], ['recommendations', 'Recommendations'],
    ];
    function detail(p) {
        const model = detailModel(p, state.data.products);
        if (!model) {
            toast('This product is no longer available.');
            return;
        }
        showModal('', 'product', (host) => mountProductDetail(host, { model, role: state.role, maintenance: cfg().maintenance, cart: state.cart }));
        // The dialog is the only scroll container. Section navigation must never scroll the catalog.
        modal.onscroll = () => {
            if (modal.dataset.view !== 'product')
                return;
            const root = modal.querySelector('.product-page-top');
            if (!root)
                return;
            const threshold = root.getBoundingClientRect().bottom + 8;
            const sections = detailSections.map(([id]) => modal.querySelector('#detail-' + id));
            let active = 'overview';
            for (const node of sections)
                if (node && node.getBoundingClientRect().top <= threshold)
                    active = node.id.slice(7);
            if (modal.scrollTop + modal.clientHeight >= modal.scrollHeight - 3)
                active = 'recommendations';
            modal.querySelectorAll('[data-detail-section]').forEach(b => b.setAttribute('aria-current', String(b.dataset.detailSection === active)));
        };
        void mountEngagement(model.product.id);
    }
    function handleProductDetailClick(d) {
        if (d.detailSection && detailSections.some(([id]) => id === d.detailSection)) {
            const section = modal.querySelector('#detail-' + d.detailSection), header = modal.querySelector('.product-page-top');
            if (section && header)
                modal.scrollTo({ top: modal.scrollTop + section.getBoundingClientRect().top - header.getBoundingClientRect().bottom, behavior: 'smooth' });
            return true;
        }
        if (d.productShare) {
            const url = new URL(location.pathname, location.origin);
            url.searchParams.set('product', d.productShare);
            const status = modal.querySelector('[data-product-status]');
            navigator.clipboard?.writeText(url.href).then(() => { if (status)
                status.textContent = 'Product link copied.'; }, () => { if (status)
                status.textContent = url.href; });
            if (!navigator.clipboard && status)
                status.textContent = url.href;
            return true;
        }
        return false;
    }
    return { product, pic, detail, handleProductDetailClick, safeImg };
}
