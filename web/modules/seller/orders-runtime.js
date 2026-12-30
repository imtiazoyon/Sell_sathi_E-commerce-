export function createOrders(p) {
    const { state, subject, esc, money, pretty, run, toast, requestRender, mutate, refresh, decodeOrders, orderActions, current, label, asTime, amount, itemCaption, paintOrders } = p;
    const itemTitle = (i) => esc(itemCaption(i));
    function mountSellerOrders() {
        const host = document.querySelector('[data-seller-orders-host]');
        if (host && p.session() && !p.session()?.recovery && state.role === 'admin')
            paintOrders(host, decodeOrders(state.data.orders, 'admin'), 'admin');
    }
    const scope = () => { const session = p.session(); return session && !session.recovery && state.role && state.data.email ? JSON.stringify([p.generation(), subject(session.access_token), state.role, state.data.email]) : null; };
    const onOrders = () => state.page === 'account' || (state.role === 'admin' && state.page === 'admin' && state.adminTab === 'orders');
    const findOrder = (id) => state.role ? decodeOrders(state.data.orders, state.role)?.find(o => String(o.id) === String(id)) : undefined;
    // Export only the selected, authorized snapshot order (no other customers' data).
    function invoiceMarkup(o) {
        const ref = 'SS-DEMO-' + o.id, items = (o.items || []).map(i => '<tr><td>' + itemTitle(i) + '</td><td>' + esc(i.quantity) + '</td><td>' + money(i.price) + '</td><td>' + money(Number(i.quantity) * Number(i.price)) + '</td></tr>').join('');
        return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SalesSathi demo invoice ' + esc(ref) + '</title><style>body{font:16px system-ui,sans-serif;max-width:720px;margin:40px auto;padding:20px;color:#123a31}table{border-collapse:collapse;width:100%}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}aside{background:#f2f6f3;padding:16px;margin:16px 0}h1{font-size:24px}@media print{body{margin:0;padding:0}}</style></head><body><h1>SalesSathi Market · Demo invoice' + (o.paid ? ' / receipt' : '') + '</h1><p><b>' + esc(ref) + '</b> · Order #' + esc(o.id) + ' · ' + esc(asTime(o.created_at)) + '</p><aside>Preview document only. Not a tax invoice. No real payment or shipment. Use your browser print command to save PDF.</aside><p>Order: ' + esc(label(current(o))) + '<br>Payment: ' + (o.paid ? 'Recorded (demo)' : 'Not paid') + '<br>Refund: ' + esc(o.refund_status || 'none') + '</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>' + items + '</tbody></table><p>Item subtotal: ' + money(o.total) + (Number(o.discount_amount) > 0 ? '<br>Demo coupon ' + esc(o.coupon_code) + ': −' + money(o.discount_amount) : '') + '<br>Demo delivery fee: ' + money(o.delivery_fee || 0) + '<br><strong>Demo total: ' + money(amount(o)) + '</strong>' + (o.paid ? '<br>Demo collection recorded: ' + money(amount(o)) : '') + (o.refund_status === 'refunded_preview' ? '<br>Demo refund recorded: ' + money(amount(o)) : '') + '</p>' + (o.tracking_number ? '<p>Demo tracking: ' + esc(o.tracking_number) + '</p>' : '') + '</body></html>';
    }
    function downloadInvoice(o) {
        const url = URL.createObjectURL(new Blob([invoiceMarkup(o)], { type: 'text/html;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'SalesSathi-demo-invoice-' + o.id + '.html';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    function handleOrdersClick(_e, d) {
        if (!d.order)
            return false;
        const identity = scope();
        if (!identity || !onOrders())
            return true;
        const o = findOrder(d.order);
        if (!o || !state.role || !d.action || !orderActions(o, state.role).some(b => b.action === d.action))
            return true;
        if (d.action === 'invoice') {
            downloadInvoice(o);
            toast('Demo invoice downloaded. Open it to print or save as PDF.');
            return true;
        }
        const a = d.action === 'receive_return_damaged' ? 'receive_return' : d.action;
        if (confirm(pretty(d.action.replace(/_/g, '-')) + ' preview order #' + o.id + '? No real money or delivery.')) {
            // Recheck identity and authorized view before and after async mutation.
            const guard = () => scope() === identity && onOrders();
            run(async () => {
                const latest = guard() ? findOrder(o.id) : null;
                if (!latest || !state.role || !orderActions(latest, state.role).some(b => b.action === d.action))
                    return;
                await mutate(a, { order_id: o.id, ...(a === 'receive_return' ? { restock: d.action === 'receive_return' } : {}) }, null, guard);
                if (!guard())
                    return;
                toast('Changes saved.');
                try {
                    await refresh(guard);
                    if (guard())
                        requestRender();
                }
                catch {
                    if (guard())
                        toast('Action completed, but refresh failed. Use Refresh.');
                }
            });
        }
        return true;
    }
    return { mountSellerOrders, invoiceMarkup, handleOrdersClick };
}
