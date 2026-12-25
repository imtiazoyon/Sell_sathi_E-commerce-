import { state, persist } from './state.js';
import { rpc, refresh } from './api.js';
import { requestRender, toast, showModal, esc, run } from './ui.js';
import { orderList } from './orders.js';
export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');

export function setToken(t) {
  state.token = t;
  state.saved.token = t;
  persist();
}

export async function login(t, expected) {
  const d = await rpc('lab_snapshot', {
    p_token: t,
  });
  if (d.role !== expected) throw new Error('This is not a ' + expected + ' access code.');
  setToken(t);
  state.data = d;
  state.role = d.role;
  state.cart = {};
  state.pendingReq = null;
  persist();
  state.page = state.role === 'admin' ? 'admin' : 'store';
  requestRender();
}

export async function createWorkspace() {
  const a = randomToken(),
    b = randomToken();
  await rpc('lab_open', {
    p_admin: a,
    p_buyer: b,
  });
  state.saved = {
    admin: a,
    buyer: b,
    token: b,
  };
  state.token = b;
  state.cart = {};
  state.pendingReq = null;
  persist();
  await refresh();
  state.page = 'store';
  requestRender();
  showCredentials();
  toast('Your isolated 7-day demo workspace is ready.');
}

export function showCredentials() {
  if (!state.saved.admin || !state.saved.buyer) {
    toast('Create a demo workspace to receive both access codes.');
    return;
  }
  showModal(
    '<h2>Your private demo logins</h2><p class="callout">Save these test access codes privately; they expire after 7 days. Anyone with a code can access that role in your isolated fake store. Never use real personal or payment data.</p><div class="form"><label>Admin access code<div class="code">' +
      esc(state.saved.admin) +
      '</div></label><button data-copy="admin">Copy admin code</button><label>User access code<div class="code">' +
      esc(state.saved.buyer) +
      '</div></label><button data-copy="buyer">Copy user code</button><button class="primary" data-close>Start shopping</button></div>',
  );
}

export function loginView() {
  return (
    '<div class="portal panel"><h1>Welcome to SalesSathi Market</h1><p class="muted">Choose your role to access the demonstration store. Roles are checked on the server.</p><div class="callout">Test lab only: create a private isolated workspace with 500 products, an admin code and a buyer code. Codes expire after 7 days. No real payments, deliveries, or personal data.</div><button class="primary" data-create>Start new demo workspace</button><div class="login-grid"><form class="panel form" data-form="login" data-role="buyer"><h3>User login</h3><p class="muted">Browse, discover related products, buy with mock checkout.</p><label>User access code<input name="code" type="password" autocomplete="off" required></label><button class="primary">Log in as user</button>' +
    (state.saved.buyer
      ? '<button type="button" data-switch="buyer">Use saved demo buyer</button>'
      : '') +
    '</form><form class="panel form" data-form="login" data-role="admin"><h3>Admin login</h3><p class="muted">Product upload, inventory, orders and agent.</p><label>Admin access code<input name="code" type="password" autocomplete="off" required></label><button class="primary">Log in as admin</button>' +
    (state.saved.admin
      ? '<button type="button" data-switch="admin">Use saved demo admin</button>'
      : '') +
    '</form></div></div>'
  );
}

export function accountView() {
  return (
    '<div class="panel"><h1>My account</h1><p class="muted">' +
    (state.role === 'buyer' ? 'Demo buyer' : 'Demo administrator') +
    ' · Seven-day test session</p><div class="row" style="margin-top:15px">' +
    (state.saved.admin ? '<button class="primary" data-switch="admin">Admin login</button>' : '') +
    (state.saved.buyer ? '<button data-switch="buyer">User login</button>' : '') +
    (state.saved.admin && state.saved.buyer
      ? '<button data-codes>View my test codes</button>'
      : '') +
    '<button class="danger" data-logout>Logout</button></div></div><div class="panel"><h2>My test orders</h2>' +
    orderList() +
    '</div>'
  );
}

export function handleAuthClick(e, d) {
  if (d.create !== undefined) {
    run(createWorkspace);
    return true;
  }
  if (d.switch) {
    run(() => login(state.saved[d.switch], d.switch));
    return true;
  }
  if (d.codes !== undefined) {
    showCredentials();
    return true;
  }
  if (d.copy) {
    navigator.clipboard
      ?.writeText(state.saved[d.copy])
      .then(() => toast('Copied. Keep this code private.'))
      .catch(() => toast('Copy the displayed code manually.'));
    return true;
  }
  if (d.logout !== undefined) {
    state.token = null;
    state.role = null;
    delete state.saved.token;
    state.data = {
      products: [],
      orders: [],
      audit: [],
    };
    state.cart = {};
    state.chat = [];
    state.draft = null;
    state.pendingReq = null;
    persist();
    state.page = 'login';
    requestRender();
    return true;
  }
  return false;
}

export function handleAuthSubmit(f, d) {
  if (f.dataset.form === 'login') {
    run(() => login(String(d.get('code')).trim(), f.dataset.role));
    return true;
  }
  return false;
}
