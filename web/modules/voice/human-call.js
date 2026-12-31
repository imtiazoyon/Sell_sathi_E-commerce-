// Shared browser-to-browser calling UI. Private RPC signaling; WebRTC carries audio directly.
// No recording; when no TURN relay is configured some NAT/firewall pairs cannot connect.
import { outputIcons } from './audio-output.js';
const rec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date = (v) => typeof v === 'string' && finite(Date.parse(v));
function description(v, type) {
    if (v === null || v === undefined)
        return null;
    const d = rec(v);
    if (!d || d.type !== type || typeof d.sdp !== 'string' || d.sdp.length > 200000)
        throw Error('Invalid call description.');
    return { type, sdp: d.sdp };
}
export function parseCallRow(v) {
    if (v === null || v === undefined)
        return null;
    const x = rec(v);
    if (!x || !uuid(x.id) || (x.direction !== 'buyer' && x.direction !== 'admin') || (x.phase !== 'ringing' && x.phase !== 'human' && x.phase !== 'ai' && x.phase !== 'ended') || !date(x.ring_until) || !date(x.server_now) || (x.mine !== null && typeof x.mine !== 'boolean') || typeof x.incoming !== 'boolean')
        throw Error('Invalid call state.');
    return { id: x.id, direction: x.direction, phase: x.phase, mine: x.mine === true, incoming: x.incoming, ring_until: x.ring_until, server_now: x.server_now, outcome: typeof x.outcome === 'string' ? x.outcome : null, offer: description(x.offer, 'offer'), answer: description(x.answer, 'answer') };
}
const messageOf = (e, fallback) => e instanceof Error ? e.message : fallback;
const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const ID = () => crypto.randomUUID(), ms = (v) => Date.parse(v);
const label = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
const PHONE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 9 7 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg>';
export const callButton = '<button class="ss-phone-button" type="button" data-human-call aria-label="Voice call" title="Voice call">' + PHONE + '</button>';
export function installHumanCalls({ rpc, identity, aiFallback = null, onHistory = () => { }, iceServers = [{ urls: 'stun:stun.cloudflare.com:3478' }], sharedConsent = true }) {
    let device = ID(), account = null, view = null, enabled = null, active = null, incoming = null, ignored = new Set(), polling = false, timer, ctx = null, osc = [], ringTimer, ringType = null, phaseEpoch = 0, selectedThread = null, failures = 0, lastIdlePoll = 0;
    const ask = async (name, args) => { const row = parseCallRow(await rpc('market_human_call_' + name, args)); if (row && typeof args.p_id === 'string' && row.id !== args.p_id)
        throw Error('Mismatched call state.'); return row; };
    const action = (v, a, d = null) => { if ('account' in v && (v.account !== identity() || v.device !== device))
        return Promise.reject(Error('Call account changed.')); return ask('action', { p_id: v.id, p_device: device, p_action: a, p_description: d }); };
    function el(s) {
        const node = view?.querySelector(s);
        if (!(node instanceof HTMLElement))
            throw Error('Missing call control.');
        if ((s === '[data-ai-consent]' || s === '[data-ai-context-consent]') && !(node instanceof HTMLInputElement))
            throw Error('Invalid consent control.');
        if (['[data-human-accept]', '[data-human-start]', '[data-human-audio-enable]', '[data-ai-forget]'].includes(s) && !(node instanceof HTMLButtonElement))
            throw Error('Invalid call button.');
        return node;
    }
    const status = (s) => { if (view)
        el('[data-human-status]').textContent = s; };
    const same = (v) => active === v && account === identity() && v.account === account && v.device === device;
    function unlock() {
        try {
            ctx ??= new AudioContext();
            void ctx.resume().catch(() => { });
        }
        catch { }
    }
    function silence() {
        clearTimeout(ringTimer);
        ringTimer = undefined;
        ringType = null;
        for (const x of osc) {
            try {
                x.stop();
                x.disconnect();
            }
            catch { }
        }
        osc = [];
    }
    function ring(type) {
        if (ringType === type)
            return;
        silence();
        ringType = type;
        const cycle = () => {
            if (ringType !== type)
                return;
            if (ctx?.state === 'running') {
                const now = ctx.currentTime;
                for (const [offset, length] of [[0, .35], [.55, .35]]) {
                    const gain = ctx.createGain();
                    gain.gain.setValueAtTime(.0001, now + offset);
                    gain.gain.exponentialRampToValueAtTime(.075, now + offset + .035);
                    gain.gain.exponentialRampToValueAtTime(.0001, now + offset + length);
                    gain.connect(ctx.destination);
                    for (const f of type === 'outgoing' ? [440, 480] : [660, 880]) {
                        const x = ctx.createOscillator();
                        x.frequency.value = f;
                        x.connect(gain);
                        x.start(now + offset);
                        x.stop(now + offset + length + .01);
                        osc.push(x);
                        x.onended = () => { osc = osc.filter(o => o !== x); try {
                            x.disconnect();
                        }
                        catch { } };
                    }
                }
            }
            ringTimer = setTimeout(cycle, 2400);
        };
        cycle();
    }
    function closeView() { if (view?.open)
        view.close(); }
    function show(title, subtitle) {
        if (!view) {
            view = document.createElement('dialog');
            view.className = 'ss-human-call';
            view.setAttribute('aria-labelledby', 'ss-human-call-title');
            view.innerHTML = '<section><div class="ss-call-brand">SALESSATHI CALL</div><div class="ss-call-avatar">' + PHONE + '</div><h2 id="ss-human-call-title" data-human-title></h2><p data-human-subtitle></p><strong data-human-clock>00:00</strong><p data-human-status role="status"></p><div data-human-consent hidden><label><input type="checkbox" data-ai-consent> আমি ১৮ বা তার বেশি বয়সী পরীক্ষক। ১০ সেকেন্ডে মানুষ কল না ধরলে পরীক্ষামূলক AI কল চালু করতে চাই। AI বর্তমান পাবলিক ক্যাটালগ থেকে পণ্য, দাম ও স্টক দেখে পরামর্শ দেবে। আমার মাইকের শব্দ Google Gemini-এর ফ্রি সেবায় যাবে; Google তা উন্নত করতে ব্যবহার করতে পারে ও মানব পর্যালোচনা করতে পারে। নাম, ফোন, ঠিকানা, অর্ডার নম্বর, OTP বা পেমেন্ট তথ্য বলব না।</label><label><input type="checkbox" data-ai-context-consent disabled> ঐচ্ছিক: একই আলোচনার সর্বোচ্চ ৩টি পাবলিক পণ্যের নম্বর ও একটি সাধারণ বিষয় AI মনে রাখবে (৩০ দিন), এবং পরের লেখা/ভয়েস আলোচনায় কাজে লাগাবে। Google-এ শুধু এই সীমিত প্রসঙ্গ যাবে, পূর্ণ চ্যাট নয়।</label><button type="button" data-ai-forget>মনে রাখা প্রসঙ্গ মুছে দিন</button><small data-ai-context-status role="status"></small></div><div class="ss-call-controls"><button class="ss-call-action ss-call-accept" data-human-accept hidden>' + PHONE + '<span>Accept</span></button><button class="ss-call-action ss-call-accept" data-human-start hidden>' + PHONE + '<span>Call</span></button><button class="ss-call-action" data-human-mute hidden aria-pressed="false"><span data-human-mute-icon>' + outputIcons.mic + '</span><span data-human-mute-label>Mute</span></button><button class="ss-call-action ss-call-end" data-human-end>' + outputIcons.end + '<span data-human-end-label>End call</span></button></div><p class="ss-call-default" data-human-default hidden>Audio · device default</p><button type="button" data-human-audio-enable hidden>Enable call sound</button><p data-human-audio-check role="status" hidden></p><small>Internet call · no recording</small></section>';
            document.body.append(view);
            el('[data-human-accept]').onclick = () => void accept();
            el('[data-human-start]').onclick = () => void create();
            if (!sharedConsent) {
                el('[data-ai-context-consent]').closest('label')?.setAttribute('hidden', '');
                el('[data-ai-forget]').hidden = true;
                el('[data-ai-context-status]').hidden = true;
            }
            el('[data-ai-consent]').onchange = () => { const box = el('[data-ai-context-consent]'); box.disabled = !sharedConsent || !el('[data-ai-consent]').checked; if (box.disabled)
                box.checked = false; };
            el('[data-ai-forget]').onclick = async () => { if (!sharedConsent || role() !== 'buyer' || account !== identity())
                return; const before = account, b = el('[data-ai-forget]'); b.disabled = true; try {
                await rpc('market_shared_forget', {});
                if (before !== identity())
                    return;
                el('[data-ai-context-consent]').checked = false;
                el('[data-ai-context-status]').textContent = 'মনে রাখা প্রসঙ্গ মুছে গেছে। আগের চ্যাট অক্ষত।';
            }
            catch {
                if (before === identity())
                    el('[data-ai-context-status]').textContent = 'মুছতে পারিনি, আবার চেষ্টা করুন।';
            }
            finally {
                b.disabled = false;
            } };
            el('[data-human-end]').onclick = () => void cancel();
            el('[data-human-mute]').onclick = () => { const v = active; if (!v?.stream)
                return; v.muted = !v.muted; for (const t of v.stream.getAudioTracks())
                t.enabled = !v.muted; el('[data-human-mute]').setAttribute('aria-pressed', String(v.muted)); el('[data-human-mute-label]').textContent = v.muted ? 'Unmute' : 'Mute'; el('[data-human-mute-icon]').innerHTML = v.muted ? outputIcons.mute : outputIcons.mic; };
            el('[data-human-audio-enable]').onclick = () => { const v = active; if (v) {
                unlock();
                void playRemote(v, true);
            } };
            view.addEventListener('cancel', e => { e.preventDefault(); void cancel(); });
        }
        el('[data-human-title]').textContent = title;
        el('[data-human-subtitle]').textContent = subtitle;
        el('[data-human-clock]').textContent = '00:00';
        status('');
        el('[data-human-audio-check]').hidden = true;
        el('[data-human-audio-enable]').hidden = true;
        el('[data-human-mute]').setAttribute('aria-pressed', 'false');
        el('[data-human-mute-label]').textContent = 'Mute';
        el('[data-human-mute-icon]').innerHTML = outputIcons.mic;
        if (!view.open)
            view.showModal();
    }
    function controls({ start = false, accept = false, live = false, consent = false, end = 'End call' } = {}) {
        el('[data-human-start]').hidden = !start;
        el('[data-human-accept]').hidden = !accept;
        el('[data-human-mute]').hidden = !live;
        el('[data-human-default]').hidden = !live;
        if (!view)
            return;
        view.dataset.phase = live ? 'active' : (accept ? 'incoming' : start ? 'ready' : end === 'Close' ? 'ended' : 'connecting');
        el('[data-human-consent]').hidden = !consent;
        el('[data-human-end-label]').textContent = end;
    }
    function cleanup(v, retain = false) {
        silence();
        if (v) {
            clearTimeout(v.connectTimeout);
            clearTimeout(v.disconnectTimeout);
            if (v.pc) {
                v.pc.onconnectionstatechange = null;
                v.pc.ontrack = null;
                v.pc.close();
            }
            clearInterval(v.audioStatsTimer);
            if (v.remoteAudio) {
                try {
                    v.remoteAudio.pause();
                    v.remoteAudio.srcObject = null;
                    v.remoteAudio.remove();
                }
                catch { }
            }
            if (!retain) {
                for (const t of v.stream?.getTracks() || [])
                    t.stop();
            }
        }
    }
    function reset(message = '', v = active) {
        if (v !== active)
            return;
        cleanup(v);
        active = null;
        incoming = null;
        phaseEpoch++;
        if (view?.open) {
            controls({ end: 'Close' });
            el('[data-human-audio-enable]').hidden = true;
            el('[data-human-audio-check]').hidden = true;
            status(message || 'Call ended.');
        }
        onHistory();
    }
    async function end(v, kind = 'end', message = 'Call ended.') {
        if (!same(v))
            return;
        cleanup(v);
        active = null;
        incoming = null;
        phaseEpoch++;
        try {
            if (v.id)
                await action(v, kind);
        }
        catch { }
        if (!active && v.account === account && v.device === device && account === identity() && view?.open) {
            controls({ end: 'Close' });
            el('[data-human-audio-enable]').hidden = true;
            el('[data-human-audio-check]').hidden = true;
            status(message);
        }
        onHistory();
    }
    async function mic(v) {
        if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
            throw Error('This browser does not support voice calls.');
        unlock();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
        if (!same(v)) {
            for (const t of stream.getTracks())
                t.stop();
            throw Error('Call ended.');
        }
        v.stream = stream;
        for (const t of stream.getAudioTracks())
            t.enabled = false;
    }
    const role = () => account?.startsWith('buyer:') ? 'buyer' : account?.startsWith('admin:') ? 'admin' : null;
    async function create() {
        if (active || !account || account !== identity())
            return;
        const direction = role();
        if (!direction)
            return;
        const v = { id: ID(), direction, caller: true, device, account, consent: !!aiFallback && !!el('[data-ai-consent]').checked, shared: !!aiFallback && sharedConsent && !!el('[data-ai-consent]').checked && !!el('[data-ai-context-consent]').checked, starting: true };
        phaseEpoch++;
        active = v;
        unlock();
        controls();
        status('Requesting microphone permission…');
        try {
            await mic(v);
            const row = await ask('create', { p_id: v.id, p_thread: selectedThread, p_device: device });
            if (!same(v)) {
                try {
                    await action(v, 'end');
                }
                catch { }
                ;
                return;
            }
            if (!row)
                throw Error('Call state unavailable.');
            v.starting = false;
            v.row = row;
            ring('outgoing');
            status('Ringing…');
            void tick();
        }
        catch (e) {
            if (same(v))
                reset(messageOf(e, 'Call could not start.'), v);
        }
    }
    function dial(thread = null) {
        if (!account || account !== identity() || active || incoming)
            return;
        unlock();
        selectedThread = uuid(thread) ? thread : null;
        show(role() === 'buyer' ? 'SalesSathi Support' : 'Customer', 'Internet voice call');
        controls({ start: true, consent: role() === 'buyer' && !!aiFallback, end: 'Cancel' });
        el('[data-ai-consent]').checked = false;
        el('[data-ai-context-consent]').checked = false;
        el('[data-ai-context-consent]').disabled = true;
        el('[data-ai-context-status]').textContent = '';
        status(role() === 'buyer' ? (aiFallback ? 'Human agent has 10 seconds to answer. Gemini Live fallback is optional.' : 'Human agent has 10 seconds to answer. AI fallback is unavailable.') : 'Call the selected customer.');
    }
    async function accept() {
        const row = incoming;
        if (!row || active || !account)
            return;
        unlock();
        silence();
        const v = { id: row.id, direction: row.direction, caller: false, starting: true, row, account, device };
        phaseEpoch++;
        active = v;
        incoming = null;
        controls();
        status('Answering…');
        try {
            const accepted = await action(v, 'accept');
            if (!accepted)
                throw Error('Call state unavailable.');
            v.row = accepted;
            if (!same(v)) {
                try {
                    await action(v, 'end');
                }
                catch { }
                ;
                return;
            }
            // Claim before prompting for microphone: no other human or AI can pick up now.
            await mic(v);
            v.starting = false;
            await human(v);
        }
        catch (e) {
            if (same(v))
                void end(v, 'disconnect', messageOf(e, 'Could not answer.'));
        }
    }
    async function cancel() {
        if (active) {
            await end(active);
            closeView();
            return;
        }
        if (incoming) {
            const row = incoming;
            ignored.add(row.id);
            incoming = null;
            silence();
            try {
                await action(row, 'decline');
            }
            catch { }
        }
        closeView();
    }
    function beginIncoming(row) {
        if (active || incoming?.id === row.id || ignored.has(row.id))
            return;
        incoming = row;
        show(role() === 'admin' ? 'Incoming customer call' : 'SalesSathi is calling', 'Incoming internet call');
        controls({ accept: true, end: 'Decline' });
        status(ctx?.state === 'running' ? 'Incoming call…' : 'Incoming call · sound may need enabling');
        ring('incoming');
    }
    async function gather(pc) {
        if (pc.iceGatheringState === 'complete')
            return;
        await new Promise(resolve => { let t; const check = () => { if (pc.iceGatheringState === 'complete') {
            clearTimeout(t);
            pc.removeEventListener('icegatheringstatechange', check);
            resolve();
        } }; pc.addEventListener('icegatheringstatechange', check); t = setTimeout(() => { pc.removeEventListener('icegatheringstatechange', check); resolve(); }, 4500); });
    }
    async function playRemote(v, manual = false) {
        if (!same(v) || !v.remoteAudio)
            return;
        try {
            v.remoteAudio.muted = false;
            v.remoteAudio.volume = 1;
            await v.remoteAudio.play();
            if (!same(v))
                return;
            v.playBlocked = false;
            el('[data-human-audio-enable]').hidden = true;
        }
        catch {
            if (same(v)) {
                v.playBlocked = true;
                el('[data-human-audio-enable]').hidden = false;
                if (manual)
                    status('Sound blocked. Check browser sound permissions.');
            }
        }
    }
    async function checkAudio(v) {
        if (!same(v) || !v.pc || !v.connected)
            return;
        const node = el('[data-human-audio-check]');
        if (!node)
            return;
        try {
            const stats = [];
            (await v.pc.getStats()).forEach((x) => { const item = rec(x); if (item)
                stats.push(item); });
            if (!same(v))
                return;
            const local = stats.find(x => x.type === 'media-source' && x.kind === 'audio');
            const remote = stats.find(x => x.type === 'inbound-rtp' && x.kind === 'audio');
            const track = v.stream?.getAudioTracks()[0];
            const localEnergy = local?.totalAudioEnergy, remoteEnergy = remote?.totalAudioEnergy;
            const micActive = (finite(local?.audioLevel) && local.audioLevel > .001) || (finite(localEnergy) && finite(v.localEnergy) && localEnergy > v.localEnergy + .000001);
            const peerActive = (finite(remote?.audioLevel) && remote.audioLevel > .001) || (finite(remoteEnergy) && finite(v.remoteEnergy) && remoteEnergy > v.remoteEnergy + .000001);
            v.localEnergy = finite(localEnergy) ? localEnergy : undefined;
            v.remoteEnergy = finite(remoteEnergy) ? remoteEnergy : undefined;
            const hasPackets = Number(remote?.bytesReceived) > 0;
            const mic = v.muted ? 'Muted' : track?.muted || track?.readyState === 'ended' ? 'Unavailable' : micActive ? 'Voice detected' : finite(local?.audioLevel) || finite(localEnergy) ? 'No voice detected' : 'Ready';
            const peer = peerActive ? 'Voice received' : hasPackets ? 'Audio packets received' : 'Waiting for audio packets';
            const output = v.playBlocked ? ' · tap Enable call sound' : v.remoteAudio?.paused ? ' · Sound waiting' : '';
            node.textContent = 'Mic: ' + mic + ' · Incoming: ' + peer + output;
            node.hidden = !(v.playBlocked || mic === 'Unavailable' || (!hasPackets && Date.now() - v.connected > 5000));
            if (v.remoteAudio?.paused && !v.playBlocked)
                void playRemote(v);
        }
        catch {
            if (same(v)) {
                node.hidden = true;
                node.textContent = 'Audio status unavailable on this browser.';
            }
        }
    }
    async function human(v) {
        if (!same(v) || v.pc)
            return;
        if (!v.stream)
            throw Error('Microphone unavailable.');
        silence();
        status('Connecting human agent…');
        controls();
        const pc = new RTCPeerConnection({ iceServers });
        v.pc = pc;
        v.connectTimeout = setTimeout(() => { if (same(v) && !v.connected)
            void end(v, 'disconnect', 'Could not connect across these networks. Try again or use chat.'); }, 26000);
        for (const t of v.stream.getAudioTracks()) {
            t.enabled = true;
            pc.addTrack(t, v.stream);
        }
        pc.ontrack = e => {
            if (!same(v) || e.track.kind !== 'audio')
                return;
            if (!v.remoteAudio) {
                const audio = document.createElement('audio');
                audio.autoplay = true;
                audio.muted = false;
                audio.volume = 1;
                audio.setAttribute('playsinline', '');
                audio.setAttribute('aria-hidden', 'true');
                audio.className = 'ss-remote-audio';
                document.body.append(audio);
                v.remoteAudio = audio;
            }
            v.remoteAudio.srcObject = new MediaStream([e.track]);
            e.track.addEventListener('unmute', () => { if (same(v) && v.remoteAudio?.paused)
                void playRemote(v); });
            void playRemote(v);
        };
        pc.onconnectionstatechange = () => {
            if (!same(v))
                return;
            if (pc.connectionState === 'connected')
                clearTimeout(v.disconnectTimeout);
            if (pc.connectionState === 'disconnected') {
                clearTimeout(v.disconnectTimeout);
                v.disconnectTimeout = setTimeout(() => { if (same(v) && pc.connectionState === 'disconnected')
                    void end(v, 'disconnect', 'Connection lost.'); }, 5000);
            }
            if (pc.connectionState === 'connected' && !v.connected) {
                v.connected = Date.now();
                clearTimeout(v.connectTimeout);
                controls({ live: true });
                el('[data-human-title]').textContent = role() === 'admin' ? 'Customer' : 'SalesSathi Support';
                el('[data-human-subtitle]').textContent = 'Internet voice call';
                status('Connected · Human call');
                void action(v, 'connected').catch(() => { });
                if (v.remoteAudio?.paused)
                    void playRemote(v);
                v.audioStatsTimer = setInterval(() => void checkAudio(v), 1000);
                void checkAudio(v);
            }
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed')
                void end(v, 'disconnect', 'Call disconnected.');
        };
        if (v.caller) {
            await pc.setLocalDescription(await pc.createOffer());
            await gather(pc);
            if (same(v) && pc.localDescription)
                await action(v, 'offer', pc.localDescription.toJSON());
        }
    }
    async function syncHuman(v, row) {
        if (!v.pc)
            await human(v);
        if (!same(v) || !v.pc)
            return;
        if (v.caller && !v.pc.remoteDescription && row.answer)
            await v.pc.setRemoteDescription(row.answer);
        if (!v.caller && !v.pc.remoteDescription && row.offer) {
            await v.pc.setRemoteDescription(row.offer);
            await v.pc.setLocalDescription(await v.pc.createAnswer());
            await gather(v.pc);
            if (same(v) && v.pc.localDescription)
                await action(v, 'answer', v.pc.localDescription.toJSON());
        }
    }
    async function fallback(v) {
        if (v.fallback)
            return;
        v.fallback = true;
        silence();
        status(v.consent && aiFallback ? 'No human answered · connecting Gemini Live…' : 'No human answered. Use text Inbox or try again.');
        try {
            const row = await action(v, 'fallback');
            if (!same(v))
                return;
            if (row?.phase !== 'ai')
                throw Error('AI unavailable.');
            if (!v.consent || !aiFallback || !v.stream) {
                await end(v, 'ai_unavailable', 'No human answered. Use the text Inbox or try again.');
                return;
            }
            // Give the already authorized stream/context to the existing AI voice screen only after atomic routing.
            const transferred = { id: v.id, device, shared: v.shared, stream: v.stream, context: ctx, done: (connected = false) => { void action(v, connected ? 'end' : 'ai_unavailable').catch(() => { }); if (active === v) {
                    active = null;
                    onHistory();
                } } };
            cleanup(v, true);
            v.ai = true;
            v.stream = null;
            ctx = null;
            closeView();
            await aiFallback(transferred);
        }
        catch (e) {
            if (same(v)) {
                v.fallback = false;
                try {
                    const latest = await ask('poll', { p_id: v.id, p_device: device });
                    if (latest?.phase === 'human') {
                        v.row = latest;
                        await syncHuman(v, latest);
                        return;
                    }
                }
                catch { }
                await end(v, 'ai_unavailable', 'AI call unavailable. Please use text Inbox.');
            }
        }
    }
    async function tick() {
        if (polling || !account || account !== identity())
            return;
        if (!active && !incoming) {
            if (Date.now() - lastIdlePoll < 1800)
                return;
            lastIdlePoll = Date.now();
        }
        polling = true;
        const epoch = phaseEpoch;
        try {
            if (active?.starting || active?.ai)
                return;
            const v = active;
            const row = await ask('poll', { p_id: v?.id || incoming?.id || null, p_device: device });
            if (epoch !== phaseEpoch || account !== identity() || active !== v)
                return;
            failures = 0;
            if (v) {
                if (!row || row.phase === 'ended') {
                    reset(row?.outcome === 'declined' ? 'Call declined.' : row?.outcome === 'missed' ? 'No answer.' : 'Call ended.', v);
                    return;
                }
                if (!row.mine) {
                    reset('Call is active in another browser.', v);
                    return;
                }
                v.row = row;
                const remaining = ms(row.ring_until) - ms(row.server_now);
                if (row.phase === 'ringing') {
                    el('[data-human-clock]').textContent = label(Math.max(0, Math.ceil(remaining / 1000)));
                    if (remaining <= 0 && v.direction === 'buyer')
                        await fallback(v);
                }
                else if (row.phase === 'human') {
                    await syncHuman(v, row);
                    if (v.connected)
                        el('[data-human-clock]').textContent = label(Math.floor((Date.now() - v.connected) / 1000));
                }
                else if (row.phase === 'ai' && !v.ai)
                    await fallback(v);
            }
            else if (row?.incoming) {
                beginIncoming(row);
                if (incoming?.id === row.id)
                    el('[data-human-clock]').textContent = label(Math.max(0, Math.ceil((ms(row.ring_until) - ms(row.server_now)) / 1000)));
            }
            else if (incoming) {
                incoming = null;
                silence();
                controls({ end: 'Close' });
                status('Call is no longer ringing.');
            }
        }
        catch (e) {
            if (active && ++failures >= 3)
                void end(active, 'disconnect', 'Network connection lost.');
        }
        finally {
            polling = false;
        }
    }
    function listen() {
        const raw = identity();
        const next = raw && /^(admin|buyer):.+$/.test(raw) ? raw : null;
        if (next !== account) {
            phaseEpoch++;
            cleanup(active);
            active = null;
            incoming = null;
            ignored.clear();
            account = next;
            device = ID();
            closeView();
        }
        if (!account) {
            clearInterval(timer);
            timer = undefined;
            enabled?.remove();
            enabled = null;
            return;
        }
        if (!enabled) {
            enabled = document.createElement('button');
            enabled.type = 'button';
            enabled.className = 'ss-ring-enable';
            enabled.textContent = 'Enable call ringtone';
            enabled.onclick = () => { unlock(); setTimeout(() => { if (ctx?.state === 'running' && enabled)
                enabled.hidden = true; }, 100); };
            document.body.append(enabled);
        }
        if (ctx?.state === 'running')
            enabled.hidden = true;
        if (!timer) {
            timer = setInterval(() => { if (account !== identity()) {
                listen();
                return;
            } if (!document.hidden || active || incoming)
                void tick(); }, 900);
            void tick();
        }
    }
    document.addEventListener('pointerdown', () => { if (account && (!ctx || ctx.state !== 'running'))
        unlock(); if (enabled && ctx?.state === 'running')
        enabled.hidden = true; }, { passive: true });
    window.addEventListener('pagehide', () => { const v = active; if (v && !v.ai)
        void action(v, 'disconnect').catch(() => { }); cleanup(v); active = null; silence(); });
    return { listen, dial, stop: () => { cleanup(active); active = null; incoming = null; account = null; clearInterval(timer); timer = undefined; closeView(); enabled?.remove(); enabled = null; }, callButton };
}
