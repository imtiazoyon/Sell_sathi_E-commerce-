export function createSellerProductEditor(p) {
    const { state, product, detail, showModal, run, closeModal, toast, requestRender, modal, mutate, refresh, saveVariant, sellerScope, sellerProduct, sellerProducts, paintEditor, productFields, exactProductRevision, photoAllowed, productReceipt } = p;
    function productForm(p = null) {
        if (!sellerScope() || state.page !== 'admin' || state.adminTab !== 'products') {
            toast('Seller access required.');
            return;
        }
        const model = p ? sellerProduct(p) : null;
        if (p && !model) {
            toast('Product unavailable. Refresh the catalog.');
            return;
        }
        showModal('', 'editor', (host) => paintEditor(host, model, sellerProducts(state.data.products)));
    }
    async function photo(file) {
        if (file === null || file instanceof File && !file.size)
            return null;
        if (!(file instanceof File))
            throw Error("Choose an image smaller than 10 MB.");
        if (!photoAllowed(file))
            throw new Error('Choose an image smaller than 10 MB.');
        const img = new Image(), url = URL.createObjectURL(file);
        try {
            img.src = url;
            await img.decode();
            const canvas = document.createElement('canvas'), ratio = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
            canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
            const ctx = canvas.getContext('2d');
            if (!ctx)
                throw Error('Image compression unavailable.');
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            for (const quality of [0.75, 0.6, 0.45, 0.3]) {
                const u = canvas.toDataURL('image/jpeg', quality);
                if (u.startsWith('data:image/jpeg;base64,') && u.length <= 108000)
                    return u;
            }
            throw new Error('Image is too large; choose a smaller one.');
        }
        finally {
            URL.revokeObjectURL(url);
        }
    }
    const inCatalog = () => state.page === 'admin' && state.adminTab === 'products';
    const find = (id) => sellerProduct(product(id));
    function scopeGuard(scope) { return () => !!scope && sellerScope() === scope; }
    async function refreshSaved(guard, message) {
        if (!guard())
            return;
        toast(message);
        try {
            await refresh(guard);
            if (guard())
                requestRender();
        }
        catch {
            if (guard())
                toast(message + ' Refresh to view it.');
        }
    }
    function handleProductsClick(_e, d) {
        if (d.variantSku) {
            const p = product(d.variantSku);
            if (p && typeof p === 'object' && p.active === true && p.variant_family)
                detail(p);
            return true;
        }
        if (d.newProduct === undefined && !d.edit && !d.visibility && !d.delete)
            return false;
        const scope = sellerScope();
        if (!scope || !inCatalog())
            return true;
        const guard = scopeGuard(scope);
        if (d.newProduct !== undefined) {
            productForm();
            return true;
        }
        if (d.edit) {
            const p = find(d.edit);
            if (p)
                productForm(p);
            else
                toast('Product unavailable. Refresh the catalog.');
            return true;
        }
        const p = find(d.visibility || d.delete);
        if (!p)
            return true;
        const del = !!d.delete;
        const message = del ? 'Delete ' + p.title + ' from the store and admin catalog? Existing order history will be preserved.' : (p.active ? 'Hide ' : 'Show ') + p.title + ' in the storefront?';
        if (confirm(message))
            run(async () => {
                if (!guard() || !inCatalog() || !exactProductRevision(find(p.id), p.id, p.revision))
                    throw Error('Product changed. Reopen and review before saving.');
                await mutate(del ? 'product_delete' : 'product_hide', { id: p.id, revision: p.revision, ...(del ? {} : { active: !p.active }) }, null, guard, result => { if (!productReceipt(result, p.id, del))
                    throw Error('Invalid product receipt. Refresh and verify.'); });
                await refreshSaved(guard, 'Changes saved.');
            });
        return true;
    }
    function handleProductsSubmit(f, d) {
        const variant = f.dataset.form === 'product-variant';
        if (!variant && f.dataset.form !== 'product')
            return false;
        const scope = sellerScope();
        if (!scope || !inCatalog() || !modal.open || !modal.contains(f) || modal.dataset.view !== 'editor')
            return true;
        const guard = scopeGuard(scope), sameEditor = () => guard() && inCatalog() && f.isConnected && modal.open && modal.dataset.view === 'editor' && modal.contains(f);
        run(async () => {
            if (!sameEditor())
                throw Error('Account or view changed.');
            const p = f.dataset.id ? find(f.dataset.id) : null;
            if ((variant || f.dataset.id) && !exactProductRevision(p, f.dataset.id, f.dataset.revision))
                throw Error('Product changed. Reopen and review before saving.');
            if (variant) {
                await saveVariant(p, d, guard);
                if (sameEditor())
                    closeModal();
                await refreshSaved(guard, 'Variant details saved.');
                return;
            }
            const params = productFields(d), img = await photo(d.get('photo'));
            if (!sameEditor() || (p && !exactProductRevision(find(p.id), p.id, f.dataset.revision)))
                throw Error('Product changed. Reopen and review before saving.');
            if (img)
                params.image = img;
            if (p) {
                params.id = p.id;
                params.revision = p.revision;
            }
            await mutate(p ? 'product_edit' : 'product_add', params, null, guard, result => { if (!productReceipt(result, p?.id ?? null))
                throw Error('Invalid product receipt. Refresh and verify.'); });
            if (sameEditor())
                closeModal();
            await refreshSaved(guard, 'Product saved.');
        });
        return true;
    }
    return { productForm, photo, handleProductsClick, handleProductsSubmit };
}
