export function createSellerSettings(p) {
    const { state, run, toast, requestRender, mutate, refresh, sellerScope, websiteConfig, settingsSave, settingsReceipt, auditRows, paintTools } = p;
    const cfg = () => websiteConfig(state.data.settings);
    function maintenanceView(host) {
        if (!sellerScope()) {
            paintTools(host, { kind: 'denied' });
            return;
        }
        paintTools(host, { kind: 'settings', config: cfg(), audit: auditRows(state.data.audit) });
    }
    function handleSettingsSubmit(f, d) {
        if (f.dataset.form !== 'site-settings')
            return false;
        const scope = sellerScope(), guard = () => !!scope && sellerScope() === scope;
        if (!scope || state.page !== 'admin' || state.adminTab !== 'maintenance' || !f.reportValidity())
            return true;
        run(async () => {
            if (!guard() || state.page !== 'admin' || state.adminTab !== 'maintenance' || !f.isConnected)
                throw Error('Account or view changed.');
            const p = settingsSave(d);
            await mutate('site_update', p, null, guard, result => { if (!settingsReceipt(result))
                throw Error('Invalid settings receipt. Refresh and verify.'); });
            if (!guard())
                return;
            toast('Changes saved.');
            try {
                await refresh(guard);
                if (guard())
                    requestRender();
            }
            catch {
                if (guard())
                    toast('Action completed, but refresh failed. Use Refresh.');
            }
        });
        return true;
    }
    return { cfg, maintenanceView, handleSettingsSubmit };
}
