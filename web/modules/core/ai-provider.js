// The browser never receives a provider key. The Controller normally owns
// the secure Gemini-only route. Private previews use an isolated same-origin
// assistant which never writes or reads shared chat history.
export const TEXT_MODEL = 'gemini-3.5-flash-lite';
export const VOICE_MODEL = 'models/gemini-live-1';
export const AI_TEXT_ENDPOINT = 'https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer';
export const AI_VOICE_ENDPOINT = 'https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/voice-demo';
export const PRIVATE_CHAT_ENDPOINT = '/api/qa/gemini-chat';
export const PRIVATE_CHAT_CONSENT = 'adult-public-qa-v1';
export function isPrivateAI() {
    return typeof document !== 'undefined' &&
        (!!document.querySelector('meta[name="salessathi-provider-mode"][content="private"]') ||
            document.location?.hostname === 'salessathi-market-qa.imtiazahmedoyon.workers.dev');
}
export function isProviderEnabled() {
    // This is the live persisted-chat/voice provider path. Never enable that
    // path in the shared-data preview, irrespective of any browser storage.
    return typeof document !== 'undefined' && !isPrivateAI() &&
        !document.querySelector('meta[name="salessathi-provider-mode"][content="disabled"]');
}
