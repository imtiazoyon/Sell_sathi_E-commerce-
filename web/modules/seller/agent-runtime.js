export function createSellerAgent(p) {
    const { state, requestRender, run, toast, cfg, mutate, refresh, sellerScope, agentMessages, evaluateCommand, agentReceipt, paintTools } = p;
    let chatScope = null, draftScope = null;
    const onAgent = () => state.page === 'admin' && state.adminTab === 'agent';
    function scoped() {
        const scope = sellerScope();
        if (!scope)
            return null;
        if (chatScope !== scope) {
            chatScope = scope;
            draftScope = null;
            state.chat = [];
            state.draft = null;
        }
        return scope;
    }
    function agentView(host) {
        const scope = scoped();
        if (!scope) {
            paintTools(host, { kind: 'denied' });
            return;
        }
        paintTools(host, { kind: 'agent', chat: agentMessages(state.chat), draft: draftScope === scope ? state.draft : null });
    }
    function askAgent(raw) {
        const scope = scoped();
        if (!scope || !onAgent() || typeof raw !== 'string' || raw.length > 500)
            return;
        state.chat.push({ mine: true, text: raw });
        const result = evaluateCommand(raw, state.data, cfg(), () => crypto.randomUUID());
        state.draft = result.draft;
        draftScope = result.draft ? scope : null;
        state.chat.push({ mine: false, text: result.message });
        requestRender();
    }
    function handleAgentClick(_e, d) {
        if (!d.ask && d.reject === undefined && d.approve === undefined)
            return false;
        const scope = scoped();
        if (!scope || !onAgent())
            return true;
        if (d.ask) {
            askAgent(d.ask);
            return true;
        }
        if (d.reject !== undefined) {
            state.draft = null;
            draftScope = null;
            state.chat.push({ mine: false, text: 'Cancelled. No change made.' });
            requestRender();
            return true;
        }
        if (d.approve !== undefined && state.draft && draftScope === scope) {
            const a = state.draft, guard = () => sellerScope() === scope && chatScope === scope;
            run(async () => {
                if (!guard() || !onAgent() || state.draft !== a || draftScope !== scope)
                    throw Error('Action changed. Review it again.');
                await mutate(a.action, a.data, a.key, guard, result => { if (!agentReceipt(result, a))
                    throw Error('Invalid action receipt. Refresh and verify.'); });
                if (!guard())
                    return;
                if (state.draft === a) {
                    state.draft = null;
                    draftScope = null;
                }
                state.chat.push({ mine: false, text: 'Approved action completed.' });
                try {
                    await refresh(guard);
                }
                catch {
                    if (guard())
                        toast('Action completed. Refresh to see changes.');
                }
                if (guard())
                    requestRender();
            });
        }
        return true;
    }
    function handleAgentSubmit(f, d) {
        if (f.dataset.form !== 'agent')
            return false;
        const scope = scoped();
        if (!scope || !onAgent())
            return true;
        const raw = d.get('question'), guard = () => sellerScope() === scope && chatScope === scope && onAgent();
        run(async () => { if (typeof raw !== 'string' || !raw.trim() || raw.length > 500 || !guard())
            return; await refresh(guard); if (guard())
            askAgent(raw); });
        return true;
    }
    return { agentView, askAgent, handleAgentClick, handleAgentSubmit };
}
