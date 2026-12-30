export function createSellerAdmin(p) {
    const { state, sellerScope, paintSeller, sellerProducts, sellerTab, couponAdminView, analyticsView, handleAnalyticsClick, requestRender, agentView, maintenanceView } = p;
    function adminView(host) {
        const scope = sellerScope(), tab = sellerTab(state.adminTab) ? state.adminTab : 'products';
        paintSeller(host, { authorized: !!scope, tab, query: state.adminQ, limit: state.adminLimit, products: scope ? sellerProducts(state.data.products) : [], orders: scope ? state.data.orders : [] }, scope || 'denied');
        const panel = host.querySelector('[data-seller-tools-host]');
        if (scope && panel) {
            if (tab === 'analytics')
                analyticsView(panel, state.data);
            else if (tab === 'coupons')
                couponAdminView(panel);
            else if (tab === 'agent')
                agentView(panel);
            else
                maintenanceView(panel);
        }
    }
    function handleAdminClick(_e, d) {
        if (!sellerScope() || state.page !== 'admin')
            return false;
        if (handleAnalyticsClick(d, requestRender))
            return true;
        if (d.admin) {
            if (!sellerTab(d.admin))
                return true;
            state.adminTab = d.admin;
            requestRender();
            return true;
        }
        if (d.adminmore !== undefined) {
            state.adminLimit += 20;
            requestRender();
            return true;
        }
        return false;
    }
    function handleAdminSubmit(f, d) {
        if (f.dataset.form === 'adminsearch') {
            if (!sellerScope() || state.page !== 'admin' || state.adminTab !== 'products')
                return true;
            state.adminQ = String(d.get('q')).trim();
            state.adminLimit = 20;
            requestRender();
            return true;
        }
        return false;
    }
    return { adminView, handleAdminClick, handleAdminSubmit };
}
