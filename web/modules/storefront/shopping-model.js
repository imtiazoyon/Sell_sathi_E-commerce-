// src/catalog/model.ts
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function text(v) {
  return typeof v === "string" ? v : "";
}
function number(v) {
  return typeof v === "number" || typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
}
function safeImg(source) {
  const src = String(source || "");
  if (/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) && src.length <= 11e4) return src;
  try {
    const u = new URL(src);
    if (u.origin === "https://cdn.dummyjson.com" && u.pathname.startsWith("/product-images/") && u.pathname.endsWith(".webp") && !u.username && !u.password && !u.search && !u.hash) return u.href;
  } catch {
  }
  return "";
}
function asPublicProduct(input) {
  const p = record(input);
  if (!p || p.active !== true) return null;
  const id = number(p.id), price = number(p.price), stock = number(p.stock), rating = number(p.rating), discount = number(p.discount);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647 || !Number.isSafeInteger(price) || price < 1 || price > 1e8 || !Number.isSafeInteger(stock) || stock < 0 || stock > 1e5 || !Number.isFinite(rating) || !Number.isFinite(discount) || !text(p.title) || !text(p.category)) return null;
  return { id, title: text(p.title), category: text(p.category), description: text(p.description), active: true, price, stock, rating, discount, image: safeImg(p.image), variant_family: text(p.variant_family), variant_size: text(p.variant_size), variant_color: text(p.variant_color) };
}
function publicProducts(input) {
  if (!Array.isArray(input)) return [];
  const seen = /* @__PURE__ */ new Set();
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

// src/catalog/shopping.ts
function record2(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v : null;
}
function idOf(v) {
  const n = typeof v === "number" ? v : typeof v === "string" && /^[1-9]\d{0,9}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 1 && n <= 2147483647 ? n : null;
}
function quantityOf(v) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 1 && n <= 99 ? n : null;
}
function readCart(value) {
  const data = record2(value), result = {};
  if (!data) return result;
  for (const [key, raw] of Object.entries(data)) {
    const id = idOf(key), qty = quantityOf(raw);
    if (id !== null && String(id) === key && qty !== null && typeof raw === "number") result[key] = qty;
  }
  return result;
}
function cartCount(cart) {
  return Object.values(readCart(cart)).reduce((sum, n) => sum + n, 0);
}
function exactProduct(products, id) {
  const key = idOf(id);
  if (key === null || !Array.isArray(products)) return null;
  const matches = products.filter((p) => idOf(record2(p)?.id) === key);
  return matches.length === 1 ? asPublicProduct(matches[0]) : null;
}
function canChoose(product, qty, existing = 0) {
  const n = quantityOf(qty);
  return product !== null && n !== null && Number.isSafeInteger(existing) && existing >= 0 && existing + n <= Math.min(product.stock, 99);
}
function detailModel(input, products) {
  const seed = asPublicProduct(input), p = seed && exactProduct(products, seed.id);
  if (!p) return null;
  const counts = /* @__PURE__ */ new Map();
  if (Array.isArray(products)) for (const raw of products) {
    const id = idOf(record2(raw)?.id);
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const all = publicProducts(products).filter((x) => counts.get(x.id) === 1);
  const choices = p.variant_family ? all.filter((x) => x.variant_family && x.variant_family.toLowerCase() === p.variant_family.toLowerCase()).sort((a, b) => a.id - b.id) : [];
  const related = all.filter((x) => x.id !== p.id && x.category === p.category).sort((a, b) => b.rating - a.rating).slice(0, 8);
  return { product: p, choices, related };
}
function cartModel(products, cart) {
  const rows = Object.entries(readCart(cart)).map(([id, quantity]) => {
    const p = exactProduct(products, id);
    return { id: Number(id), quantity, product: p, available: canChoose(p, quantity) };
  });
  const total = rows.reduce((n, x) => n + (x.product?.price ?? 0) * x.quantity, 0);
  return { rows, total, unavailable: rows.some((x) => !x.available) };
}
function label(v) {
  if (v === void 0 || v === null) return null;
  if (typeof v === "string") return v;
  throw Error("Cart changed. Review your items.");
}
function line(raw, quantity) {
  const id = idOf(raw.id);
  if (id === null || typeof raw.price !== "number" || !Number.isSafeInteger(raw.price) || raw.price < 1 || raw.price > 1e8 || typeof raw.title !== "string" || !raw.title.trim()) throw Error("Cart changed. Review your items.");
  return { id, quantity, price: raw.price, title: raw.title, variant_family: label(raw.variant_family), variant_size: label(raw.variant_size), variant_color: label(raw.variant_color) };
}
function draftLines(draft) {
  if (!Array.isArray(draft.items) || draft.items.length < 1 || draft.items.length > 3) throw Error("Order draft is unavailable. Ask AI for a fresh quote.");
  const rows = [], seen = /* @__PURE__ */ new Set();
  for (const value of draft.items) {
    const p = record2(value), qty = quantityOf(p?.quantity);
    if (!p || qty === null || typeof p.quantity !== "number") throw Error("Order draft is unavailable. Ask AI for a fresh quote.");
    const item = line(p, qty);
    if (seen.has(item.id)) throw Error("Order draft is unavailable. Ask AI for a fresh quote.");
    seen.add(item.id);
    rows.push(item);
  }
  return rows;
}
function checkoutLines(products, cart, quick, draft) {
  if (draft !== null && draft !== void 0) {
    const d = record2(draft);
    if (!d) throw Error("Order draft is unavailable.");
    return draftLines(d);
  }
  const q = quick === null || quick === void 0 ? null : record2(quick);
  if (quick != null && !q) throw Error("Product price changed. Open the product and review again.");
  const c = record2(cart);
  if (!q && !c) throw Error("Cart changed. Review your items.");
  const entries = q ? [[q.id, q.quantity]] : Object.entries(c ?? {});
  if (!Array.isArray(products)) throw Error("Cart changed. Review your items.");
  return entries.map(([id, v]) => {
    const key = idOf(id), qty = quantityOf(v), p = exactProduct(products, key);
    if (key === null || qty === null || typeof v !== "number" || !canChoose(p, qty)) throw Error("Cart changed. Review your items.");
    const raw = products.map(record2).find((x) => idOf(x?.id) === key);
    if (!raw) throw Error("Cart changed. Review your items.");
    if (q && raw.price !== q.price) throw Error("Product price changed. Open the product and review again.");
    return line(raw, qty);
  });
}
export {
  canChoose,
  cartCount,
  cartModel,
  checkoutLines,
  detailModel,
  exactProduct,
  quantityOf,
  readCart
};
