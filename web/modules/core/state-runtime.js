export function createMarketState(p) {
    let legacy = {}, cart = {};
    try {
        legacy = JSON.parse(p.storage().getItem(p.key) || '{}');
    }
    catch { }
    try {
        cart = p.readCart(JSON.parse(p.storage().getItem(p.key + '-cart') || '{}'));
    }
    catch { }
    const legacyToken = legacy && typeof legacy === 'object' && Boolean(legacy.token);
    if (legacyToken)
        cart = {};
    try {
        p.storage().removeItem(p.key);
        if (legacyToken)
            p.storage().removeItem(p.key + '-cart');
    }
    catch { }
    const state = { role: null, data: { products: [], orders: [], audit: [] }, page: 'store', adminTab: 'products', q: '', cat: '', sort: '', limit: 24, adminQ: '', adminLimit: 20, busy: false, cart, chat: [], draft: null, pendingReq: null, chatOrderDraft: null, quickBuy: null, productQuestion: null, toastTimer: undefined };
    function persist() { try {
        p.storage().setItem(p.key + '-cart', JSON.stringify(state.cart));
    }
    catch { } }
    return { state, persist };
}
