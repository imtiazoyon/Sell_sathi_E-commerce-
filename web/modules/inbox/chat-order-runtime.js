export function parseChatOrder(raw, now) {
    if (!raw || !Number.isSafeInteger(raw.id) || raw.id < 1 || raw.status !== 'pending' || !(Date.parse(raw.expires_at) > now) || !Array.isArray(raw.items) || !raw.items.length || raw.items.length > 3)
        return null;
    if (raw.items.some(i => !Number.isSafeInteger(i.id) || i.id < 1 || !Number.isSafeInteger(i.quantity) || i.quantity < 1 || i.quantity > 99 || !Number.isSafeInteger(i.price) || i.price < 1))
        return null;
    return { id: raw.id, expires_at: raw.expires_at, items: raw.items.map(i => ({ id: i.id, title: i.title, price: i.price, quantity: i.quantity, variant_family: i.variant_family, variant_size: i.variant_size, variant_color: i.variant_color })) };
}
export function createChatOrder({ state, generation, rpc, requestRender, toast, clearCheckoutCoupon }) {
    let draftPending = null;
    function clearChatOrder() { if (state.chatOrderDraft) {
        state.chatOrderDraft = null;
        state.checkoutDraft = null;
        clearCheckoutCoupon();
        draftPending = null;
    } }
    function startChatOrder(d) {
        const draft = parseChatOrder(d, Date.now());
        if (state.role !== 'buyer' || !draft) {
            toast('This order draft is no longer available. Ask AI again.');
            return;
        }
        clearChatOrder();
        state.quickBuy = null;
        state.chatOrderDraft = draft;
        state.checkoutDraft = null;
        clearCheckoutCoupon();
        draftPending = null;
        state.page = 'checkout';
        requestRender();
        window.scrollTo(0, 0);
    }
    async function confirmChatOrder(d, form, guard = null, validateReceipt = null) {
        const before = generation(), valid = () => before === generation() && state.role === 'buyer' && state.chatOrderDraft === d && (!guard || guard());
        if (!d || !valid())
            throw Error('Order draft is unavailable.');
        const finger = JSON.stringify(['chat-order', d.id, form]);
        if (draftPending?.finger !== finger)
            draftPending = { finger, key: crypto.randomUUID() };
        const key = draftPending.key;
        const result = await rpc('market_chat_order_confirm', { p_draft: d.id, p_form: form, p_key: key }, true, false, valid);
        if (!valid())
            throw Error('Order draft is unavailable.');
        validateReceipt?.(result);
        if (draftPending?.key === key)
            draftPending = null;
        return result;
    }
    return { clearChatOrder, startChatOrder, confirmChatOrder };
}
