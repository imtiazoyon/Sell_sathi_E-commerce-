import {clearChatOrder} from './chat-order.js';
import {handleCouponClick,handleCouponSubmit,handleCouponInput} from './coupons.js';
import {wishlistView,mountWishlist,handleEngagementClick,handleEngagementSubmit} from './engagement.js';
import {mountSavedAddresses,handleSavedAddressClick,handleSavedAddressSubmit} from './saved-addresses.js';
import { cfg, handleSettingsSubmit } from './settings.js';
import { $, app, run, requestRender, registerRenderer, closeModal, toast } from './ui.js';
import { state } from './state.js';
import { session, handleRedirect, logoutAccount } from './account-session.js';
import { loginView, accountView, handleAuthClick, handleAuthSubmit, resetLocal } from './auth.js';
import {
  storeView,
  handleCatalogClick,
  handleCatalogSubmit,
  handleCatalogChange,
} from './catalog.js';
import { checkoutView, handleCheckoutSubmit, handleCheckoutChange } from './checkout.js';
import { cartView, handleCartClick, handleCartChange } from './cart.js';
import { adminView, handleAdminClick, handleAdminSubmit } from './admin.js';
import { rpc, refresh } from './api.js';
import { handleProductsClick, handleProductsSubmit, product, detail } from './products.js';
const productParams=new URLSearchParams(location.search).getAll('product');
const linkedProduct=productParams.length===1&&/^[1-9]\d{0,15}$/.test(productParams[0])&&Number.isSafeInteger(Number(productParams[0]))?Number(productParams[0]):null;
let openedLinkedRole=null;
function showLinkedProduct(){
 if(!linkedProduct||openedLinkedRole===(state.role||'guest'))return;
 openedLinkedRole=state.role||'guest';const p=product(linkedProduct);
 if(p?.active===true)detail(p);else toast('This product is no longer available.');
}
import { handleOrdersClick } from './orders.js';
import { handleAgentClick, handleAgentSubmit } from './agent.js';
import { chatView, activateChat, stopChat, handleChatClick, handleChatInput, handleChatSubmit } from './chat.js';
export function render() {
  const chatting=state.page==='chat'&&session&&!session.recovery&&!!state.role;
  document.body.classList.toggle('chat-active',!!chatting);
  if(!chatting)stopChat();
  document.querySelector('.testbar').textContent =
    'SALESSATHI MARKET • ' + cfg().announcement;
  document.querySelectorAll('[data-seller-only]').forEach(el=>el.hidden=state.role!=='admin'||!session||!!session.recovery);
  document.querySelectorAll('[data-customer-only]').forEach(el=>el.hidden=state.role==='admin');
  // Seller Center has its own explicit Inbox shortcut; keep only that shortcut there.
  document.querySelector('.inbox-head').hidden=state.role==='admin'&&state.page==='admin';
  $('cartCount').textContent = Object.values(state.cart).reduce((a, b) => a + b, 0);
  if (session?.recovery || state.page === 'login' || (!state.role && state.page !== 'store')) {
    app.innerHTML = loginView();
    return;
  }
  if (state.page === 'store') {app.innerHTML = storeView();showLinkedProduct();}
  else if (state.page === 'account') {app.innerHTML = accountView();void mountSavedAddresses();}
  else if(state.page==='wishlist'){app.innerHTML=wishlistView();void mountWishlist();}
  else if (state.page === 'checkout') {app.innerHTML = state.role === 'buyer' ? checkoutView() : loginView();void mountSavedAddresses();}
  else if (state.page === 'cart') app.innerHTML = state.role === 'buyer' ? cartView() : loginView();
  else if (state.page === 'admin') app.innerHTML = adminView();
  else if (state.page === 'chat') {app.innerHTML=chatView();activateChat();}
  else app.innerHTML = storeView();
}

