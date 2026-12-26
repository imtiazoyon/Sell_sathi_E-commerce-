import {itemNet} from './analytics.js';
import { pretty, esc, money, requestRender, run, toast } from '../core/ui.js';
import { state } from '../core/state.js';
import { product } from '../storefront/products.js';
import { cfg } from './settings.js';
import { mutate, refresh } from '../core/api.js';
export function agentView() {
  return (
    '<div class="panel"><h2>Quick actions <span class="pill">Rules only · not AI</span></h2><p class="muted">Use fixed sales/stock commands or shortcuts. Review and approve proposed changes. For natural conversation, use the Owner Agent in SalesSathi.</p><div class="row" style="margin-top:12px">' +
    ['sales', 'low stock', 'pending orders', 'restock']
      .map((x) => '<button data-ask="' + x + '">' + pretty(x) + '</button>')
      .join('') +
    '</div><div class="chatbox">' +
    (state.chat.length
      ? state.chat
          .slice(-16)
          .map(
            (m) => '<div class="bubble ' + (m.mine ? 'mine' : '') + '">' + esc(m.text) + '</div>',
          )
          .join('')
      : '<div class="bubble">Hi! Try “এই মাসের বিক্রি”, “কম স্টক” or “price #1 1500”.</div>') +
    '</div>' +
    (state.draft
      ? '<div class="callout"><b>Review action:</b> ' +
        esc(state.draft.description) +
        '<div class="row" style="margin-top:8px"><button class="primary" data-approve>Approve change</button><button data-reject>Cancel</button></div></div>'
      : '') +
    '<form data-form="agent" class="agent-form"><input required maxlength="500" name="question" placeholder="Enter a command…"><button class="primary">Send</button></form><small>Commands: price #1 1500 · stock #1 12 · hide #1 · show #1 · confirm #1 · cancel #1 · pay #1 · add: Name | category | price | stock · banner: Title | Subtitle · maintenance on/off. IDs are shown in Products / Orders.</small></div>'
  );
}

