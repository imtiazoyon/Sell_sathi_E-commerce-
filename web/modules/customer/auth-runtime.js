export function createAccountUI(p) {
    const { clearChatOrder, clearCouponState, resetAnalytics, resetEngagement, resetSavedAddresses, state, persist, refresh, requestRender, run, paintLogin, paintAccount, authTask, authSubmission, accountIdentity, decodeOrders, subject, signIn, signUp, recover, resend, updatePassword, logoutAccount, friendly } = p;
    let mode = 'login', notice = '';
    function resetLocal() {
        clearChatOrder();
        resetEngagement();
        resetSavedAddresses();
        clearCouponState();
        resetAnalytics();
        state.role = null;
        state.data = { products: [], orders: [], audit: [] };
        state.cart = {};
        state.checkoutDraft = null;
        state.quickBuy = null;
        state.productQuestion = null;
        state.chat = [];
        state.draft = null;
        state.pendingReq = null;
        state.adminQ = '';
        state.adminLimit = 20;
        persist();
    }
    async function accountLogin(email, password) {
        await signIn(email, password);
        const generation = p.generation();
        try {
            const nextPage = state.nextPage;
            resetLocal();
            const data = await refresh();
            if (generation !== p.generation())
                return;
            // No client-supplied role. Verified administrator membership is checked by SQL.
            if (!['buyer', 'admin'].includes(data.role))
                throw Error('Account access is unavailable.');
            state.page = nextPage === 'chat' ? 'chat' : data.role === 'admin' ? 'admin' : 'store';
            state.nextPage = null;
            notice = '';
            mode = 'login';
            requestRender();
        }
        catch (e) {
            if (generation === p.generation()) {
                if (!p.session())
                    resetLocal();
                state.page = 'login';
            }
            throw e;
        }
    }
    function loginView(host) {
        paintLogin(host, { mode, notice, recovery: !!p.session()?.recovery });
    }
    function accountView(host) {
        const session = p.session();
        const identity = session && !session.recovery && accountIdentity(state.data, state.role);
        if (!identity)
            return loginView(host);
        paintAccount(host, { ...identity, orders: decodeOrders(state.data.orders, identity.role) }, JSON.stringify([p.generation(), subject(session?.access_token), identity.email, identity.role]));
    }
    function handleAuthClick(_e, d) {
        if (d.authMode && !p.session()?.recovery && (d.authMode === 'login' || d.authMode === 'register' || d.authMode === 'forgot' || d.authMode === 'resend')) {
            mode = d.authMode;
            notice = '';
            state.page = 'login';
            requestRender();
            return true;
        }
        if (d.logout !== undefined) {
            if (!confirm('Are you sure you want to log out?'))
                return true;
            run(async () => { await logoutAccount(); resetLocal(); state.page = 'login'; mode = 'login'; notice = ''; state.nextPage = null; requestRender(); });
            return true;
        }
        return false;
    }
    function handleAuthSubmit(f, d) {
        const task = f.dataset.form;
        if (!authTask(task))
            return false;
        if (p.session()?.recovery && task !== 'account-reset')
            return true;
        run(async () => {
            try {
                const input = authSubmission(task, d, !!p.session()?.recovery);
                if (input.task === 'account-login')
                    return await accountLogin(input.email, input.password);
                if (input.task === 'account-register') {
                    await signUp(input.name, input.email, input.password);
                    notice = 'If the email can be registered, a verification link will arrive. Confirm it before signing in.';
                }
                else if (input.task === 'account-forgot') {
                    await recover(input.email);
                    notice = 'If this email has an account, a reset link will arrive.';
                }
                else if (input.task === 'account-resend') {
                    await resend(input.email);
                    notice = 'If verification is pending, check your inbox for a link.';
                }
                else if (input.task === 'account-reset') {
                    await updatePassword(input.password);
                    resetLocal();
                    notice = 'Password updated. Please sign in again.';
                }
                mode = 'login';
                state.page = 'login';
                requestRender();
            }
            catch (e) {
                throw Error(friendly(e));
            }
        });
        return true;
    }
    return { resetLocal, loginView, accountView, handleAuthClick, handleAuthSubmit };
}
