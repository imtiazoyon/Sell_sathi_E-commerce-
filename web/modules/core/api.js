import { BASE, KEY } from '../config.js';
import {requestJson,textField} from './http-json.js';
import { state } from './state.js';
import { session, currentAccess } from './account-session.js';
import { toast, requestRender } from './ui.js';
export async function rpc(n, args, account = false, retried=false, guard=null) {
  const access = account ? await currentAccess(retried) : null;
  if(guard&&!guard())throw Error('Account or view changed.');
  const r = await requestJson({url:BASE+'/rest/v1/rpc/'+n,key:KEY,access,method:'POST',payload:args});
  if(guard&&!guard())throw Error('Account or view changed.');
  if(account&&!retried&&r.status===401)return rpc(n,args,account,true,guard);
  if (!r.ok) throw new Error((textField(r.value,'message') || 'Connection unavailable').replace(/^Demo /,'Account '));
  return r.value;
}

export async function refresh(guard=null) {
  if (!session || session.recovery) throw new Error('Please log in.');
  let next = await rpc('account_snapshot', {}, true,false,guard);
  if (!next || !Array.isArray(next.products)) throw new Error('Store data unavailable.');
  state.role = next.role;
  state.data = next;
  return next;
}

export async function mutate(action, params, key = null, guard=null,validateReceipt=null) {
  if(guard&&!guard())throw Error('Account or view changed.');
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
  let result = await rpc('account_action', {p_action: action, p_data: params, p_key: key}, true,false,guard);
  if(validateReceipt)validateReceipt(result);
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
