export const validCallId = (id) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function createCallRecords(BASE, KEY) {
    async function recordRPC(name, args, access, fetcher = fetch) {
        if (!validCallId(args.p_call) || typeof access !== 'string' || !access)
            throw Error('Call record unavailable.');
        const res = await fetcher(BASE + '/rest/v1/rpc/' + name, { method: 'POST', keepalive: true, cache: 'no-store', headers: { apikey: KEY, Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
        if (!res.ok)
            throw Error('Call record unavailable.');
        return res.json();
    }
    const recordCallStart = (id, access, fetcher) => recordRPC('market_voice_call_start', { p_call: id }, access, fetcher);
    const recordCallEnd = (id, access, outcome, fetcher) => recordRPC('market_voice_call_end', { p_call: id, p_outcome: outcome }, access, fetcher);
    return { recordCallStart, recordCallEnd };
}
export function callOutcome(c, message) {
    if (c?.ending && message === 'AI ended the call.')
        return 'ai_ended';
    if (message === 'Five-minute demo limit reached.' || message === '৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।')
        return 'timeout';
    if (message === 'Call ended.')
        return 'user_ended';
    return 'disconnected';
}
export function callDuration(seconds) {
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 300)
        return 'Duration unknown';
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
