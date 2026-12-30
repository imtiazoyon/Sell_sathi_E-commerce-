// Local speech-energy and conversation-turn guard. No transcription, recording,
// or extra provider request. Browser clock decides only while waiting for caller.
export const SILENCE_MS = 7000, HOLD_MS = 30000, RESPONSE_GRACE_MS = 20000;
export const IDLE_POLICY = 'silence-v1';
const MIN_RMS = .012, MIN_FRAMES = 2;
export function speechEnergy(samples) {
    if (!samples?.length)
        return false;
    let sum = 0;
    for (const sample of samples) {
        const n = Number(sample) || 0;
        sum += n * n;
    }
    return Math.sqrt(sum / samples.length) >= MIN_RMS;
}
export function createIdleGuard() {
    let enabled = false, lastActive = 0, lastVoice = -Infinity, streak = 0, pendingUntil = 0, holdUntil = 0, lastHoldVoice = -Infinity, respondingUntil = 0, wasProtected = false;
    function voice(now) { lastActive = now; lastVoice = now; pendingUntil = now + RESPONSE_GRACE_MS; holdUntil = 0; }
    return {
        ready(now) { enabled = true; lastActive = now; },
        frame(samples, now) { if (!enabled)
            return; if (speechEnergy(samples)) {
            if (++streak >= MIN_FRAMES)
                voice(now);
        }
        else
            streak = 0; },
        provider(now) { if (!enabled)
            return; respondingUntil = now + RESPONSE_GRACE_MS; lastActive = now; },
        interrupted(now) { if (!enabled)
            return; respondingUntil = 0; voice(now); },
        turnComplete(now) { if (!enabled)
            return; respondingUntil = 0; pendingUntil = 0; lastActive = now; streak = 0; },
        hold(now) {
            // One bounded hold per newly detected caller utterance; a provider cannot
            // repeatedly extend idle time without new user speech.
            if (!enabled || lastVoice <= lastHoldVoice || now - lastVoice > RESPONSE_GRACE_MS)
                return false;
            lastHoldVoice = lastVoice;
            holdUntil = now + HOLD_MS;
            pendingUntil = 0;
            lastActive = now;
            return true;
        },
        expired(now, { playing = false, toolBusy = false } = {}) {
            if (!enabled)
                return false;
            const protectedNow = playing || toolBusy || now < pendingUntil || now < holdUntil || now < respondingUntil;
            if (protectedNow) {
                wasProtected = true;
                lastActive = now;
                return false;
            }
            if (wasProtected) {
                wasProtected = false;
                lastActive = now;
            }
            return now - lastActive >= SILENCE_MS;
        }
    };
}
