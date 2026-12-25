import { BASE, KEY } from './config.js';
import { state } from './state.js';
import { session, currentAccess } from './account-session.js';
import { toast, requestRender } from './ui.js';
export async function rpc(n, args, account = false) {
  const access = account ? await currentAccess() : null;
  const r = await fetch(BASE + '/rest/v1/rpc/' + n, {
    method: 'POST',
    headers: {
      apikey: KEY,
      ...(access ? { Authorization: 'Bearer '+access } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.message || 'Connection unavailable');
  return j;
}

export async function refresh() {
  if (!state.token && !session) throw new Error('Please log in.');
  let next = session ? await rpc('account_snapshot', {}, true) : await rpc('lab_snapshot', { p_token: state.token });
  if (!next || !Array.isArray(next.products)) throw new Error('Store data unavailable.');
  state.role = next.role;
  state.data = next;
  return next;
}

export async function mutate(action, params, key = null) {
  const finger = JSON.stringify([state.role, action, params]);
  if (!key) {
    if (state.pendingReq?.finger !== finger)
      state.pendingReq = {
        finger,
        key: crypto.randomUUID(),
      };
    key = state.pendingReq.key;
  }
  let result = await rpc(session ? 'account_action' : 'lab_action', {
    ...(session ? {} : { p_token: state.token }),
    p_action: action, p_data: params, p_key: key,
  }, !!session);
  state.pendingReq = null;
  return result;
}

export async function doAction(action, params, key = null) {
  const result = await mutate(action, params, key);
  toast('Test action completed.');
  try {
    await refresh();
    requestRender();
  } catch (e) {
    toast('Action completed, but refresh failed. Use Refresh.');
  }
  return result;
}