export function nav(p) {
  if(p!=='checkout')clearChatOrder();
  if(session?.recovery){state.page='login';requestRender();return}
  if(p==='admin'&&state.role!=='admin'){p=state.role?'account':'login'}
  if(state.role==='admin'&&['cart','checkout','wishlist'].includes(p)){p='admin';}
  if(p==='chat'&&!state.role)state.nextPage='chat';else if(p!=='chat'&&p!=='login')state.nextPage=null;
  closeModal();
  state.page = p;
  state.q = '';
  state.cat = '';
  state.limit = 24;
  if (p === 'store' && !state.role && !state.data.products.length) {
    run(async () => {
      state.data.products = await rpc('lab_public_catalog', {});
      requestRender();
    });
    return;
  }
  requestRender();
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
}

registerRenderer(render);
document.addEventListener('click', (e) => {
  const button = e.target.closest('button,a[data-product]');
  if (!button) return;
  const d = button.dataset;
  if (d.close !== undefined) {
    closeModal();
    return;
  }
  if (state.busy) return;
  if(session?.recovery){if(d.logout!==undefined)handleAuthClick(e,d);return;}
  if (d.nav) {
    nav(d.nav);
    return;
  }
  if (
    handleCouponClick(e,d) || handleEngagementClick(e,d) || handleSavedAddressClick(e,d) || handleChatClick(d) ||
    handleCatalogClick(e, d) ||
    handleCartClick(e, d) ||
    handleAuthClick(e, d) ||
    handleAdminClick(e, d) ||
    handleProductsClick(e, d) ||
    handleOrdersClick(e, d)
  )
    return;
  if (d.refresh !== undefined) {
    run(async () => {
      await refresh();
      requestRender();
      toast('Data refreshed');
    });
    return;
  }
  handleAgentClick(e, d);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.busy) return;
  const f = e.target,
    d = new FormData(f, e.submitter||undefined);
  handleCouponSubmit(f,d) || handleEngagementSubmit(f,d) || handleSavedAddressSubmit(f,d) || handleCheckoutSubmit(f,d) ||
  handleChatSubmit(f,d) ||
  handleCatalogSubmit(f, d) ||
    handleAuthSubmit(f, d) ||
    handleAdminSubmit(f, d) ||
    handleAgentSubmit(f, d) ||
    handleSettingsSubmit(f, d) ||
    handleProductsSubmit(f, d);
});
document.addEventListener('input',handleChatInput);
document.addEventListener('input',handleCouponInput);
document.addEventListener('change', (e) => {
  handleCatalogChange(e);
  handleCartChange(e);
  handleCheckoutChange(e);
});

const redirectResult=handleRedirect();
if (session?.recovery) {state.page='login';requestRender();}
else if (session)
  run(async () => {
    try {
      await refresh();
      state.page = linkedProduct ? 'store' : state.role === 'admin' ? 'admin' : 'store';
      requestRender();
    } catch (e) {
      await logoutAccount();resetLocal();state.page='login';requestRender();
      toast('Could not restore session. Please log in or retry when connected.');
    }
  });
else
  run(async () => {
    try {
      state.data.products = await rpc('lab_public_catalog', {});
      requestRender();
      if(redirectResult==='error')toast('Email link expired or invalid. Please request a new one.');
    } catch (e) {
      app.innerHTML =
        '<div class="panel"><h2>Store unavailable</h2><p>Check your connection and refresh.</p><button data-nav="store">Retry</button></div>';
      throw e;
    }
  });


// Lightweight, authorized order updates while the customer/seller watches Orders.
// No push or background notification is implied.
let orderPolling=false;
const onOrders=()=>state.page==='account'||(state.page==='admin'&&state.adminTab==='orders');
setInterval(async()=>{
 if(orderPolling||state.busy||document.hidden||!session||session.recovery||!state.role||!onOrders())return;
 orderPolling=true;const before=session,view=state.page,role=state.role;
 try{
  const next=await rpc('account_orders',{},true);
  if(session!==before||state.role!==role||state.page!==view||state.busy||!onOrders()||!Array.isArray(next))return;
  if(JSON.stringify(state.data.orders)!==JSON.stringify(next)){state.data.orders=next;requestRender();}
 }catch{/* Preserve the current session and order view on temporary errors. */}
 finally{orderPolling=false;}
},20000);
