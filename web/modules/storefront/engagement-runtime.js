export function createEngagement(p) {
    const { state, subject, rpc, run, toast, app, productId, decodeRatings, decodePersonal, decodeWishlist, wishlistRequest, reviewRequest, engagementReceipt, paintEngagement, paintWishlist, unmountEngagementPanel, unmountWishlistView } = p;
    let epoch = 0, detailSeq = 0, wishlistSeq = 0, detailState = null, wishState = null;
    const buyer = () => state.role === 'buyer' && !!p.session() && !p.session()?.recovery;
    const scope = () => JSON.stringify([epoch, p.generation(), p.session() ? subject(p.session()?.access_token) : null, !!p.session(), !!p.session()?.recovery, state.data?.email, state.role]);
    const panel = (id) => Array.from(document.querySelectorAll('[data-engagement-product]')).find(e => productId(e.dataset.engagementProduct) === productId(id));
    const active = (node) => { if (!node?.isConnected)
        return false; const dialog = node.closest('#modal'); return !dialog || dialog.open && dialog.dataset.view === 'product'; };
    function unmountWishlist() { wishlistSeq++; wishState = null; unmountWishlistView(); }
    function resetEngagement() { epoch++; detailSeq++; detailState = null; unmountEngagementPanel(); unmountWishlist(); }
    // The product detail React root owns only the stable empty host. Every
    // asynchronous response is tied to a specific live node, scope and load.
    async function mountEngagement(id) {
        const sku = productId(id), node = sku !== null ? panel(sku) : null;
        if (sku === null || !active(node))
            return;
        const before = scope(), signedBuyer = buyer(), token = ++detailSeq;
        const guard = () => scope() === before && token === detailSeq && active(node) && panel(sku) === node && (!signedBuyer || buyer());
        detailState = null;
        paintEngagement(node, { kind: 'loading', id: sku }, before);
        try {
            const [rawRatings, rawPersonal] = await Promise.all([rpc('market_demo_reviews', { p_product_id: sku }, false, false, guard), signedBuyer ? rpc('market_engagement_state', { p_product_id: sku }, true, false, guard) : Promise.resolve(null)]);
            if (!guard())
                return;
            const ratings = decodeRatings(rawRatings), personal = signedBuyer ? decodePersonal(rawPersonal) : null;
            if (!ratings || (signedBuyer && !personal))
                throw Error('Engagement unavailable');
            detailState = { node, scope: before, sku, personal };
            paintEngagement(node, { kind: 'ready', id: sku, ratings, personal, guest: !state.role }, before);
        }
        catch {
            if (guard()) {
                detailState = null;
                paintEngagement(node, { kind: 'error', id: sku }, before);
            }
        }
    }
    function wishlistView(host) {
        wishState = null;
        wishlistSeq++;
        paintWishlist(host, { kind: buyer() ? 'loading' : 'unauthorized' }, scope());
    }
    async function mountWishlist() {
        const node = document.getElementById('wishlist-region');
        if (!node || !buyer() || state.page !== 'wishlist')
            return;
        const before = scope(), token = ++wishlistSeq, guard = () => scope() === before && token === wishlistSeq && buyer() && state.page === 'wishlist' && node.isConnected && document.getElementById('wishlist-region') === node;
        try {
            const raw = await rpc('market_wishlist_list', {}, true, false, guard);
            if (!guard())
                return;
            const rows = decodeWishlist(raw, state.data.products);
            if (!rows)
                throw Error('Wishlist unavailable');
            wishState = { scope: before, rows };
            paintWishlist(app, { kind: 'ready', rows }, before);
        }
        catch {
            if (guard()) {
                wishState = null;
                paintWishlist(app, { kind: 'error' }, before);
            }
        }
    }
    function handleEngagementClick(e, d) {
        if (d.engagementRetry !== undefined) {
            run(() => mountEngagement(d.engagementRetry));
            return true;
        }
        if (d.wishlistRetry !== undefined) {
            run(() => mountWishlist());
            return true;
        }
        if (d.wishlistSave === undefined)
            return false;
        if (!buyer()) {
            toast('Sign in with a buyer account.');
            return true;
        }
        let request;
        try {
            request = wishlistRequest(d.wishlistId, d.wishlistSave);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : String(err));
            return true;
        }
        const before = scope(), id = request.p_product_id, save = request.p_saved, node = e.target instanceof Element ? e.target.closest('[data-engagement-product]') : null, inWishlist = e.target instanceof Element ? e.target.closest('#wishlist-region') : null;
        const validDetail = !!node && active(node) && detailState?.node === node && detailState.scope === before && detailState.sku === id && detailState.personal && detailState.personal.saved !== save;
        const validList = !!inWishlist && !save && state.page === 'wishlist' && wishState?.scope === before && wishState.rows.some(row => row.id === id);
        if (!validDetail && !validList) {
            toast('Refresh this product or wishlist and try again.');
            return true;
        }
        const guard = () => scope() === before && buyer();
        run(async () => {
            const result = await rpc('market_wishlist_set', request, true, false, guard);
            if (!guard())
                return;
            if (!engagementReceipt(result, id, save))
                throw Error('Invalid wishlist receipt. Refresh and verify.');
            toast(save ? 'Product saved to wishlist.' : 'Product removed from wishlist.');
            await Promise.all([mountWishlist(), mountEngagement(id)]);
        });
        return true;
    }
    function handleEngagementSubmit(f, d) {
        if (f.dataset.form !== 'demo-review')
            return false;
        if (!buyer()) {
            toast('Sign in with a buyer account.');
            return true;
        }
        const before = scope(), node = f.closest('[data-engagement-product]'), id = productId(f.dataset.productId);
        if (id === null || !active(node) || !detailState || detailState.node !== node || detailState.scope !== before || detailState.sku !== id || !detailState.personal) {
            toast('Refresh this product and try again.');
            return true;
        }
        let request;
        try {
            request = reviewRequest(id, d, detailState.personal.eligible_orders);
        }
        catch (err) {
            toast(err instanceof Error ? err.message : String(err));
            return true;
        }
        const guard = () => scope() === before && buyer();
        run(async () => {
            const result = await rpc('market_demo_review_submit', request, true, false, guard);
            if (!guard())
                return;
            if (!engagementReceipt(result, id, true))
                throw Error('Invalid review receipt. Refresh and verify.');
            toast('Your verified demo rating was saved.');
            await mountEngagement(id);
        });
        return true;
    }
    return { unmountWishlist, resetEngagement, mountEngagement, wishlistView, mountWishlist, handleEngagementClick, handleEngagementSubmit };
}
