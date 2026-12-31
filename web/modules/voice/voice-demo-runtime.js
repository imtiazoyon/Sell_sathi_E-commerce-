import { createIdleGuard, IDLE_POLICY } from './idle-guard.js';
import { validCallId, callOutcome } from './call-records-runtime.js';
import { outputIcons } from './audio-output.js';
import { MODEL, MAX_CALL_MS, voiceSocketURL, audioFrame, readProviderMessage } from './protocol.js';
import { AI_VOICE_ENDPOINT, isProviderEnabled } from '../core/ai-provider.js';
const MINT = AI_VOICE_ENDPOINT;
const CONTEXT = MINT.replace(/voice-demo$/, 'voice-context');
const rec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
const numeric = (v) => typeof v === 'number' && Number.isFinite(v);
export function parseVoiceSession(value, now, routed) {
    const data = rec(value), setup = rec(data?.setup);
    if (!data || !setup || setup.model !== MODEL || !numeric(data.expiresAt) || data.expiresAt <= now || data.expiresAt > now + MAX_CALL_MS + 1000 || !numeric(data.newSessionExpiresAt) || data.newSessionExpiresAt <= now)
        throw Error('Voice session expired or invalid.');
    const tools = Array.isArray(setup.tools) ? setup.tools.flatMap((t) => { const arr = rec(t)?.functionDeclarations; return Array.isArray(arr) ? arr.map((f) => rec(f)?.name) : []; }) : [];
    return { setup, expiresAt: data.expiresAt, newSessionExpiresAt: data.newSessionExpiresAt, callId: validCallId(data.callId) ? data.callId : null, socketURL: voiceSocketURL(data.token), idleEnabled: tools.includes('wait_demo_call'), catalog: routed && tools.includes('find_market_products') };
}
export function createVoiceDemo(p) {
    const { currentAccess, recordCallStart, recordCallEnd } = p;
    let dialog = null, call = null;
    function $(selector) { const e = dialog?.querySelector(selector); if (!(e instanceof HTMLElement))
        throw Error('Missing voice control.'); if (selector === '[data-voice-consent]' && !(e instanceof HTMLInputElement))
        throw Error('Invalid consent control.'); if (['[data-voice-start]', '[data-voice-mute]', '[data-voice-end]'].includes(selector) && !(e instanceof HTMLButtonElement))
        throw Error('Invalid voice button.'); return e; }
    const status = (text) => { if (dialog)
        $('[data-voice-status]').textContent = text; };
    const timeLabel = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
    const AUDIO_RECOVERY_MS = 15000;
    const elapsed = (c) => c?.connectedAt ? Math.min(MAX_CALL_MS, Date.now() - c.connectedAt) : 0;
    const icon = { ...outputIcons, start: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg>' };
    function paint() {
        const running = !!call, ready = !!call?.ready;
        if (!dialog)
            return;
        dialog.dataset.phase = call ? (call.ending ? 'ending' : ready ? 'active' : 'connecting') : (dialog.dataset.ended === 'true' ? 'ended' : 'ready');
        $('[data-voice-precall]').hidden = running || dialog.dataset.routed === 'true';
        $('[data-voice-close]').hidden = running;
        $('[data-voice-close]').textContent = dialog.dataset.ended === 'true' ? 'Close' : '×';
        $('[data-voice-close]').classList.toggle('voice-close-ended', dialog.dataset.ended === 'true');
        $('[data-voice-default]').hidden = !ready;
        const sound = $('[data-voice-audio-enable]');
        if (sound)
            sound.hidden = !running || !call?.context || call.context.state === 'running' || call.context.state === 'closed';
        $('[data-voice-live-controls]').hidden = !running;
        $('[data-voice-start]').disabled = running || !$('[data-voice-consent]').checked;
        $('[data-voice-consent]').disabled = running;
        $('[data-voice-mute]').disabled = !ready || !!call?.ending;
        $('[data-voice-mute]').setAttribute('aria-pressed', String(!!call?.muted));
        $('[data-mute-icon]').innerHTML = call?.muted ? icon.mute : icon.mic;
        $('[data-mute-label]').textContent = call?.muted ? 'Unmute mic' : 'Mute mic';
        $('[data-voice-end]').disabled = !running;
    }
    function stopPlayback(c) {
        for (const x of c.sources) {
            try {
                x.stop();
            }
            catch { }
        }
        c.sources.clear();
        c.next = 0;
    }
    function finish(message = 'Call ended.') {
        const c = call;
        call = null;
        if (c) {
            clearTimeout(c.connectTimer);
            clearTimeout(c.audioRecoveryTimer);
            clearTimeout(c.endDeadline);
            clearTimeout(c.endDrain);
            clearInterval(c.timer);
            c.abort.abort();
            if (dialog) {
                dialog.dataset.ended = 'true';
                $('[data-voice-time]').textContent = timeLabel(elapsed(c));
            }
            if (c.socket) {
                c.socket.onopen = c.socket.onmessage = c.socket.onerror = c.socket.onclose = null;
                try {
                    c.socket.close(1000, 'Demo ended');
                }
                catch { }
            }
            stopPlayback(c);
            if (c.node) {
                c.node.port.onmessage = null;
                try {
                    c.node.disconnect();
                }
                catch { }
            }
            try {
                c.source?.disconnect();
            }
            catch { }
            for (const track of c.stream?.getTracks() || [])
                track.stop();
            if (c.context) {
                c.context.onstatechange = null;
                void c.context.close().catch(() => { });
            }
            c.routed?.done?.(!!c.ready);
            if (c.ready && c.callId && c.access && c.logStart) {
                const outcome = callOutcome(c, message), callId = c.callId, access = c.access;
                void c.logStart.then(async (ok) => {
                    if (!ok)
                        throw Error('Start not recorded.');
                    try {
                        return await recordCallEnd(callId, access, outcome);
                    }
                    catch (e) {
                        // A long call may span access-token expiry. Retry this idempotent end only
                        // while the original verified account is still signed in.
                        if (!p.session() || p.session()?.recovery || p.state().data.email !== c.account || p.accountGeneration() !== c.generation)
                            throw e;
                        const fresh = await currentAccess();
                        if (p.state().data.email !== c.account || p.accountGeneration() !== c.generation)
                            throw e;
                        return recordCallEnd(callId, fresh, outcome);
                    }
                }).then(() => {
                    if (dialog?.open && !call && p.state().data.email === c.account && p.accountGeneration() === c.generation)
                        status(message + ' Call record saved.');
                    window.dispatchEvent(new CustomEvent('salessathi-voice-recorded'));
                }).catch(() => { if (dialog?.open && !call && p.state().data.email === c.account && p.accountGeneration() === c.generation)
                    status(message + ' Call record could not be saved.'); });
            }
            else if (c.ready && dialog?.open && !call) {
                message += ' Call record unavailable.';
            }
        }
        status(message);
        paint();
    }
    function discardRoute(route) { if (!route)
        return; for (const track of route.stream.getTracks())
        track.stop(); void route.context?.close().catch(() => { }); route.done(false); }
    function closeVoiceDemo() {
        finish();
        if (dialog?.open)
            dialog.close();
    }
    function audioState(c) {
        if (call !== c || !c.context)
            return;
        if (c.context.state === 'running') {
            const recovered = !!c.audioRecoveryTimer;
            clearTimeout(c.audioRecoveryTimer);
            c.audioRecoveryTimer = undefined;
            if (recovered && c.ready && c.idleEnabled)
                c.idle.ready(performance.now());
            if (c.ready && !c.ending)
                status(c.muted ? 'Microphone muted.' : 'Connected · speak in Bangla');
        }
        else if (c.context.state === 'closed') {
            finish('Call audio stopped. Try again.');
            return;
        }
        else {
            stopPlayback(c);
            status('Call sound is paused. Tap Enable call sound.');
            if (!c.audioRecoveryTimer)
                c.audioRecoveryTimer = setTimeout(() => { if (call === c && c.context?.state !== 'running')
                    finish('Call sound could not start. Try again.'); }, AUDIO_RECOVERY_MS);
        }
        paint();
    }
    function resumeAudio(c) {
        if (call !== c || !c.context)
            return;
        // resume() can remain pending until the next user activation on mobile.
        // Never block the caller from ending or explicitly enabling sound.
        audioState(c);
        if (c.context.state !== 'running' && c.context.state !== 'closed')
            void c.context.resume().then(() => audioState(c), () => audioState(c));
    }
    function waitForAudio(c) {
        const context = c.context;
        if (!context)
            return Promise.reject(Error('Audio unavailable.'));
        if (context.state === 'running')
            return Promise.resolve();
        return new Promise((resolve, reject) => {
            const done = () => { context.removeEventListener('statechange', check); c.abort.signal.removeEventListener('abort', cancel); };
            const check = () => { if (context.state === 'running') {
                done();
                resolve();
            }
            else if (context.state === 'closed') {
                done();
                reject(Error('Audio ended.'));
            } };
            const cancel = () => { done(); reject(Error('Call ended.')); };
            context.addEventListener('statechange', check);
            c.abort.signal.addEventListener('abort', cancel, { once: true });
            if (c.abort.signal.aborted)
                cancel();
            else {
                resumeAudio(c);
                check();
            }
        });
    }
    function playback(c, pcm) {
        if (!pcm.length || !c.context || c.context.state !== 'running')
            return;
        // A bounded buffer prevents long stale playback on stalls; interruptions cancel playback.
        if (c.next - c.context.currentTime > 8) {
            finish('Audio connection is delayed. Try again.');
            return;
        }
        const buf = c.context.createBuffer(1, pcm.length, 24000);
        buf.copyToChannel(new Float32Array(pcm), 0);
        const source = c.context.createBufferSource();
        source.buffer = buf;
        source.connect(c.context.destination);
        c.next = Math.max(c.next, c.context.currentTime + .025);
        source.start(c.next);
        c.next += buf.duration;
        c.sources.add(source);
        source.onended = () => { c.sources.delete(source); if (c.ending && c.endTurnComplete)
            scheduleEndDrain(c); };
    }
    function validSession(c) { const state = p.state(), session = p.session(); return call === c && !!dialog?.open && (state.role === 'buyer' || state.role === 'admin') && state.data.email === c.account && p.accountGeneration() === c.generation && !!session && !session.recovery && state.page === 'chat' && !document.hidden; }
    function send(c, message) {
        if (call !== c)
            return;
        if (!validSession(c) || Date.now() >= c.expiresAt)
            return finish('Five-minute demo limit reached.');
        if (c.socket?.readyState !== WebSocket.OPEN)
            return;
        if (c.socket.bufferedAmount > 256_000) {
            finish('Network is slow; call ended safely.');
            return;
        }
        c.socket.send(JSON.stringify(message));
    }
    // The only model action is ending this particular call. No network/business
    // action is invoked. Stop microphone immediately, acknowledge the tool, let the
    // final farewell drain, and enforce a short end deadline even if Gemini stalls.
    function scheduleEndDrain(c) {
        if (call !== c || !c.ending || !c.endTurnComplete)
            return;
        clearTimeout(c.endDrain);
        const playbackMs = Math.max(0, (c.next - (c.context?.currentTime || 0)) * 1000);
        c.endDrain = setTimeout(() => { if (call === c)
            finish('AI ended the call.'); }, Math.min(6000, playbackMs + 160));
    }
    function endByAI(c, request) {
        if (call !== c || !c.ready || c.ending)
            return;
        c.ending = true;
        c.muted = true;
        for (const t of c.stream?.getAudioTracks() || [])
            t.stop();
        status('AI is ending the call…');
        paint();
        c.endDeadline = setTimeout(() => { if (call === c)
            finish('AI ended the call.'); }, 6500);
        send(c, { toolResponse: { functionResponses: [{ id: request.id, name: request.name, response: { result: 'Call is ending. Say a short goodbye now, then stop.' } }] } });
    }
    async function sharedTool(c, requests) {
        if (!validSession(c) || !c.routed || (!c.shared && !c.catalog) || c.toolBusy || c.ending || !c.ready) {
            if (call === c)
                finish('Unsupported voice context action.');
            return;
        }
        const route = c.routed;
        c.toolBusy = true;
        try {
            const access = await currentAccess();
            if (!validSession(c))
                return;
            const functions = await Promise.all(requests.map(async (request) => {
                let result;
                try {
                    const catalog = request.name === 'find_market_products', search = catalog || request.name === 'search_public_catalog';
                    const response = await fetch(CONTEXT, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, body: JSON.stringify({ routeId: route.id, deviceId: route.device, action: catalog ? 'catalog' : search ? 'search' : 'remember', ...request.args }), signal: AbortSignal.any([c.abort.signal, AbortSignal.timeout(8000)]) });
                    const data = rec(await response.json().catch(() => null));
                    result = response.ok ? (search ? { products: Array.isArray(data?.products) ? data.products : [] } : { saved: !!data?.saved }) : { error: 'Cannot verify public catalog now; clarify or offer text Inbox. Never invent product facts.' };
                }
                catch {
                    result = { error: 'Cannot verify public catalog now. Never invent product facts.' };
                }
                return { id: request.id, name: request.name, response: { result } };
            }));
            if (validSession(c))
                send(c, { toolResponse: { functionResponses: functions } });
        }
        catch {
            if (validSession(c))
                send(c, { toolResponse: { functionResponses: requests.map(request => ({ id: request.id, name: request.name, response: { result: { error: 'Public catalog unavailable.' } } })) } });
        }
        finally {
            c.toolBusy = false;
        }
    }
    async function incoming(c, event) {
        if (!validSession(c))
            return;
        try {
            const raw = typeof event.data === 'string' ? event.data : event.data instanceof ArrayBuffer ? new TextDecoder().decode(event.data) : '';
            const parsed = JSON.parse(raw);
            if (!rec(parsed))
                throw Error('Invalid voice message.');
            const m = readProviderMessage(parsed, !!c.shared, !!c.idleEnabled, !!c.catalog);
            if (!validSession(c))
                return;
            if (m.error || m.goAway) {
                finish('Voice provider ended the demo. Please try later.');
                return;
            }
            if (m.ready && !c.ready) {
                c.ready = true;
                c.connectedAt = Date.now();
                if (c.idleEnabled)
                    c.idle.ready(performance.now());
                if (c.callId && c.access)
                    c.logStart = recordCallStart(c.callId, c.access).then(() => true, () => false);
                clearTimeout(c.connectTimer);
                status('Connected · speak in Bangla');
                audioState(c);
                paint();
            }
            if (m.interrupted) {
                stopPlayback(c);
                c.idle.interrupted(performance.now());
            }
            const chunks = m.audio ?? [];
            if (chunks.length || m.sharedRequest || m.catalogRequests)
                c.idle.provider(performance.now());
            for (const chunk of chunks) {
                if (!validSession(c))
                    break;
                playback(c, chunk);
            }
            if (!validSession(c))
                return;
            if (m.unsupportedTool) {
                finish('Unsupported voice action. Call ended safely.');
                return;
            }
            if (m.endRequest) {
                endByAI(c, m.endRequest);
                return;
            }
            if (m.waitRequest) {
                if (c.ending || !c.ready)
                    return;
                const granted = c.idle.hold(performance.now());
                send(c, { toolResponse: { functionResponses: [{ id: m.waitRequest.id, name: m.waitRequest.name, response: { result: granted ? 'Brief 30-second hold granted. Wait for caller.' : 'Hold not available without a fresh caller request.' } }] } });
                return;
            }
            if (m.sharedRequest || m.catalogRequests) {
                await sharedTool(c, m.catalogRequests ?? (m.sharedRequest ? [m.sharedRequest] : []));
                return;
            }
            if (m.turnComplete)
                c.idle.turnComplete(performance.now());
            if (c.ending && m.turnComplete) {
                c.endTurnComplete = true;
                scheduleEndDrain(c);
            }
        }
        catch {
            if (call === c)
                finish('Voice connection returned an invalid message.');
        }
    }
    async function start(routed = null) {
        const state = p.state(), session = p.session();
        if (call || !dialog?.open || !$('[data-voice-consent]').checked || (state.role !== 'buyer' && state.role !== 'admin') || !session || session.recovery || typeof state.data.email !== 'string' || !state.data.email) {
            discardRoute(routed);
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode || !window.WebSocket) {
            status('এই browser-এ microphone call সমর্থিত নয়। Chrome ব্যবহার করো।');
            discardRoute(routed);
            return;
        }
        if (routed && (!validCallId(routed.id) || !validCallId(routed.device))) {
            discardRoute(routed);
            return;
        }
        const c = { account: state.data.email, generation: p.accountGeneration(), abort: new AbortController(), stream: null, context: null, socket: null, source: null, node: null, sources: new Set(), next: 0, muted: false, ready: false, expiresAt: Date.now() + MAX_CALL_MS, routed, idle: createIdleGuard(), idleEnabled: false, shared: !!routed?.shared && state.role === 'buyer', catalog: false, toolBusy: false };
        call = c;
        dialog.dataset.ended = 'false';
        paint();
        status('Requesting microphone permission…');
        $('[data-voice-time]').textContent = '00:00';
        try {
            c.stream = routed?.stream || null; // own transferred mic immediately, including permission/recovery failures
            const context = routed?.context?.state === 'closed' ? new AudioContext() : routed?.context || new AudioContext();
            c.context = context;
            context.onstatechange = () => audioState(c);
            await waitForAudio(c);
            if (!validSession(c)) {
                if (call === c)
                    finish('Call ended safely.');
                return;
            }
            const stream = c.stream || await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
            for (const t of stream.getAudioTracks())
                t.enabled = true;
            if (!validSession(c)) {
                for (const track of stream.getTracks())
                    track.stop();
                if (call === c)
                    finish('Call ended safely.');
                return;
            }
            c.stream = stream;
            await context.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
            if (!validSession(c)) {
                if (call === c)
                    finish('Call ended safely.');
                return;
            }
            c.source = context.createMediaStreamSource(stream);
            c.node = new AudioWorkletNode(context, 'salessathi-voice-capture', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
            c.source.connect(c.node);
            c.node.connect(context.destination);
            c.node.port.onmessage = e => { if (validSession(c) && context.state === 'running' && c.ready && !c.muted && !c.ending && !c.toolBusy) {
                try {
                    if (c.sources.size === 0 && c.next <= context.currentTime)
                        c.idle.frame(e.data, performance.now());
                    send(c, audioFrame(e.data, 16000));
                }
                catch {
                    finish('Microphone format unavailable.');
                }
            } };
            for (const track of stream.getAudioTracks())
                track.addEventListener('ended', () => { if (call === c && !c.ending)
                    finish('Microphone stopped.'); }, { once: true });
            status('Connecting to Gemini demo…');
            const access = await currentAccess();
            if (!validSession(c)) {
                if (call === c)
                    finish('Call ended safely.');
                return;
            }
            c.access = access;
            const timer = setTimeout(() => c.abort.abort(), 12_000);
            let response;
            try {
                response = await fetch(MINT, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' }, body: JSON.stringify({ idlePolicy: IDLE_POLICY, consent: c.shared ? 'public-context-audio-google-v1' : 'sample-audio-google-v1', ...(routed ? { routeId: routed.id, deviceId: routed.device, catalogPolicy: 'catalog-v2' } : {}) }), signal: c.abort.signal });
            }
            finally {
                clearTimeout(timer);
            }
            const data = await response.json().catch(() => null);
            if (!validSession(c)) {
                if (call === c)
                    finish('Call ended safely.');
                return;
            }
            if (!response.ok) {
                finish(response.status === 403 ? 'Sign in with a verified account to use the demo.' : response.status === 429 ? 'Free demo quota reached. Try later.' : 'Voice demo is not configured or unavailable.');
                return;
            }
            let settings;
            try {
                settings = parseVoiceSession(data, Date.now(), !!routed);
            }
            catch {
                finish('Voice session expired or invalid.');
                return;
            }
            c.idleEnabled = settings.idleEnabled;
            c.catalog = settings.catalog;
            c.expiresAt = settings.expiresAt;
            c.callId = settings.callId;
            c.socket = new WebSocket(settings.socketURL);
            c.socket.binaryType = 'arraybuffer';
            c.socket.onopen = () => { if (validSession(c)) {
                try {
                    send(c, { setup: settings.setup });
                }
                catch {
                    if (call === c)
                        finish('Could not configure voice session.');
                }
            }
            else if (call === c)
                finish('Call ended safely.'); };
            c.socket.onmessage = e => void incoming(c, e);
            c.socket.onerror = () => { if (call === c)
                finish('Voice connection failed. Check internet or free quota.'); };
            c.socket.onclose = () => { if (call === c)
                finish(c.ending ? 'AI ended the call.' : 'Call disconnected.'); };
            c.connectTimer = setTimeout(() => { if (call === c && !c.ready)
                finish('Could not connect in time. Try again.'); }, Math.min(25_000, settings.newSessionExpiresAt - Date.now()));
            c.timer = setInterval(() => { if (call !== c)
                return; if (!validSession(c)) {
                finish('Call ended safely.');
                return;
            } const remaining = c.expiresAt - Date.now(); $('[data-voice-time]').textContent = timeLabel(elapsed(c)); if (remaining <= 0) {
                finish('Five-minute demo limit reached.');
                return;
            } if (c.ready && !c.ending && context.state === 'running' && c.idleEnabled && c.idle.expired(performance.now(), { playing: c.sources.size > 0 || c.next > context.currentTime, toolBusy: c.toolBusy })) {
                finish('৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।');
            } }, 250);
        }
        catch (e) {
            if (call === c)
                finish(e instanceof Error && e.name === 'NotAllowedError' ? 'Microphone permission denied. Allow it to start a call.' : 'Voice demo could not start. Check microphone and connection.');
        }
    }
    function toggleMute() {
        const c = call;
        if (!c?.ready || c.ending || !c.stream)
            return;
        c.muted = !c.muted;
        if (c.muted) {
            for (const t of c.stream.getAudioTracks())
                t.enabled = false;
            send(c, { realtimeInput: { audioStreamEnd: true } });
            status('Microphone muted.');
        }
        else {
            for (const t of c.stream.getAudioTracks())
                t.enabled = true;
            status('Connected · speak in Bangla');
        }
        paint();
    }
    function openVoiceDemo(routed = null) {
        if (!isProviderEnabled()) {
            discardRoute(routed);
            return;
        }
        const state = p.state(), session = p.session();
        if ((state.role !== 'buyer' && state.role !== 'admin') || state.page !== 'chat' || !session || session.recovery || typeof state.data.email !== 'string' || !state.data.email) {
            discardRoute(routed);
            return;
        }
        if (dialog?.open) {
            discardRoute(routed);
            return;
        }
        if (!dialog) {
            dialog = document.createElement('dialog');
            dialog.className = 'voice-demo-dialog';
            dialog.setAttribute('aria-labelledby', 'voice-demo-title');
            dialog.innerHTML = '<div class="voice-phone"><div class="voice-phone-toolbar"><span class="voice-demo-tag">SALESSATHI CALL</span><button type="button" data-voice-close aria-label="Close voice demo">×</button></div><div class="voice-phone-person"><div class="voice-avatar-wrap"><div class="voice-avatar-ring"></div><div class="voice-avatar">S<span>AI</span></div></div><h2 id="voice-demo-title">SalesSathi AI</h2><p class="voice-phone-subtitle">Gemini Live · সর্বোচ্চ ৫ মিনিট</p><strong class="voice-demo-time" data-voice-time>00:00</strong><p class="voice-phone-status" data-voice-status role="status">Ready for a demo call.</p></div><section class="voice-phone-precall" data-voice-precall><div class="voice-demo-note"><b>Sample conversation only</b><p>Ask about sample notebook (৳120, 12 in stock) or pen (৳25, stock 30). No real order or customer information is accessed.</p></div><label class="voice-consent"><input type="checkbox" data-voice-consent> আমি ১৮ বা তার বেশি বয়সী পরীক্ষক। আমার মাইকের শব্দ Google Gemini-এর ফ্রি সেবায় যাবে; Google তা উন্নত করতে ব্যবহার করতে পারে ও মানব পর্যালোচনা করতে পারে। নাম, ফোন, ঠিকানা, অর্ডার নম্বর, OTP বা পেমেন্ট তথ্য বলব না।</label><button class="voice-start-call" data-voice-start disabled>' + icon.start + '<span>Start call</span></button></section><section class="voice-phone-live" data-voice-live-controls hidden><div class="voice-control"><button class="voice-round mute" data-voice-mute aria-pressed="false" disabled><span data-mute-icon>' + icon.mic + '</span><span class="voice-control-label" data-mute-label>Mute mic</span></button></div><div class="voice-control"><button class="voice-round hang-up" data-voice-end disabled>' + icon.end + '<span class="voice-control-label">End call</span></button></div></section><p class="ss-call-default" data-voice-default hidden>Audio · device default</p><button type="button" class="voice-start-call" data-voice-audio-enable hidden>Enable call sound</button><div class="voice-phone-footer">AI call: ৭ সেকেন্ড নীরব থাকলে শেষ হবে। অপেক্ষা চাইলে বলুন “একটু অপেক্ষা করো।” • No audio or transcript saved by SalesSathi</div></div>';
            document.body.append(dialog);
            $('[data-voice-close]').addEventListener('click', closeVoiceDemo);
            $('[data-voice-consent]').addEventListener('change', paint);
            $('[data-voice-start]').addEventListener('click', () => void start());
            $('[data-voice-mute]').addEventListener('click', toggleMute);
            $('[data-voice-audio-enable]').addEventListener('click', () => { if (call)
                resumeAudio(call); });
            $('[data-voice-end]').addEventListener('click', () => finish());
            dialog.addEventListener('cancel', e => { e.preventDefault(); closeVoiceDemo(); });
            dialog.addEventListener('close', () => { if (call)
                finish(); });
        }
        $('[data-voice-consent]').checked = false;
        dialog.dataset.routed = String(!!routed);
        dialog.dataset.ended = 'false';
        $('[data-voice-time]').textContent = '00:00';
        status('Ready for a demo call.');
        dialog.showModal();
        paint();
        if (routed) {
            $('[data-voice-consent]').checked = true;
            paint();
            return start(routed);
        }
    }
    window.addEventListener('pagehide', () => { if (call)
        finish('Call ended safely.'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && call)
        finish('Call ended because the page was hidden.'); });
    return { openVoiceDemo, closeVoiceDemo };
}
