import { state } from './state.js';
import { money, pretty, esc, requestRender } from './ui.js';
import { pic } from './products.js';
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
      'Mock paid sales',
      money(
        state.data.orders
          .filter((o) => o.paid && o.status === 'confirmed')
          .reduce((a, o) => a + o.total, 0),
      ),
    ],
  ];
}

export function adminView() {
  if (state.role !== 'admin')
    return (
      '<div class="portal panel"><h1>Admin login required</h1><p class="muted">Buyer access cannot edit products or orders.</p><button class="primary" data-nav="login">Login</button>' +
      (state.saved.admin ? '<button data-switch="admin">Use saved admin code</button>' : '') +
      '</div>'
    );
  const rows = state.data.products.filter(
    (p) =>
      !state.adminQ ||
      [p.title, p.category, String(p.id)].some((t) =>
        String(t).toLowerCase().includes(state.adminQ.toLowerCase()),
      ),
  );
  return (
    '<section class="adminhead"><div><h1>SalesSathi Seller Center</h1><p>Admin workspace · test data only</p></div><div class="row"><button data-switch="buyer" ' +
    (!state.saved.buyer ? 'disabled' : '') +
    '>Open storefront</button><button data-nav="chat">Inbox</button><button data-logout>Logout</button></div></section><div class="metrics">' +
    metrics()
      .map(
        ([k, v]) => '<div class="metric"><small>' + k + '</small><strong>' + v + '</strong></div>',
      )
      .join('') +
    '</div><nav class="tabs">' +
    ['products', 'orders', 'agent', 'maintenance']
      .map(
        (t) =>
          '<button class="' +
          (state.adminTab === t ? 'selected' : '') +
          '" data-admin="' +
          t +
          '">' +
          pretty(t) +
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
              esc(p.title) +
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
        ? '<div class="panel"><h2>Orders</h2>' + orderList(true) + '</div>'
        : state.adminTab === 'agent'
          ? agentView()
          : maintenanceView())
  );
}

export function handleAdminClick(e, d) {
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
