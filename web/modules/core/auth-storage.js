export function asSessionEnvelope(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return null;
    const candidate = value;
    if (typeof candidate.access_token !== 'string' || !candidate.access_token ||
        typeof candidate.refresh_token !== 'string' || !candidate.refresh_token ||
        typeof candidate.expires_at !== 'number' || !Number.isFinite(candidate.expires_at) ||
        (candidate.recovery !== undefined && typeof candidate.recovery !== 'boolean'))
        return null;
    return { access_token: candidate.access_token, refresh_token: candidate.refresh_token, expires_at: candidate.expires_at,
        ...(candidate.recovery === undefined ? {} : { recovery: candidate.recovery }) };
}
// An unchanged storage read must not create a new in-memory owner identity.
// Private view caches intentionally invalidate on real token/session changes.
export function reuseSession(current, next) {
    if (current && next && current.access_token === next.access_token && current.refresh_token === next.refresh_token && current.expires_at === next.expires_at && !!current.recovery === !!next.recovery)
        return current;
    return next;
}
function decodeStored(value) {
    try {
        return asSessionEnvelope(JSON.parse(value || 'null'));
    }
    catch {
        return null;
    }
}
export function readStored(key, recoveryOnly = false) {
    try {
        const tab = decodeStored(sessionStorage.getItem(key));
        if (recoveryOnly || tab?.recovery)
            return tab;
        let value = localStorage.getItem(key);
        if (value === null && !localStorage.getItem(key + '-migrated') && tab) {
            localStorage.setItem(key, JSON.stringify(tab));
            value = JSON.stringify(tab);
        }
        localStorage.setItem(key + '-migrated', '1');
        sessionStorage.removeItem(key);
        return decodeStored(value);
    }
    catch {
        try {
            return decodeStored(sessionStorage.getItem(key));
        }
        catch {
            return null;
        }
    }
}
export function writeStored(key, value, recoveryOnly = false) {
    // Never persist additional fields left on a raw response object.
    const envelope = asSessionEnvelope(value);
    try {
        if (recoveryOnly || envelope?.recovery) {
            if (envelope)
                sessionStorage.setItem(key, JSON.stringify(envelope));
            else
                sessionStorage.removeItem(key);
            return;
        }
        localStorage.setItem(key + '-migrated', '1');
        if (envelope)
            localStorage.setItem(key, JSON.stringify(envelope));
        else
            localStorage.removeItem(key);
        sessionStorage.removeItem(key);
    }
    catch {
        try {
            if (envelope)
                sessionStorage.setItem(key, JSON.stringify(envelope));
            else
                sessionStorage.removeItem(key);
        }
        catch { }
    }
}
export async function lockRefresh(key, fn) {
    if (typeof globalThis.navigator?.locks?.request === 'function')
        return await navigator.locks.request('salessathi-refresh:' + key, fn);
    return await fn();
}
export function subject(token) {
    if (typeof token !== 'string')
        return null;
    try {
        const encoded = token.split('.')[1];
        if (!encoded)
            return null;
        const raw = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            const sub = raw.sub;
            return typeof sub === 'string' && sub ? sub : null;
        }
    }
    catch { }
    return null;
}
export function watchAccount(key) {
    window.addEventListener('storage', e => {
        if (e.key !== key)
            return;
        const old = decodeStored(e.oldValue), next = decodeStored(e.newValue);
        if (!old || !next || !subject(old.access_token) || subject(old.access_token) !== subject(next.access_token))
            location.reload();
    });
}
