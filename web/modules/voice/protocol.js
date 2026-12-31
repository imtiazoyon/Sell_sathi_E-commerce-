// Gemini Live: mono, little-endian PCM signed 16-bit input; 24 kHz output.
import { VOICE_MODEL } from '../core/ai-provider.js';
export const MODEL = VOICE_MODEL;
export const END_CALL_TOOL = 'end_demo_call';
export const MAX_CALL_MS = 300_000;
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
export function voiceSocketURL(token) {
    if (typeof token !== 'string' || !/^auth_tokens\/[A-Za-z0-9_-]{12,256}$/.test(token))
        throw Error('Invalid demo token.');
    return WS + '?access_token=' + encodeURIComponent(token);
}
export function encodePcm(samples) {
    const bytes = new Uint8Array(samples.length * 2), view = new DataView(bytes.buffer);
    for (let i = 0; i < samples.length; i++) {
        const x = Math.max(-1, Math.min(1, Number(samples[i]) || 0));
        view.setInt16(i * 2, Math.round(x * (x < 0 ? 32768 : 32767)), true);
    }
    let str = '';
    for (let i = 0; i < bytes.length; i++)
        str += String.fromCharCode(bytes[i]);
    return btoa(str);
}
export function decodePcm(base64) {
    if (typeof base64 !== 'string' || base64.length > 1_400_000)
        throw Error('Invalid provider audio.');
    const raw = atob(base64);
    if (raw.length % 2)
        throw Error('Invalid PCM size.');
    const floats = new Float32Array(raw.length / 2);
    for (let i = 0; i < floats.length; i++) {
        let x = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
        if (x & 0x8000)
            x -= 65536;
        floats[i] = x / 32768;
    }
    return floats;
}
export function audioFrame(samples, rate) {
    if (!Number.isInteger(rate) || rate < 8000 || rate > 96000 || !samples?.length || samples.length > rate)
        throw Error('Unsupported microphone format.');
    return { realtimeInput: { audio: { mimeType: 'audio/pcm;rate=' + rate, data: encodePcm(samples) } } };
}
const TOPICS = ['product', 'price', 'stock', 'variant', 'comparison', 'checkout', 'delivery', 'returns', 'support'];
const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x) ? x : undefined;
const isTopic = (x) => typeof x === 'string' && TOPICS.some(topic => topic === x);
const idValid = (x) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,256}$/.test(x);
const queryValid = (x) => typeof x === 'string' && x.length > 0 && x.length <= 80;
const integerBetween = (x, min, max) => typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max;
const objectEmpty = (x) => x === undefined || (!!record(x) && Object.keys(record(x)).length === 0);
export function readProviderMessage(message, allowShared = false, allowIdle = false, allowCatalog = false) {
    const envelope = record(message);
    if (!envelope)
        return {};
    const content = record(envelope.serverContent ?? envelope.server_content) ?? {};
    const parts = record(content.modelTurn ?? content.model_turn)?.parts ?? [];
    if (!Array.isArray(parts))
        throw Error('Invalid provider parts.');
    const audio = [];
    for (const rawPart of parts) {
        const part = record(rawPart);
        if (!part)
            continue;
        const item = record(part.inlineData ?? part.inline_data);
        if (!item)
            continue;
        const mime = item.mimeType ?? item.mime_type ?? '';
        if (typeof mime !== 'string' || !/^audio\/pcm(?:\s*;\s*rate\s*=\s*24000)?\s*$/i.test(mime))
            continue;
        audio.push(decodePcm(item.data));
    }
    const tool = record(envelope.toolCall ?? envelope.tool_call);
    const rawCalls = tool?.functionCalls ?? tool?.function_calls;
    let endRequest = null, sharedRequest = null, waitRequest = null, catalogRequests = null, unsupportedTool = false;
    if (rawCalls !== undefined) {
        if (allowCatalog && Array.isArray(rawCalls) && rawCalls.length >= 2 && rawCalls.length <= 3 && rawCalls.every((x) => record(x)?.name === 'find_market_products')) {
            const parsed = rawCalls.map((fc) => readProviderMessage({ toolCall: { functionCalls: [fc] } }, false, false, true));
            const requests = parsed.map(p => p.sharedRequest);
            if (parsed.every(p => !p.unsupportedTool) && requests.every((p) => p?.name === 'find_market_products') && new Set(requests.map(p => p.id)).size === parsed.length)
                catalogRequests = requests;
            else
                unsupportedTool = true;
        }
        else if (Array.isArray(rawCalls) && rawCalls.length === 1) {
            const fc = record(rawCalls[0]), args = record(fc?.args);
            if (fc && idValid(fc.id)) {
                if (fc.name === END_CALL_TOOL && objectEmpty(fc.args))
                    endRequest = { id: fc.id, name: END_CALL_TOOL };
                else if (allowIdle && fc.name === 'wait_demo_call' && objectEmpty(fc.args))
                    waitRequest = { id: fc.id, name: 'wait_demo_call' };
                else if (allowCatalog && fc.name === 'find_market_products' && args && Object.keys(args).every(k => ['query', 'mode', 'maxPrice'].includes(k)) && queryValid(args.query) && (args.mode === 'search' || args.mode === 'suggest') && (!Object.hasOwn(args, 'maxPrice') || integerBetween(args.maxPrice, 1, 100000000)))
                    sharedRequest = { id: fc.id, name: fc.name, args: { query: args.query, mode: args.mode, ...(integerBetween(args.maxPrice, 1, 100000000) ? { maxPrice: args.maxPrice } : {}) } };
                else if (allowShared && args) {
                    if (fc.name === 'search_public_catalog' && Object.keys(args).length === 1 && queryValid(args.query))
                        sharedRequest = { id: fc.id, name: fc.name, args: { query: args.query } };
                    else if (fc.name === 'remember_public_context' && Object.keys(args).length === 2 && Array.isArray(args.productIds) && args.productIds.length <= 3 && args.productIds.every((n) => integerBetween(n, 1, 2147483647)) && isTopic(args.topic))
                        sharedRequest = { id: fc.id, name: fc.name, args: { productIds: args.productIds, topic: args.topic } };
                    else
                        unsupportedTool = true;
                }
                else
                    unsupportedTool = true;
            }
            else
                unsupportedTool = true;
        }
        else
            unsupportedTool = true;
    }
    return { endRequest, ...(waitRequest ? { waitRequest } : {}), ...(sharedRequest ? { sharedRequest } : {}), ...(catalogRequests ? { catalogRequests } : {}), unsupportedTool, ready: Object.hasOwn(envelope, 'setupComplete') || Object.hasOwn(envelope, 'setup_complete'), interrupted: !!content.interrupted, turnComplete: !!(content.turnComplete ?? content.turn_complete), goAway: !!(envelope.goAway ?? envelope.go_away), error: !!envelope.error, audio };
}
