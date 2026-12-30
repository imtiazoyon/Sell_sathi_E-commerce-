export async function requestJson(input, fetcher = globalThis.fetch) {
    const { url, key, access, method, payload } = input;
    const r = await fetcher(url, {
        method, cache: 'no-store',
        headers: { apikey: key, 'Content-Type': 'application/json', ...(access ? { Authorization: 'Bearer ' + access } : {}) },
        ...(payload === null ? {} : { body: JSON.stringify(payload) })
    });
    const value = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, value };
}
export function textField(input, ...keys) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return undefined;
    const fields = input;
    for (const key of keys) {
        const value = fields[key];
        if (typeof value === 'string' && value)
            return value;
    }
    return undefined;
}
