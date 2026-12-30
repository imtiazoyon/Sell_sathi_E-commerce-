export const pages = ['store', 'login', 'account', 'wishlist', 'checkout', 'cart', 'admin', 'chat'];
export const isPage = (x) => typeof x === 'string' && pages.includes(x);
export function parsePage(hash) { const page = new URLSearchParams(hash.slice(1)).get('page'); return isPage(page) ? page : null; }
export function parseProduct(search) { const params = new URLSearchParams(search).getAll('product'); return params.length === 1 && /^[1-9]\d{0,15}$/.test(params[0]) && Number.isSafeInteger(Number(params[0])) ? Number(params[0]) : null; }
export function restoredPage(role, page, linked) {
    if (linked)
        return 'store';
    if (role === 'admin')
        return page && ['admin', 'account', 'chat', 'store'].includes(page) ? page : 'admin';
    return page && ['store', 'account', 'cart', 'wishlist', 'chat'].includes(page) ? page : 'store';
}
export function createMarketRouter(p) {
    const { state, cartCount, calls, clearChatOrder, clearQuickBuy, cfg, app, run, requestRender, closeModal, toast, loginView, accountView, unmountAccount, storeView, unmountStorefront, mountCheckoutReview, unmountCheckoutPage, cartView, unmountCart, mountSellerOrders, unmountOrders, unmountSellerTools, unmountAnalytics, adminView, unmountSeller, rpc, product, detail, mountChat, activateChat, stopChat, wishlistView, mountWishlist, unmountWishlist, mountSavedAddresses, unmountSavedAddresses } = p;
    const required = (s) => { const node = document.querySelector(s); if (!(node instanceof HTMLElement))
        throw Error('Missing Market control: ' + s); return node; };
    const linkedProduct = parseProduct(location.search);
    let openedLinkedRole = null;
    function showLinkedProduct() {
        if (!linkedProduct || openedLinkedRole === (state.role || 'guest'))
            return;
        openedLinkedRole = state.role || 'guest';
        const p = product(linkedProduct);
        if (p?.active === true)
            detail(p);
        else
            toast('This product is no longer available.');
    }
    let restoring = false, lastPage = null;
    function routePage() { return parsePage(location.hash); }
    function recordRoute() {
        if (restoring || p.session()?.recovery)
            return;
        if (lastPage === state.page && routePage() === state.page)
            return;
        const replace = !!history.state?.marketModal || lastPage === null || lastPage === 'login' || state.page === 'login';
        lastPage = state.page;
        history[replace ? 'replaceState' : 'pushState']({ marketPage: state.page }, '', location.pathname + location.search + '#page=' + state.page);
    }
    function registerHistory() {
        window.addEventListener('popstate', () => {
            if (p.session()?.recovery)
                return;
            restoring = true;
            try {
                const same = routePage() === state.page;
                const wasOpen = (document.getElementById('modal') instanceof HTMLDialogElement) && document.getElementById('modal').open;
                closeModal(true);
                if (wasOpen && same)
                    return;
                const page = routePage() || (state.role === 'admin' ? 'admin' : 'store');
                nav(page);
                lastPage = state.page;
            }
            finally {
                restoring = false;
            }
        });
    }
    function render() {
        const session = p.session();
        recordRoute();
        calls.listen();
        const chatting = state.page === 'chat' && session && !session.recovery && !!state.role;
        document.body.classList.toggle('chat-active', !!chatting);
        if (!chatting)
            stopChat();
        required('.testbar').textContent =
            'SALESSATHI MARKET • ' + cfg().announcement;
        document.querySelectorAll('[data-seller-only]').forEach(el => el.hidden = state.role !== 'admin' || !session || !!session.recovery);
        document.querySelectorAll('[data-customer-only]').forEach(el => el.hidden = state.role === 'admin');
        // Seller Center has its own explicit Inbox shortcut; keep only that shortcut there.
        required('.inbox-head').hidden = state.role === 'admin' && state.page === 'admin';
        required('#cartCount').textContent = String(cartCount(state.cart));
        unmountSavedAddresses();
        unmountOrders();
        unmountAnalytics();
        unmountSellerTools();
        if (state.page !== 'wishlist')
            unmountWishlist();
        if (state.page !== 'checkout' || state.role !== 'buyer' || !session || session.recovery)
            unmountCheckoutPage();
        if (session?.recovery || state.page === 'login' || (!state.role && state.page !== 'store')) {
            unmountStorefront();
            unmountCart();
            unmountSeller();
            unmountWishlist();
            loginView(app);
            return;
        }
        if (state.page !== 'account')
            unmountAccount();
        if (state.page !== 'admin')
            unmountSeller();
        if (state.page !== 'store')
            unmountStorefront();
        if (state.page !== 'cart' || state.role !== 'buyer')
            unmountCart();
        if (state.page === 'store') {
            storeView();
            showLinkedProduct();
        }
        else if (state.page === 'account') {
            accountView(app);
            void mountSavedAddresses();
        }
        else if (state.page === 'wishlist') {
            wishlistView(app);
            void mountWishlist();
        }
        else if (state.page === 'checkout') {
            if (state.role === 'buyer')
                mountCheckoutReview();
            else
                loginView(app);
            void mountSavedAddresses();
        }
        else if (state.page === 'cart') {
            if (state.role === 'buyer')
                cartView();
            else
                loginView(app);
        }
        else if (state.page === 'admin') {
            adminView(app);
            mountSellerOrders();
        }
        else if (state.page === 'chat') {
            mountChat();
            activateChat();
        }
        else
            storeView();
    }
    function nav(page) {
        let next = isPage(page) ? page : 'store';
        if (next !== 'checkout') {
            clearChatOrder();
            clearQuickBuy();
        }
        if (next !== 'chat')
            state.productQuestion = null;
        if (p.session()?.recovery) {
            state.page = 'login';
            requestRender();
            return;
        }
        if (next === 'admin' && state.role !== 'admin') {
            next = state.role ? 'account' : 'login';
        }
        if (state.role === 'admin' && ['cart', 'checkout', 'wishlist'].includes(next)) {
            next = 'admin';
        }
        if (next === 'chat' && !state.role)
            state.nextPage = 'chat';
        else if (next !== 'chat' && next !== 'login')
            state.nextPage = null;
        closeModal(true);
        state.page = next;
        state.q = '';
        state.cat = '';
        state.limit = 24;
        if (next === 'store' && !state.role && !state.data.products.length) {
            run(async () => {
                const generation = p.generation(), rows = await rpc('lab_public_catalog', {});
                if (generation === p.generation() && !state.role && state.page === 'store' && Array.isArray(rows)) {
                    state.data.products = rows;
                    requestRender();
                }
            });
            return;
        }
        requestRender();
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });
    }
    return { linkedProduct, routePage, registerHistory, render, nav };
}
