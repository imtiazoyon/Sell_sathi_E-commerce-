function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null; }
function text(v) { return typeof v === 'string' ? v : ''; }
function number(v) { return typeof v === 'number' || typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; }
export function safeImg(source) {
    const src = String(source || '');
    if (/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) && src.length <= 110000)
        return src;
    try {
        const u = new URL(src);
        if (u.origin === 'https://cdn.dummyjson.com' && u.pathname.startsWith('/product-images/') && u.pathname.endsWith('.webp') && !u.username && !u.password && !u.search && !u.hash)
            return u.href;
    }
    catch { }
    return '';
}
export function variantLabel(input) {
    const p = record(input);
    if (!p?.variant_family)
        return '';
    return [p.variant_family, p.variant_size ? 'Size: ' + String(p.variant_size) : '', p.variant_color ? 'Color: ' + String(p.variant_color) : ''].filter(Boolean).join(' · ');
}
export function asPublicProduct(input) {
    const p = record(input);
    if (!p || p.active !== true)
        return null;
    const id = number(p.id), price = number(p.price), stock = number(p.stock), rating = number(p.rating), discount = number(p.discount);
    // Do not create clickable or purchasable cards for malformed records.
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647 || !Number.isSafeInteger(price) || price < 1 || price > 100000000 || !Number.isSafeInteger(stock) || stock < 0 || stock > 100000 || !Number.isFinite(rating) || !Number.isFinite(discount) || !text(p.title) || !text(p.category))
        return null;
    return { id, title: text(p.title), category: text(p.category), description: text(p.description), active: true, price, stock, rating, discount, image: safeImg(p.image), variant_family: text(p.variant_family), variant_size: text(p.variant_size), variant_color: text(p.variant_color) };
}
export function publicProducts(input) {
    if (!Array.isArray(input))
        return [];
    const seen = new Set();
    const result = [];
    for (const raw of input) {
        const p = asPublicProduct(raw);
        if (p && !seen.has(p.id)) {
            result.push(p);
            seen.add(p.id);
        }
    }
    return result;
}
export const pretty = (s) => s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
export function buildCatalogModel(input, query) {
    const all = publicProducts(input), cats = [...new Set(all.map(p => p.category))].sort();
    const needle = query.q.toLowerCase();
    const rows = all.filter(p => (!query.cat || p.category === query.cat) && (!needle || [p.title, p.category, p.description, p.variant_family, p.variant_size, p.variant_color, String(p.id)].some(t => t.toLowerCase().includes(needle))));
    if (query.sort === 'price-low')
        rows.sort((a, b) => a.price - b.price);
    if (query.sort === 'price-high')
        rows.sort((a, b) => b.price - a.price);
    if (query.sort === 'rating')
        rows.sort((a, b) => b.rating - a.rating);
    const featured = [...all].sort((a, b) => b.discount - a.discount).slice(0, 6);
    const shown = rows.slice(0, Math.max(0, query.limit));
    return { all, cats, rows, shown, featured, remaining: Math.max(0, rows.length - shown.length) };
}
