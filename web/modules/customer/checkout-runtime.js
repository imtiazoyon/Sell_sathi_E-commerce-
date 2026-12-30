export function createCheckout(p) {
    const { paintCheckout, formDraft, captureCheckout, checkoutSubmission, deliveryFee, couponFingerprint, orderReceipt, confirmChatOrder, clearChatOrder, state, persist, subject, items, app, money, toast, requestRender, run, mutate, refresh, cfg, checkoutCouponCode, checkoutCouponDiscount, checkoutCouponParams, clearCheckoutCoupon, updateCouponSummary } = p;
    const buyerScope = () => { const session = p.session(); return session && !session.recovery && state.role === 'buyer' && typeof state.data.email === 'string' && state.data.email ? JSON.stringify([p.generation(), subject(session.access_token), state.data.email]) : null; };
    const mode = () => state.chatOrderDraft ? 'ai' : state.quickBuy ? 'quick' : 'cart';
    const keyFor = (lines) => JSON.stringify([buyerScope(), mode(), state.chatOrderDraft?.id ?? null, couponFingerprint(lines)]);
    function mountCheckoutReview() {
        const chatDraft = state.chatOrderDraft, scope = buyerScope();
        if (!scope) {
            paintCheckout(app, { kind: 'error', message: 'Checkout unavailable. Please sign in again.' }, 'signed-out');
            return;
        }
        if (chatDraft && !(Date.parse(chatDraft.expires_at) > Date.now())) {
            paintCheckout(app, { kind: 'expired' }, scope + ':expired');
            return;
        }
        let lines;
        try {
            lines = items();
        }
        catch (e) {
            paintCheckout(app, { kind: 'error', message: e instanceof Error ? e.message : 'Checkout unavailable.' }, scope + ':error');
            return;
        }
        if (!lines.length) {
            paintCheckout(app, { kind: 'empty' }, scope + ':empty');
            return;
        }
        const values = formDraft(state.checkoutDraft, !!chatDraft), online = !chatDraft && values.payment_method === 'online_preview';
        paintCheckout(app, { kind: 'checkout', mode: mode(), lines, values, couponCode: checkoutCouponCode(lines), discount: checkoutCouponDiscount(lines, online), maintenance: cfg().maintenance, buyer: true }, keyFor(lines));
        const form = app.querySelector('[data-form="delivery-checkout"]');
        if (form)
            updateCouponSummary(form);
    }
    function handleCheckoutInput(e) {
        const target = e.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement))
            return;
        const form = target.form;
        if (form?.dataset.form === 'delivery-checkout' && state.page === 'checkout' && buyerScope())
            state.checkoutDraft = captureCheckout(form, !!state.chatOrderDraft);
    }
    function handleCheckoutSubmit(form, data) {
        if (form.dataset.form !== 'delivery-checkout')
            return false;
        if (!form.reportValidity())
            return true;
        const chatDraft = state.chatOrderDraft, quick = state.quickBuy, scope = buyerScope();
        state.checkoutDraft = captureCheckout(form, !!chatDraft);
        let f;
        try {
            f = checkoutSubmission(data, !!chatDraft);
        }
        catch (e) {
            toast(e instanceof Error ? e.message : 'Checkout unavailable.');
            return true;
        }
        const method = f.method;
        if (method !== 'cod_preview' && method !== 'online_preview') {
            toast('Choose a sample payment method.');
            return true;
        }
        if (method === 'online_preview' && f.simulation !== 'approved') {
            toast('Simulated payment ' + f.simulation + '. No order was created. Try again.');
            return true;
        }
        const sameAccount = () => !!scope && buyerScope() === scope;
        const sameView = () => sameAccount() && state.page === 'checkout' && form.isConnected && state.chatOrderDraft === chatDraft && state.quickBuy === quick;
        run(async () => {
            if (!sameView() || cfg().maintenance)
                throw Error('Checkout unavailable.');
            const lines = items().map(({ title, ...line }) => line);
            if (!lines.length)
                throw Error('Cart is empty.');
            const selected = couponFingerprint(lines);
            const guard = () => { try {
                return sameView() && selected === couponFingerprint(items());
            }
            catch {
                return false;
            } };
            const coupon = checkoutCouponParams(form, lines, method);
            const res = chatDraft ? await confirmChatOrder(chatDraft, { ...coupon, delivery_address: f.address, delivery_fee_quote: deliveryFee(f.address.district), preview_ack: f.previewAck }, guard, orderReceipt) :
                await mutate('checkout', { ...coupon, items: lines, delivery_address: f.address, payment_method: method, simulation_result: method === 'online_preview' ? 'approved' : null, preview_ack: f.previewAck, ...(method === 'cod_preview' ? { fulfillment_version: 1, delivery_fee_quote: deliveryFee(f.address.district) } : {}) }, null, guard, orderReceipt);
            if (!guard())
                return;
            const id = orderReceipt(res);
            clearCheckoutCoupon();
            if (chatDraft) {
                clearChatOrder();
                state.page = 'chat';
            }
            else {
                if (state.quickBuy)
                    state.quickBuy = null;
                else
                    state.cart = {};
                state.checkoutDraft = null;
                persist();
                state.page = 'account';
            }
            toast('Preview order #' + id + ' created. No money charged.');
            try {
                await refresh(sameAccount);
            }
            catch {
                if (sameAccount())
                    toast('Order created. Refresh to view it.');
            }
            if (sameAccount())
                requestRender();
        });
        return true;
    }
    function handleCheckoutChange(e) {
        handleCheckoutInput(e);
        const target = e.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement))
            return;
        const form = target.form;
        if (form?.dataset.form !== 'delivery-checkout' || !['payment_method', 'district'].includes(target.name))
            return;
        const data = new FormData(form), online = data.get('payment_method') === 'online_preview';
        const box = document.getElementById('checkoutSimulation');
        if (box)
            box.hidden = !online;
        const fee = online ? 0 : deliveryFee(data.get('district')), feeEl = document.getElementById('checkoutFee');
        if (feeEl)
            feeEl.textContent = fee === null ? 'Select district' : money(fee);
        updateCouponSummary(form);
    }
    return { mountCheckoutReview, handleCheckoutInput, handleCheckoutSubmit, handleCheckoutChange };
}
