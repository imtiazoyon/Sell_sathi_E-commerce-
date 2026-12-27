import { BASE, KEY } from '../config.js';
import { state } from './state.js';
import { session, currentAccess } from './account-session.js';
import { toast, requestRender } from './ui.js';
export async function rpc(n, args, account = false, retried=false) {
  const access = account ? await currentAccess(retried) : null;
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
  if(account&&!retried&&r.status===401)return rpc(n,args,account,true);
  if (!r.ok) throw new Error((j?.message || 'Connection unavailable').replace(/^Demo /,'Account '));
  return j;
}

export async function refresh() {
  if (!session || session.recovery) throw new Error('Please log in.');
  let next = await rpc('account_snapshot', {}, true);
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
  if (!session || session.recovery || !['buyer','admin'].includes(state.role)) throw Error('Please sign in.');
  let result = await rpc('account_action', {p_action: action, p_data: params, p_key: key}, true);
  state.pendingReq = null;
  return result;
}

export async function doAction(action, params, key = null) {
  const result = await mutate(action, params, key);
  toast('Changes saved.');
  try {
    await refresh();
    requestRender();
  } catch (e) {
    toast('Action completed, but refresh failed. Use Refresh.');
  }
  return result;
}
