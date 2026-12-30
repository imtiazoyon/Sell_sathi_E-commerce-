export function createSavedAddresses(p) {
    const { state, subject, rpc, run, toast, mountAddressView, unmountAddressView, addressDraft, readAddressForm, addressChange, addressReceipt, decodeSavedAddresses } = p;
    // Account-only sample details are transient, never put in browser storage or AI context.
    const buyer = () => !!p.session() && !p.session()?.recovery && state.role === 'buyer' && typeof state.data.email === 'string' && !!state.data.email;
    const scope = () => buyer() ? JSON.stringify([p.generation(), subject(p.session()?.access_token), state.data.email]) : null;
    let owner = null, records = [], editor = null, loaded = false, loading = false, failed = false, epoch = 0, restoreFocus = null;
    function resetSavedAddresses() {
        unmountAddressView();
        owner = null;
        records = [];
        editor = null;
        loaded = false;
        loading = false;
        failed = false;
        restoreFocus = null;
        epoch++;
    }
    function unmountSavedAddresses() {
        restoreFocus = null;
        const el = document.activeElement, form = el?.closest('[data-form="saved-address-change"]');
        if (state.page === 'account' && form instanceof HTMLFormElement && editor && owner === scope() && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && el.name) {
            capture(form);
            restoreFocus = { owner, id: editor.id, revision: editor.revision, name: el.name, start: el instanceof HTMLSelectElement ? null : el.selectionStart, end: el instanceof HTMLSelectElement ? null : el.selectionEnd };
        }
        unmountAddressView();
    }
    function syncOwner() {
        const key = scope();
        if (!key) {
            if (owner !== null)
                resetSavedAddresses();
            return false;
        }
        if (owner !== key) {
            resetSavedAddresses();
            owner = key;
        }
        return true;
    }
    const current = (token, identity) => !!identity && epoch === token && owner === identity && scope() === identity;
    function capture(form) {
        if (!editor || !buyer() || owner !== scope())
            return;
        const d = new FormData(form);
        editor.values = { label: String(d.get('label') || ''), ...readAddressForm(d) };
    }
    function paint() {
        if (!buyer() || owner !== scope())
            return;
        const panel = document.querySelector('[data-saved-address-panel-host]'), picker = document.querySelector('[data-saved-address-picker-host]');
        const host = panel || picker;
        if (!host)
            return;
        mountAddressView(host, panel ? 'panel' : 'picker', { loaded, failed, records, editor: editor ? { ...editor, values: { ...addressDraft(editor.values), label: String(editor.values.label || '') } } : null, capture });
        const f = restoreFocus;
        restoreFocus = null;
        if (panel && f && editor?.id === f.id && editor.revision === f.revision && owner === f.owner) {
            const field = panel.querySelector('[data-form="saved-address-change"]')?.elements.namedItem(f.name);
            if (field instanceof HTMLElement) {
                field.focus({ preventScroll: true });
                if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && f.start !== null && f.end !== null)
                    try {
                        field.setSelectionRange(f.start, f.end);
                    }
                    catch { }
            }
        }
    }
    async function load() {
        if (!syncOwner() || loading)
            return;
        loading = true;
        failed = false;
        const token = epoch, identity = owner;
        const guard = () => current(token, identity);
        try {
            const result = await rpc('account_saved_addresses', {}, true, false, guard);
            if (guard()) {
                records = decodeSavedAddresses(result);
                loaded = true;
            }
        }
        catch {
            if (guard()) {
                records = [];
                loaded = false;
                failed = true;
            }
        }
        finally {
            if (guard()) {
                loading = false;
                paint();
            }
            else if (epoch === token) {
                resetSavedAddresses();
                mountSavedAddresses();
            }
        }
    }
    function mountSavedAddresses() {
        if (!syncOwner())
            return;
        if (!document.querySelector('[data-saved-address-panel-host],[data-saved-address-picker-host]'))
            return;
        paint();
        if (!loaded && !loading && !failed)
            void load();
    }
    const find = (id) => records.find(a => a.id === id);
    const message = 'Could not change the sample address. Check your details or refresh the page.';
    async function write(action, id, revision, label, address) {
        const token = epoch, identity = owner, guard = () => current(token, identity);
        try {
            const request = addressChange(action, id, revision, label, address);
            const receipt = await rpc('account_saved_address_change', request, true, false, guard);
            if (guard()) {
                if (!addressReceipt(receipt, request))
                    throw Error('Invalid address receipt');
                editor = null;
                loaded = false;
                await load();
                if (guard())
                    toast(action === 'delete' ? 'Sample address deleted. Existing orders are unchanged.' : 'Sample address saved.');
            }
            else if (epoch === token) {
                resetSavedAddresses();
                mountSavedAddresses();
            }
        }
        catch {
            if (guard())
                toast(message);
            else if (epoch === token) {
                resetSavedAddresses();
                mountSavedAddresses();
            }
        }
    }
    function handleSavedAddressClick(_event, d) {
        if (!['addressNew', 'addressEdit', 'addressDelete', 'addressCancel', 'addressUse', 'addressRetry'].some(k => d[k] !== undefined))
            return false;
        if (!syncOwner())
            return true;
        if (d.addressRetry !== undefined) {
            loaded = false;
            failed = false;
            paint();
            void load();
            return true;
        }
        if (d.addressNew !== undefined && loaded && records.length < 5) {
            editor = { id: crypto.randomUUID(), revision: 0, values: {} };
            paint();
            return true;
        }
        if (d.addressCancel !== undefined) {
            editor = null;
            paint();
            return true;
        }
        if (d.addressEdit !== undefined) {
            const a = find(d.addressEdit);
            if (a) {
                editor = { id: a.id, revision: a.revision, values: { ...a.address, label: a.label } };
                paint();
            }
            return true;
        }
        if (d.addressDelete !== undefined) {
            const a = find(d.addressDelete);
            if (a && window.confirm('Delete this saved sample address? Existing demo orders will not change.'))
                run(() => write('delete', a.id, a.revision, null, null));
            return true;
        }
        if (d.addressUse !== undefined) {
            const a = find(d.addressUse), form = document.querySelector('[data-form="delivery-checkout"]');
            if (a && form && state.page === 'checkout') {
                const chosen = addressDraft(a.address);
                for (const [k, value] of Object.entries(chosen)) {
                    const field = form.elements.namedItem(k);
                    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)
                        field.value = value;
                }
                const method = new FormData(form).get('payment_method');
                state.checkoutDraft = { ...(typeof state.checkoutDraft === 'object' && state.checkoutDraft !== null ? state.checkoutDraft : {}), ...chosen, ...(method ? { payment_method: method } : {}) };
                const district = form.elements.namedItem('district');
                if (district instanceof HTMLSelectElement)
                    district.dispatchEvent(new Event('change', { bubbles: true }));
                toast('Sample address selected. Review the delivery details before placing an order.');
            }
            return true;
        }
        return true;
    }
    function handleSavedAddressSubmit(form, data) {
        if (form.dataset.form !== 'saved-address-change')
            return false;
        if (!syncOwner() || !editor || !form.reportValidity())
            return true;
        capture(form);
        const draft = editor, address = readAddressForm(data), label = String(data.get('label') || '');
        run(() => write(draft.revision ? 'update' : 'create', draft.id, draft.revision, label, address));
        return true;
    }
    return { resetSavedAddresses, unmountSavedAddresses, mountSavedAddresses, handleSavedAddressClick, handleSavedAddressSubmit };
}
