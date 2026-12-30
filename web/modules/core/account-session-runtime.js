import { reuseSession, subject, asSessionEnvelope } from './auth-storage.js';
import { requestJson, textField } from './http-json.js';
export class AuthError extends Error {
    code;
    status;
    constructor(message, code, status) {
        super(message);
        this.code = code;
        this.status = status;
        this.name = 'AuthError';
    }
}
const rec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function cleanSession(raw, now, recovery = false) {
    const d = rec(raw);
    if (!d || typeof d.access_token !== 'string' || !d.access_token || typeof d.refresh_token !== 'string' || !d.refresh_token)
        throw new AuthError('Email verification required.', 'email_not_confirmed', 400);
    const exp = Number(d.expires_at) || Math.floor(now / 1000) + Number(d.expires_in || 3600);
    if (!Number.isFinite(exp) || exp <= 0)
        throw new AuthError('Invalid session.', 'invalid_session', 400);
    return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: exp, recovery };
}
export function friendly(e) {
    const x = rec(e);
    if (x?.code === 'email_not_confirmed')
        return 'Verify your email first. Check your inbox and spam folder.';
    if (x?.code === 'invalid_credentials')
        return 'Incorrect email or password.';
    if (x?.status === 429)
        return 'Too many attempts. Please wait and try again.';
    if (x?.code === 'email_address_not_authorized')
        return 'Email delivery is not enabled for this address yet. Contact support.';
    if (x?.code === 'weak_password')
        return 'Use a stronger password.';
    return e instanceof AuthError ? 'Could not complete authentication. Check your details and try again.' : e instanceof Error ? e.message : 'Connection unavailable. Try again.';
}
export function createAccountSession(p) {
    let current = p.read(), generation = 0, refreshPromise = null;
    const publish = (value) => { current = value; p.changed(current, generation); };
    publish(current);
    function saveSession(value, refreshingSameAccount = false) {
        const normalized = asSessionEnvelope(value);
        if (value !== null && !normalized)
            throw new AuthError('Invalid session.', 'invalid_session', 400);
        if (!refreshingSameAccount) {
            generation++;
            refreshPromise = null;
        }
        publish(normalized);
        p.write(normalized);
    }
    function checked(value) {
        const a = subject(current?.access_token), b = subject(value?.access_token);
        if (a && b && a !== b) {
            p.reload();
            throw new AuthError('Account changed.', 'invalid_session', 401);
        }
        if (current && !value) {
            generation++;
            refreshPromise = null;
            publish(null);
        }
        return reuseSession(current, value);
    }
    async function authRequest(path, data, access = null, method = 'POST') {
        const r = await requestJson({ url: p.base + '/auth/v1/' + path, key: p.key, access, method, payload: data }, p.fetcher);
        if (!r.ok)
            throw new AuthError(textField(r.value, 'msg', 'message') || 'Authentication unavailable. Try again.', textField(r.value, 'error_code', 'code') || '', r.status);
        return r.value;
    }
    async function signIn(email, password) {
        const before = generation, j = await authRequest('token?grant_type=password', { email, password });
        if (before !== generation)
            throw new AuthError('Account changed.', 'invalid_session', 401);
        saveSession(cleanSession(j, p.now()));
    }
    async function signUp(name, email, password) {
        const d = rec(await authRequest('signup?redirect_to=' + encodeURIComponent(p.redirect()), { email, password, data: { name } }));
        if (d?.access_token)
            throw new AuthError('Email confirmation is not enabled in the project.', 'verification_disabled', 409);
    }
    const recover = (email) => authRequest('recover?redirect_to=' + encodeURIComponent(p.redirect()), { email });
    const resend = (email) => authRequest('resend?redirect_to=' + encodeURIComponent(p.redirect()), { type: 'signup', email });
    const invalid = () => new AuthError('Session ended.', 'invalid_session', 401);
    async function currentAccess(force = false) {
        publish(checked(p.read()));
        if (!current)
            throw invalid();
        if (!force && current.expires_at > p.now() / 1000 + 60)
            return current.access_token;
        if (refreshPromise)
            return refreshPromise;
        const old = current, gen = generation;
        const valid = () => gen === generation;
        let task;
        task = p.lock(async () => {
            try {
                if (!valid())
                    throw invalid();
                const before = checked(p.read());
                if (!before || !valid())
                    throw invalid();
                if (before.refresh_token !== old.refresh_token) {
                    publish(before);
                    return before.access_token;
                }
                const j = await authRequest('token?grant_type=refresh_token', { refresh_token: old.refresh_token });
                if (!valid())
                    throw invalid();
                const latest = checked(p.read());
                if (!latest || !valid())
                    throw invalid();
                if (latest.refresh_token !== old.refresh_token) {
                    publish(latest);
                    return latest.access_token;
                }
                const fresh = cleanSession(j, p.now(), !!old.recovery);
                if (subject(old.access_token) && subject(fresh.access_token) !== subject(old.access_token))
                    throw invalid();
                saveSession(fresh, true);
                return fresh.access_token;
            }
            catch (e) {
                if (!valid())
                    throw e;
                const latest = checked(p.read());
                if (!valid())
                    throw e;
                if (latest && latest.refresh_token !== old.refresh_token) {
                    publish(latest);
                    return latest.access_token;
                }
                if (latest?.refresh_token === old.refresh_token && e instanceof AuthError && (['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'invalid_grant'].includes(e.code) || e.status === 401))
                    saveSession(null);
                throw e;
            }
        });
        refreshPromise = task;
        try {
            return await task;
        }
        finally {
            if (refreshPromise === task)
                refreshPromise = null;
        }
    }
    async function logoutAccount() {
        const old = p.read();
        saveSession(null);
        if (!old)
            return;
        try {
            await authRequest('logout?scope=local', null, old.access_token);
        }
        catch { }
    }
    function handleRedirect(hash, search, clear) {
        const q = new URLSearchParams(hash.slice(1)), other = new URLSearchParams(search);
        if (!q.has('access_token') && !q.has('error') && !other.has('error'))
            return null;
        clear();
        if (q.has('error') || other.has('error'))
            return 'error';
        if (q.has('access_token') && q.has('refresh_token')) {
            try {
                const next = cleanSession({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_at: q.get('expires_at'), expires_in: q.get('expires_in') }, p.now(), q.get('type') === 'recovery');
                saveSession(next);
                return next.recovery ? 'recovery' : 'confirmed';
            }
            catch {
                return 'error';
            }
        }
        return 'error';
    }
    async function updatePassword(password) {
        if (!current?.recovery)
            throw invalid();
        const before = generation, access = await currentAccess();
        if (before !== generation || !current?.recovery)
            throw invalid();
        await authRequest('user', { password }, access, 'PUT');
        if (before !== generation)
            throw invalid();
        await logoutAccount();
    }
    return { saveSession, signIn, signUp, recover, resend, currentAccess, logoutAccount, handleRedirect, updatePassword };
}
