// The browser does not call a text provider directly. The Controller owns
// the secure Gemini-only model route and decides whether it is enabled.
export const TEXT_MODEL = 'gemini-3.5-flash-lite';
export const VOICE_MODEL = 'models/gemini-live-1';
export const AI_TEXT_ENDPOINT = 'https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer';
export const AI_VOICE_ENDPOINT = 'https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/voice-demo';
export function isProviderEnabled() {
    // Private shared-data QA must never use real provider calls. Separate
    // host and build marker independently fail closed; no local persisted flag.
    return typeof document !== 'undefined' &&
        !document.querySelector('meta[name="salessathi-provider-mode"][content="disabled"]') &&
        document.location?.hostname !== 'salessathi-market-qa.imtiazahmedoyon.workers.dev';
}
