import { STORE } from './config.js';
// Shared in-memory state and existing sessionStorage format; only this module initializes state.
let saved = {};
try {
  saved = JSON.parse(sessionStorage.getItem(STORE) || '{}');
} catch {}
let cart = {};
try {
  cart = JSON.parse(sessionStorage.getItem(STORE + '-cart') || '{}');
} catch {}
export const state = {
  saved,
  token: saved.token || null,
  role: null,
  data: { products: [], orders: [], audit: [] },
  page: 'store',
  adminTab: 'products',
  q: '',
  cat: '',
  sort: '',
  limit: 24,
  adminQ: '',
  adminLimit: 20,
  busy: false,
  cart,
  chat: [],
  draft: null,
  pendingReq: null,
  toastTimer: undefined,
};

export function persist() {
  try {
    sessionStorage.setItem(STORE, JSON.stringify(state.saved));
    sessionStorage.setItem(STORE + '-cart', JSON.stringify(state.cart));
  } catch {}
}
