import { requestJson, textField } from './http-json.js';
const rec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function parseSnapshot(v) {
    const r = rec(v);
    if (!r || (r.role !== 'buyer' && r.role !== 'admin') || !Array.isArray(r.products) || typeof r.email !== 'string' || !r.email || !Array.isArray(r.orders) || !Array.isArray(r.audit))
        throw Error('Store data unavailable.');
    return { ...r, role: r.role, products: r.products, email: r.email, orders: r.orders, audit: r.audit };
}
export function createMarketApi(p) {
    const authorized = () => !!p.session() && !p.session()?.recovery;
    const check = (guard) => { if (!guard())
        throw Error('Account or view changed.'); };
    async function rpc(n, args, account = false, retried = false, guard = null) {
        if (!/^[a-z][a-z0-9_]{0,99}$/.test(n))
            throw Error('Invalid request.');
        const gen = p.generation(), valid = () => (!account || gen === p.generation() && authorized()) && (!guard || guard());
        check(valid);
        const access = account ? await p.currentAccess(retried) : null;
        check(valid);
        const r = await requestJson({ url: p.base + '/rest/v1/rpc/' + n, key: p.key, access, method: 'POST', payload: args }, p.fetcher);
        check(valid);
        if (account && !retried && r.status === 401)
            return rpc(n, args, account, true, valid);
        if (!r.ok)
            throw Error((textField(r.value, 'message') || 'Connection unavailable').replace(/^Demo /, 'Account '));
        return r.value;
    }
    async function refresh(guard = null) {
        if (!authorized())
            throw Error('Please log in.');
        const gen = p.generation(), valid = () => gen === p.generation() && authorized() && (!guard || guard());
        const next = parseSnapshot(await rpc('account_snapshot', {}, true, false, valid));
        check(valid);
        p.state().role = next.role;
        p.state().data = next;
        return next;
    }
    async function mutate(action, params, key = null, guard = null, validateReceipt = null) {
        const s = p.state(), gen = p.generation(), valid = () => gen === p.generation() && authorized() && (!guard || guard());
        if (!authorized() || (s.role !== 'buyer' && s.role !== 'admin'))
            throw Error('Please sign in.');
        check(valid);
        const finger = JSON.stringify([s.role, action, params]);
        if (!key) {
            if (s.pendingReq?.finger !== finger)
                s.pendingReq = { finger, key: p.requestKey() };
            key = s.pendingReq.key;
        }
        const result = await rpc('account_action', { p_action: action, p_data: params, p_key: key }, true, false, valid);
        check(valid);
        validateReceipt?.(result);
        if (s.pendingReq?.key === key)
            s.pendingReq = null;
        return result;
    }
    async function doAction(action, params, key = null) {
        const gen = p.generation(), result = await mutate(action, params, key);
        if (gen !== p.generation())
            return result;
        p.toast('Changes saved.');
        try {
            await refresh(() => gen === p.generation());
            p.render();
        }
        catch {
            if (gen === p.generation())
                p.toast('Action completed, but refresh failed. Use Refresh.');
        }
        return result;
    }
    return { rpc, refresh, mutate, doAction };
}
