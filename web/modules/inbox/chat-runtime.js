import { AI_TEXT_ENDPOINT, isProviderEnabled } from '../core/ai-provider.js';
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null;
export function createMarketChat(p) {
    const { calls, closeVoiceDemo, startChatOrder, paintInbox, unmountInbox, decodeThreads, decodeHistory, decodeSend, decodeCalls, mergeMessages, draftPresentation, state, currentAccess, rpc, app, requestRender, run, toast } = p;
    const fresh = () => ({ owner: null, threads: [], selected: null, messages: [], calls: [], hasMore: false, loadedOlder: false, loading: false, busy: false, pending: new Map(), drafts: new Map(), timer: null, version: 0, lastPaint: false });
    let chat = fresh(), nextVersion = 0, threadHistoryURL = null;
    const owner = () => { const session = p.session(); return session && !session.recovery && (state.role === 'buyer' || state.role === 'admin') && typeof state.data.email === 'string' && state.data.email ? JSON.stringify([p.generation(), state.role, state.data.email]) : null; };
    const active = () => state.page === 'chat' && owner() === chat.owner && !!chat.owner;
    function byId(id) { const node = document.getElementById(id); return id === 'chat-message' && !(node instanceof HTMLInputElement) && !(node instanceof HTMLTextAreaElement) ? null : node; }
    const draftKey = () => chat.selected || 'new';
    const selectedThread = () => chat.threads.find(t => t.id === chat.selected);
    const accountReady = () => !!owner();
    function stopTimer() { if (chat.timer !== null)
        clearInterval(chat.timer); chat.timer = null; }
    function stopChat() { closeVoiceDemo(); stopTimer(); unmountInbox(); chat = fresh(); chat.version = ++nextVersion; threadHistoryURL = null; }
    function ensureOwner() { const key = owner(); if (chat.owner !== key) {
        stopChat();
        chat.owner = key;
    } }
    function status(s) { const el = byId('chat-status'); if (el)
        el.textContent = s; }
    // React owns the actual Inbox; keyed conversation changes reset the composer.
    function draw() {
        paintInbox(app, { viewer: accountReady() ? state.role : null, threads: chat.threads, selected: chat.selected, messages: chat.messages, calls: chat.calls, hasMore: chat.hasMore, draft: chat.drafts.get(draftKey()) || '', version: chat.version });
    }
    function paint({ older = false, forceBottom = false } = {}) {
        if (!active())
            return;
        const previous = byId('chat-stream'), oldHeight = previous?.scrollHeight || 0, oldTop = previous?.scrollTop || 0;
        const nearBottom = !previous || oldHeight - oldTop - previous.clientHeight < 70 || !chat.lastPaint;
        draw();
        const stream = byId('chat-stream');
        if (!stream)
            return;
        chat.lastPaint = true;
        if (older && previous === stream)
            stream.scrollTop = oldTop + stream.scrollHeight - oldHeight;
        else if (nearBottom || forceBottom || previous !== stream)
            stream.scrollTop = stream.scrollHeight;
    }
    function merge(messages) { chat.messages = mergeMessages(chat.messages, messages); }
    const still = (version) => active() && chat.version === version;
    const chatRpc = (version, name, args) => rpc(name, args, true, false, () => still(version));
    async function refreshChat(force = false) {
        if (!active() || chat.loading || (!force && (state.busy || document.hidden)))
            return;
        const version = chat.version, beforeSelected = chat.selected;
        chat.loading = true;
        try {
            const threads = await chatRpc(version, 'market_chat_list', {});
            if (!active() || chat.version !== version)
                return;
            chat.threads = decodeThreads(threads);
            if (state.role === 'buyer' && !chat.selected && chat.threads.length) {
                const text = byId('chat-message')?.value || chat.drafts.get('new') || '';
                chat.selected = chat.threads[0].id;
                if (text)
                    chat.drafts.set(chat.selected, text);
            }
            if (state.role === 'admin' && chat.selected !== beforeSelected)
                return;
            if (state.role === 'buyer' || chat.selected) {
                const requested = chat.selected;
                const raw = await chatRpc(version, 'market_chat_history', { p_thread: requested, p_before: null });
                if (!active() || chat.version !== version || requested !== chat.selected)
                    return;
                const result = decodeHistory(raw, requested);
                if (!chat.selected && result.thread_id)
                    chat.selected = result.thread_id;
                merge(result.messages);
                if (!chat.loadedOlder)
                    chat.hasMore = !!result.has_more;
                // Render saved text immediately; unrelated call summaries must not delay it.
                paint();
                // Separate call metadata is not text, never enters AI history or human-priority logic.
                try {
                    const thread = chat.selected ?? null;
                    const [records, human] = await Promise.all([chatRpc(version, 'market_voice_call_records', { p_thread: thread }), chatRpc(version, 'market_human_call_history', { p_thread: thread }).catch(() => [])]);
                    if (!active() || chat.version !== version || thread !== chat.selected)
                        return;
                    chat.calls = decodeCalls(records, human);
                }
                catch { }
            }
            const threadMode = selectedThread();
            const until = Date.parse(threadMode?.ai_wait_until || '');
            const humanUntil = Date.parse(threadMode?.human_until || '');
            status(until > Date.now() ? 'Human priority · AI waits ' + Math.max(1, Math.ceil((until - Date.now()) / 1000)) + 's' : humanUntil > Date.now() ? 'Human support active · AI waits for reply' : 'Updated · refreshes every 4 seconds');
            paint();
        }
        catch (e) {
            if (active() && chat.version === version)
                status('Could not refresh. Trying again…');
        }
        finally {
            if (chat.version === version)
                chat.loading = false;
        }
    }
    function activateChat() {
        ensureOwner();
        if (!active())
            return;
        paint();
        if (chat.timer === null)
            chat.timer = setInterval(() => refreshChat(), 4000);
        refreshChat(true);
    }
    function mountChat() {
        ensureOwner();
        if (state.role === 'buyer' && state.productQuestion) {
            if (!chat.drafts.get(draftKey()))
                chat.drafts.set(draftKey(), state.productQuestion);
            state.productQuestion = null;
        }
        if (active())
            paint();
        else
            draw();
    }
    function saveDraft() { const el = byId('chat-message'); if (el)
        chat.drafts.set(draftKey(), el.value); }
    function openThread(id) {
        saveDraft();
        if (!chat.threads.some(t => t.id === id))
            return;
        if (state.role === 'admin' && !chat.selected && !history.state?.ssThread) {
            threadHistoryURL = location.href;
            history.pushState({ ...history.state, ssThread: true }, '', location.href);
        }
        chat.selected = id;
        chat.messages = [];
        chat.calls = [];
        chat.hasMore = false;
        chat.loadedOlder = false;
        chat.loading = false;
        chat.version = ++nextVersion;
        requestRender();
    }
    async function older() {
        if (!chat.hasMore || !chat.messages.length || !active())
            return;
        const version = chat.version, id = chat.selected;
        const raw = await chatRpc(version, 'market_chat_history', { p_thread: id, p_before: chat.messages[0].id });
        if (!active() || chat.version !== version || chat.selected !== id)
            return;
        const result = decodeHistory(raw, id);
        merge(result.messages);
        chat.loadedOlder = true;
        chat.hasMore = !!result.has_more;
        paint({ older: true });
    }
    function handleChatClick(d) {
        if (d.humanCall !== undefined) {
            if (active() && (state.role === 'buyer' || chat.selected))
                calls.dial(chat.selected);
            return true;
        }
        if (d.reviewChatDraft !== undefined) {
            if (active() && state.role === 'buyer') {
                const m = chat.messages.find(x => x.sender_role === 'ai' && String(x.id) === String(d.reviewChatDraft));
                if (m && draftPresentation(m, 'buyer')?.kind === 'pending')
                    startChatOrder(m.order_draft);
            }
            return true;
        }
        if (d.chatThread) {
            if (active() && state.role === 'admin')
                openThread(d.chatThread);
            return true;
        }
        if (d.chatBack !== undefined) {
            if (state.role === 'admin' && chat.selected && history.state?.ssThread && threadHistoryURL === location.href) {
                history.back();
                return true;
            }
            saveDraft();
            if (state.role === 'admin') {
                chat.selected = null;
                chat.messages = [];
                chat.calls = [];
                chat.hasMore = false;
                chat.loadedOlder = false;
                chat.loading = false;
                chat.version = ++nextVersion;
                requestRender();
            }
            else {
                state.page = 'store';
                requestRender();
            }
            return true;
        }
        if (d.chatExit !== undefined) {
            state.page = 'admin';
            requestRender();
            return true;
        }
        if (d.chatRefresh !== undefined) {
            run(() => refreshChat(true));
            return true;
        }
        if (d.chatOlder !== undefined) {
            run(older);
            return true;
        }
        if (d.chatEmojiToggle !== undefined) {
            const el = byId('chat-emojis');
            if (el)
                el.hidden = !el.hidden;
            return true;
        }
        if (d.chatEmoji) {
            const el = byId('chat-message');
            if (el) {
                if (el.value.length + d.chatEmoji.length <= (state.role === 'buyer' ? 1200 : 2000))
                    el.value += d.chatEmoji;
                el.focus();
                saveDraft();
            }
            return true;
        }
        return false;
    }
    function handleChatInput(e) { if (e.target instanceof HTMLElement && e.target.id === 'chat-message' && active())
        saveDraft(); }
    function handleChatSubmit(f, d) {
        if (f.dataset.form !== 'market-chat')
            return false;
        if (!active() || !state.role || (state.role === 'admin' && !chat.selected))
            return true;
        const value = d.get('message'), text = typeof value === 'string' ? value.trim() : '', thread = chat.selected, version = chat.version;
        const expected = state.role, askAI = expected === 'buyer';
        if (text.length > (askAI ? 1200 : 2000)) {
            toast(askAI ? 'AI questions must be 1200 characters or less.' : 'Messages must be 2000 characters or less.');
            return true;
        }
        if (!text) {
            toast('Write a message first.');
            return true;
        }
        const finger = JSON.stringify([state.role === 'buyer' ? 'buyer' : thread, text]);
        if (!chat.pending.has(finger))
            chat.pending.set(finger, crypto.randomUUID());
        const key = chat.pending.get(finger);
        if (!key)
            return true;
        run(async () => {
            const raw = await chatRpc(version, 'market_chat_send', { p_thread: thread, p_text: text, p_key: key });
            if (!active() || chat.version !== version)
                return;
            const result = decodeSend(raw, expected, thread);
            chat.selected = result.thread_id;
            merge([result]);
            chat.pending.delete(finger);
            chat.drafts.delete('new');
            chat.drafts.delete(draftKey());
            const el = byId('chat-message');
            if (el && el.value.trim() === text)
                el.value = '';
            else if (el)
                saveDraft();
            const picker = byId('chat-emojis');
            if (picker)
                picker.hidden = true;
            paint({ forceBottom: true });
            // Send the persisted message ID to AI immediately; do not wait on four
            // unrelated inbox/history RPCs before starting the model.
            if (askAI) {
                if (!isProviderEnabled()) {
                    toast('Gemini is disabled in this private QA. Your message is saved in the shared Inbox; the live scheduler may process it.');
                    await refreshChat(true);
                    return;
                }
                status('Gemini is preparing a reply…');
                try {
                    const token = await currentAccess();
                    if (!still(version) || chat.selected !== result.thread_id)
                        return;
                    const response = await fetch(AI_TEXT_ENDPOINT, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ threadId: result.thread_id, messageId: result.id }), cache: 'no-store' });
                    const answer = record(await response.json().catch(() => null));
                    if (!active() || chat.version !== version)
                        return;
                    if (!response.ok)
                        toast(typeof answer?.error === 'string' ? answer.error : 'Gemini unavailable. Your message is still in the Inbox for human support.');
                    else if (answer?.reason === 'human-priority')
                        toast('Human support has priority. Gemini may reply if no human responds in 2 minutes.');
                    await refreshChat(true);
                }
                catch (e) {
                    if (active() && chat.version === version) {
                        toast('Gemini unavailable. Your message is still in the Inbox for human support.');
                        await refreshChat(true);
                    }
                }
            }
            else
                await refreshChat(true);
        });
        return true;
    }
    window.addEventListener('salessathi-voice-recorded', () => { if (active())
        void refreshChat(true); });
    window.addEventListener('popstate', e => { if (threadHistoryURL === location.href && !history.state?.ssThread && active() && state.role === 'admin' && chat.selected) {
        threadHistoryURL = null;
        e.stopImmediatePropagation();
        handleChatClick({ chatBack: '' });
    } });
    return { stopChat, activateChat, mountChat, handleChatClick, handleChatInput, handleChatSubmit };
}
