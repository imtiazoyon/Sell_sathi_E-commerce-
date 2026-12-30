import { restoredPage } from './router-runtime.js';
export function createBootstrap(p) {
    function restoreSession() {
        const redirectResult = p.handleRedirect(), session = p.session(), generation = p.generation(), s = p.state;
        if (session?.recovery) {
            s.page = 'login';
            p.render();
            return;
        }
        if (session) {
            p.run(async () => {
                try {
                    await p.refresh();
                    if (generation !== p.generation())
                        return;
                    s.page = restoredPage(s.role, p.routePage(), p.linkedProduct);
                    p.render();
                }
                catch (e) {
                    if (!p.session()) {
                        p.resetLocal();
                        s.page = 'login';
                        p.render();
                        p.toast('Session expired. Please sign in.');
                    }
                    else if (generation === p.generation()) {
                        p.unmountStorefront();
                        p.app.innerHTML = '<div class="panel"><h2>Connection unavailable</h2><p>Your sign-in is saved. Retry when connected.</p><button data-session-retry>Retry</button></div>';
                        p.app.querySelector('[data-session-retry]')?.addEventListener('click', restoreSession, { once: true });
                    }
                }
            });
            return;
        }
        p.run(async () => {
            try {
                const rows = await p.rpc('lab_public_catalog', {});
                if (generation !== p.generation() || p.session())
                    return;
                if (!Array.isArray(rows))
                    throw Error('Store unavailable.');
                s.data.products = rows;
                p.render();
                if (redirectResult === 'error')
                    p.toast('Email link expired or invalid. Please request a new one.');
            }
            catch (e) {
                if (generation === p.generation() && !p.session()) {
                    p.unmountStorefront();
                    p.app.innerHTML = '<div class="panel"><h2>Store unavailable</h2><p>Check your connection and refresh.</p><button data-nav="store">Retry</button></div>';
                    throw e;
                }
            }
        });
    }
    return { restoreSession };
}
