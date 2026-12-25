import { state } from './state.js';
import { esc, money, pretty, run } from './ui.js';
import { doAction } from './api.js';
export function orderList(admin = false) {
  return state.data.orders.length
    ? state.data.orders
        .map(
          (o) =>
            '<div class="order"><div><b>Order #' +
            o.id +
            '</b> <span class="pill ' +
            (o.status === 'confirmed' ? 'success' : '') +
            '">' +
            esc(o.status) +
            '</span>'+(admin && o.buyer_name ? '<p class="muted">Buyer: '+esc(o.buyer_name)+'</p>' : '')+'<p class="muted">' +
            o.items.map((i) => esc(i.title) + ' × ' + i.quantity).join(', ') +
            '</p><p>' +
            money(o.total) +
            ' · ' +
            (o.paid ? 'Payment recorded (preview)' : 'Not paid') +
            '</p></div>' +
            (admin
              ? '<div class="row">' +
                (o.status === 'pending'
                  ? '<button data-order="' + o.id + '" data-action="confirm">Confirm</button>'
                  : o.status === 'confirmed' && !o.paid
                    ? '<button data-order="' +
                      o.id +
                      '" data-action="pay">Record preview payment</button>'
                    : '') +
                (o.status !== 'cancelled'
                  ? '<button class="danger" data-order="' +
                    o.id +
                    '" data-action="cancel">Cancel</button>'
                  : '') +
                '</div>'
              : '') +
            '</div>',
        )
        .join('')
    : '<p class="muted">No orders yet.</p>';
}

export function handleOrdersClick(e, d) {
  if (d.order) {
    if (confirm(pretty(d.action) + ' preview order #' + d.order + '?'))
      run(() =>
        doAction(d.action, {
          order_id: +d.order,
        }),
      );
    return true;
  }
  return false;
}
