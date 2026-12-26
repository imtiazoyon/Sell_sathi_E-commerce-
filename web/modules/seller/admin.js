import {couponAdminView} from './coupons.js';
import {analyticsView,itemNet,handleAnalyticsClick} from './analytics.js';
import { state } from '../core/state.js';
import { money, pretty, esc, requestRender } from '../core/ui.js';
import { pic,variantLabel } from '../storefront/products.js';
import { orderList } from './orders.js';
import { agentView } from './agent.js';
import { maintenanceView } from './settings.js';
export function metrics() {
  const active = state.data.products.filter((p) => p.active);
  return [
    ['Active products', active.length],
    ['Stock units', active.reduce((a, p) => a + p.stock, 0)],
    ['Pending orders', state.data.orders.filter((o) => o.status === 'pending').length],
    [
      'Recorded order value (preview)',
      money(
        state.data.orders
          .filter((o) => o.paid && o.status === 'confirmed')
          .reduce((a, o) => a + itemNet(o), 0),
      ),
    ],
  ];
}

export function adminView() {
  if (state.role !== 'admin')
    return (
      '<div class="portal panel"><h1>Seller access required</h1><p class="muted">This section is available only to authorized sellers.</p><button class="primary" data-nav="account">My account</button></div>'
    );
  const rows = state.data.products.filter(
    (p) =>
      !state.adminQ ||
      [p.title, p.category, String(p.id),variantLabel(p)].some((t) =>
        String(t).toLowerCase().includes(state.adminQ.toLowerCase()),
      ),
  );
  return (
    '<section class="adminhead"><div><h1>SalesSathi Seller Center</h1><p>Manage your catalog, orders and customer support</p></div><div class="row"><button data-nav="store">Open storefront</button><button data-nav="chat">Inbox</button><button data-logout>Logout</button></div></section><div class="metrics">' +
    metrics()
      .map(
        ([k, v]) => '<div class="metric"><small>' + k + '</small><strong>' + v + '</strong></div>',
      )
      .join('') +
    '</div><nav class="tabs">' +
    ['products', 'orders', 'analytics', 'coupons', 'agent', 'maintenance']
      .map(
        (t) =>
          '<button class="' +
          (state.adminTab === t ? 'selected' : '') +
          '" data-admin="' +
          t +
          '">' +
          (t==='agent'?'Quick actions':pretty(t)) +
          '</button>',
      )
      .join('') +
    '</nav>' +
    (state.adminTab === 'products'
      ? '<div class="panel"><div class="section-head"><h2>Products</h2><button class="primary" data-new-product>+ Upload product</button></div><form data-form="adminsearch" class="row" style="margin-bottom:12px"><input name="q" placeholder="Search products / SKU" value="' +
        esc(state.adminQ) +
        '"><button>Search</button></form><p class="muted">' +
        rows.length +
        ' records</p><div class="tablewrap"><table><thead><tr><th>SKU</th><th>Product</th><th>Price</th><th>Stock</th><th>Visibility</th><th>Actions</th></tr></thead><tbody>' +
        rows
          .slice(0, state.adminLimit)
          .map(
            (p) =>
              '<tr><td>#' +
              p.id +
              '</td><td>' +
              pic(p) +
              ' ' +
              esc(p.title) + (variantLabel(p)?'<small class="muted">'+esc(variantLabel(p))+'</small>':'') +
              '</td><td>' +
              money(p.price) +
              '</td><td>' +
              p.stock +
              '</td><td>' +
              (p.active ? 'Active' : 'Hidden') +
              '</td><td><button data-edit="' +
              p.id +
              '">Edit</button> <button data-visibility="' +
              p.id +
              '">' +
              (p.active ? 'Hide' : 'Show') +
              '</button> <button class="danger" data-delete="' +
              p.id +
              '">Delete</button></td></tr>',
          )
          .join('') +
        '</tbody></table></div>' +
        (rows.length > state.adminLimit ? '<button data-adminmore>Load more</button>' : '') +
        '</div>'
      : state.adminTab === 'orders'
        ? '<div class="panel"><div class="section-head"><h2>Orders</h2><button data-refresh>Refresh orders</button></div>' + orderList(true) + '</div>'
        : state.adminTab === 'analytics' ? analyticsView(state.data) : state.adminTab === 'coupons' ? couponAdminView() : state.adminTab === 'agent'
          ? agentView()
          : maintenanceView())
  );
}

export function handleAdminClick(e, d) {
  if(state.role==='admin'&&handleAnalyticsClick(d,requestRender))return true;
  if (d.admin) {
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

export function handleAdminSubmit(f, d) {
  if (f.dataset.form === 'adminsearch') {
    state.adminQ = String(d.get('q')).trim();
    state.adminLimit = 20;
    requestRender();
    return true;
  }
  return false;
}
