export function createCart(p) {
    const { state, persist, clearCheckoutCoupon, clearChatOrder, exactProduct, canChoose, quantityOf, cartCount, mountCart, toast, closeModal, requestRender, app, cfg } = p;
    const input = () => { const e = document.getElementById('detailQty'); return e instanceof HTMLInputElement ? e : null; };
    function cartView() { mountCart(app, { products: state.data.products, cart: state.cart, maintenance: cfg().maintenance }); }
    function addToCart(id, qty = 1) {
        if (state.role !== 'buyer') {
            toast('Please log in as user to shop.');
            return false;
        }
        const p = exactProduct(state.data.products, id);
        const n = quantityOf(qty), key = p ? String(p.id) : '';
        if (!p || n === null || !canChoose(p, n, state.cart[key] || 0)) {
            toast('Choose a valid quantity within available stock.');
            return false;
        }
        state.cart[key] = (state.cart[key] || 0) + n;
        persist();
        const count = document.getElementById('cartCount');
        if (count)
            count.textContent = String(cartCount(state.cart));
        toast('Added to cart');
        return true;
    }
    function clearQuickBuy() {
        if (state.quickBuy) {
            state.quickBuy = null;
            state.checkoutDraft = null;
            clearCheckoutCoupon();
        }
    }
    function detailFeedback(text) {
        const status = document.querySelector('[data-product-status]');
        if (status)
            status.textContent = text;
    }
    function handleCartClick(_e, d) {
        if (d.add) {
            addToCart(+d.add);
            return true;
        }
        if (d.addDetail) {
            if (addToCart(+d.addDetail, input()?.value))
                closeModal();
            else
                detailFeedback('Choose a valid quantity within available stock, including items already in your cart.');
            return true;
        }
        if (d.buyDetail) {
            const p = exactProduct(state.data.products, d.buyDetail), qty = quantityOf(input()?.value);
            if (state.role !== 'buyer' || !p || qty === null || !canChoose(p, qty) || cfg().maintenance) {
                detailFeedback('Checkout unavailable. Check quantity and available stock.');
                return true;
            }
            clearChatOrder();
            clearQuickBuy();
            clearCheckoutCoupon();
            state.quickBuy = { id: p.id, quantity: qty, price: p.price };
            state.checkoutDraft = null;
            closeModal(true);
            state.page = 'checkout';
            requestRender();
            window.scrollTo(0, 0);
            return true;
        }
        if (d.remove) {
            if (state.role !== 'buyer' || !Object.hasOwn(state.cart, d.remove))
                return true;
            delete state.cart[d.remove];
            persist();
            requestRender();
            return true;
        }
        if (d.checkout !== undefined) {
            if (state.role !== 'buyer' || cfg().maintenance) {
                toast('Checkout unavailable.');
                return true;
            }
            clearChatOrder();
            clearQuickBuy();
            state.page = 'checkout';
            requestRender();
            window.scrollTo(0, 0);
            return true;
        }
        return false;
    }
    function handleCartChange(e) {
        const target = e.target;
        if (!(target instanceof HTMLInputElement))
            return false;
        if (target.dataset.qty) {
            const id = target.dataset.qty, p = exactProduct(state.data.products, id), v = quantityOf(target.value);
            if (state.role === 'buyer' && p && v !== null && canChoose(p, v)) {
                state.cart[String(p.id)] = v;
                persist();
                requestRender();
            }
            else {
                toast('Invalid quantity');
                target.value = String(state.cart[id] ?? '');
                requestRender();
            }
        }
        return false;
    }
    return { cartView, addToCart, clearQuickBuy, handleCartClick, handleCartChange };
}