export function askAgent(raw) {
  let q = raw
    .trim()
    .toLowerCase()
    .replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
  state.chat.push({
    mine: true,
    text: raw,
  });
  state.draft = null;
  let msg = '';
  let m = q.match(/^(price|দাম|stock|স্টক)\s*#?(\d+)\s+(\d+)$/);
  let a = q.match(/^(hide|show)\s*#?(\d+)$/);
  let o = q.match(/^(confirm|cancel|pay|কনফার্ম|বাতিল)\s*#?(\d+)$/);
  if (m) {
    const p = product(+m[2]);
    if (!p) msg = 'Product not found.';
    else {
      const val = Number(m[3]),
        isPrice = ['price', 'দাম'].includes(m[1]);
      if (
        !Number.isSafeInteger(val) ||
        val < (isPrice ? 1 : 0) ||
        val > (isPrice ? 100000000 : 100000)
      )
        msg = 'Invalid value.';
      else {
        const d = {
          id: p.id,
          revision: p.revision,
          title: p.title,
          category: p.category,
          description: p.description,
          price: isPrice ? val : p.price,
          stock: isPrice ? p.stock : val,
        };
        state.draft = {
          action: 'product_edit',
          data: d,
          description:
            p.title +
            ': ' +
            (isPrice
              ? 'price ' + money(p.price) + ' → ' + money(val)
              : 'stock ' + p.stock + ' → ' + val),
          key: crypto.randomUUID(),
        };
      }
    }
  } else if (a) {
    const p = product(+a[2]);
    if (p)
      state.draft = {
        action: 'product_hide',
        data: {
          id: p.id,
          revision: p.revision,
          active: a[1] === 'show',
        },
        description: a[1] + ' ' + p.title,
        key: crypto.randomUUID(),
      };
    else msg = 'Product not found.';
  } else if (o) {
    const order = state.data.orders.find((z) => z.id === +o[2]);
    const action =
      {
        কনফার্ম: 'confirm',
        বাতিল: 'cancel',
      }[o[1]] || o[1];
    const invalid=order?.fulfillment_version===1&&((action==='confirm'&&order.fulfillment_status!=='pending')||(action==='cancel'&&!['pending','confirmed','packed'].includes(order.fulfillment_status))||(action==='pay'&&(order.fulfillment_status!=='delivered'||order.paid)));
    if(invalid)msg='Order status does not allow this action. Open Orders to review the fulfillment stage.';
    else if (order)
      state.draft = {
        action,
        data: {
          order_id: order.id,
        },
        description: action + ' preview order #' + order.id,
        key: crypto.randomUUID(),
      };
    else msg = 'Order not found.';
  } else if (/^maintenance\s+(on|off)$/.test(q)) {
    state.draft = {
      action: 'site_update',
      data: {
        ...cfg(),
        maintenance: q.endsWith('on'),
      },
      description: q.endsWith('on') ? 'Pause checkout' : 'Resume checkout',
      key: crypto.randomUUID(),
    };
  } else if (/^banner\s*:/i.test(raw)) {
    const parts = raw
      .slice(raw.indexOf(':') + 1)
      .split('|')
      .map((x) => x.trim());
    if (parts.length === 2 && parts[0] && parts[1])
      state.draft = {
        action: 'site_update',
        data: {
          ...cfg(),
          hero_title: parts[0],
          hero_subtitle: parts[1],
        },
        description: 'Set storefront banner to ' + parts[0],
        key: crypto.randomUUID(),
      };
    else msg = 'Use banner: Title | Subtitle';
  } else if (/^(add|পণ্য যোগ)\s*:/i.test(raw)) {
    const p = raw
      .slice(raw.indexOf(':') + 1)
      .split('|')
      .map((x) => x.trim());
    const price = Number(p[2]),
      stock = Number(p[3]);
    if (
      p.length === 4 &&
      p[0] &&
      p[1] &&
      Number.isInteger(price) &&
      price > 0 &&
      Number.isInteger(stock) &&
      stock >= 0
    ) {
      state.draft = {
        action: 'product_add',
        data: {
          title: p[0],
          category: p[1],
          price,
          stock,
          description: 'Created through Business Agent',
        },
        description: 'Add ' + p[0] + ' at ' + money(price) + ' · stock ' + stock,
        key: crypto.randomUUID(),
      };
    } else msg = 'Use: add: Name | category | price | stock';
  } else if (/আজ|গত মাস|last month|today/.test(q))
    msg = 'That reporting period is not available yet.';
  else if (/বিক্রি|sales|revenue|সেল/.test(q)) {
    const paid = state.data.orders.filter((o) => o.paid && o.status === 'confirmed');
    msg =
      'Recorded order value (preview): ' +
      money(paid.reduce((n, o) => n + itemNet(o), 0)) +
      ' · ' +
      paid.length +
      ' orders with preview payments recorded.';
  } else if (/pending|পেন্ডিং|অর্ডার/.test(q))
    msg = state.data.orders.filter((o) => o.status === 'pending').length + ' orders pending.';
  else if (/restock|রিস্টক|কিনতে/.test(q))
    msg =
      'Low-stock alerts are available, but there is not yet enough real sales history for reliable forecasting. No products will be bought automatically.';
  else if (/stock|স্টক|inventory/.test(q)) {
    const low = state.data.products.filter((p) => p.active && p.stock <= 5);
    msg =
      'Low stock: ' +
      low.length +
      ' products. ' +
      low
        .slice(0, 8)
        .map((p) => '#' + p.id + ' ' + p.title + ' (' + p.stock + ')')
        .join(', ');
  } else
    msg =
      'I can answer sales, stock, pending orders or propose the listed product/order commands. No action was taken.';
  if (state.draft)
    msg = 'I prepared a proposed change. Review it before approving. Nothing has changed yet.';
  state.chat.push({
    mine: false,
    text: msg,
  });
  requestRender();
}

export function handleAgentClick(e, d) {
  if (d.ask) {
    askAgent(d.ask);
    return true;
  }
  if (d.reject !== undefined) {
    state.draft = null;
    state.chat.push({
      mine: false,
      text: 'Cancelled. No change made.',
    });
    requestRender();
    return true;
  }
  if (d.approve !== undefined && state.draft) {
    const a = state.draft;
    run(async () => {
      await mutate(a.action, a.data, a.key);
      state.draft = null;
      state.chat.push({
        mine: false,
        text: 'Approved action completed.',
      });
      try {
        await refresh();
      } catch {
        toast('Action completed. Refresh to see changes.');
      }
      requestRender();
    });
    return true;
  }
  return false;
}

export function handleAgentSubmit(f, d) {
  if (f.dataset.form === 'agent') {
    run(async () => {
      await refresh();
      askAgent(String(d.get('question')));
    });
    return true;
  }
  return false;
}
