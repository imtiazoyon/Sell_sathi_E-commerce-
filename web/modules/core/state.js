import {readCart} from '../storefront/shopping-model.js';
import { STORE } from '../config.js';
// Shared in-memory state and existing sessionStorage format; only this module initializes state.
let legacy = {};
try {
  legacy = JSON.parse(sessionStorage.getItem(STORE) || '{}');
} catch {}
let cart = {};
try {
  cart = readCart(JSON.parse(sessionStorage.getItem(STORE + '-cart') || '{}'));
} catch {}
// Legacy workspace access is no longer used by the storefront. Only remove
// browser-local capability data, not its database records or verified account session.
if(legacy?.token){cart={};}
try{sessionStorage.removeItem(STORE);if(legacy?.token)sessionStorage.removeItem(STORE+'-cart')}catch{}
export const state = {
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
  chatOrderDraft:null,
  quickBuy:null,
  productQuestion:null,
  toastTimer: undefined,
};

export function persist() {
  try {
    sessionStorage.setItem(STORE + '-cart', JSON.stringify(state.cart));
  } catch {}
}
