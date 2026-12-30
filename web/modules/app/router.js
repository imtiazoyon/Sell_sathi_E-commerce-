import {cartCount} from '../storefront/shopping-model.js';
import {calls} from '../voice/calling.js';
import {clearChatOrder} from '../inbox/chat-order.js';
import {cfg} from '../seller/settings.js';
import {$, app, run, requestRender, closeModal, toast} from '../core/ui.js';
import {state} from '../core/state.js';
import {session} from '../core/account-session.js';
import {loginView, accountView, unmountAccount} from '../customer/auth.js';
import {storeView,unmountStorefront} from '../storefront/catalog.js';
import {mountCheckoutReview,unmountCheckoutPage} from '../customer/checkout.js';
import {cartView,clearQuickBuy,unmountCart} from '../customer/cart.js';
import {mountSellerOrders,unmountOrders} from '../seller/orders.js';
import {unmountSellerTools} from '../seller/typed/seller-tools-react.js';
import {unmountAnalytics} from '../seller/analytics.js';
import {adminView,unmountSeller} from '../seller/admin.js';
import {rpc} from '../core/api.js';
import {product, detail} from '../storefront/products.js';
import {mountChat, activateChat, stopChat} from '../inbox/chat.js';
import {wishlistView,mountWishlist,unmountWishlist} from '../storefront/engagement.js';
import {mountSavedAddresses,unmountSavedAddresses} from '../customer/saved-addresses.js';

const productParams=new URLSearchParams(location.search).getAll('product');
export const linkedProduct=productParams.length===1&&/^[1-9]\d{0,15}$/.test(productParams[0])&&Number.isSafeInteger(Number(productParams[0]))?Number(productParams[0]):null;
let openedLinkedRole=null;
function showLinkedProduct(){
 if(!linkedProduct||openedLinkedRole===(state.role||'guest'))return;
 openedLinkedRole=state.role||'guest';const p=product(linkedProduct);
 if(p?.active===true)detail(p);else toast('This product is no longer available.');
}


const pages=new Set(['store','login','account','wishlist','checkout','cart','admin','chat']);
let restoring=false,lastPage=null;
export function routePage(){const page=new URLSearchParams(location.hash.slice(1)).get('page');return pages.has(page)?page:null}
function recordRoute(){
 if(restoring||session?.recovery)return;
 if(lastPage===state.page&&routePage()===state.page)return;
 const replace=!!history.state?.marketModal||lastPage===null||lastPage==='login'||state.page==='login';
 lastPage=state.page;
 history[replace?'replaceState':'pushState']({marketPage:state.page},'',location.pathname+location.search+'#page='+state.page);
}
export function registerHistory(){
 window.addEventListener('popstate',()=>{
  if(session?.recovery)return;
  restoring=true;
  try{
   const same=routePage()===state.page;
   const wasOpen=document.getElementById('modal')?.open;
   closeModal(true);
   if(wasOpen&&same)return;
   const page=routePage()||(state.role==='admin'?'admin':'store');
   nav(page);lastPage=state.page;
  }finally{restoring=false}
 });
}

export function render() {
  recordRoute();
  calls.listen();
  const chatting=state.page==='chat'&&session&&!session.recovery&&!!state.role;
  document.body.classList.toggle('chat-active',!!chatting);
  if(!chatting)stopChat();
  document.querySelector('.testbar').textContent =
    'SALESSATHI MARKET • ' + cfg().announcement;
  document.querySelectorAll('[data-seller-only]').forEach(el=>el.hidden=state.role!=='admin'||!session||!!session.recovery);
  document.querySelectorAll('[data-customer-only]').forEach(el=>el.hidden=state.role==='admin');
  // Seller Center has its own explicit Inbox shortcut; keep only that shortcut there.
  document.querySelector('.inbox-head').hidden=state.role==='admin'&&state.page==='admin';
  $('cartCount').textContent = cartCount(state.cart);
  unmountSavedAddresses();
  unmountOrders();unmountAnalytics();unmountSellerTools();
  if(state.page!=='wishlist')unmountWishlist();
  if(state.page!=='checkout'||state.role!=='buyer'||!session||session.recovery)unmountCheckoutPage();
  if (session?.recovery || state.page === 'login' || (!state.role && state.page !== 'store')) {
    unmountStorefront();unmountCart();unmountSeller();unmountWishlist();
    loginView(app);
    return;
  }
  if(state.page!=='account')unmountAccount();
  if(state.page!=='admin')unmountSeller();
  if (state.page !== 'store') unmountStorefront();
  if(state.page!=='cart'||state.role!=='buyer')unmountCart();
  if (state.page === 'store') {storeView();showLinkedProduct();}
  else if (state.page === 'account') {accountView(app);void mountSavedAddresses();}
  else if(state.page==='wishlist'){wishlistView(app);void mountWishlist();}
  else if (state.page === 'checkout') {if(state.role==='buyer')mountCheckoutReview();else loginView(app);void mountSavedAddresses();}
  else if (state.page === 'cart') {if(state.role==='buyer')cartView();else loginView(app);}
  else if (state.page === 'admin') {adminView(app);mountSellerOrders();}
  else if (state.page === 'chat') {mountChat();activateChat();}
  else storeView();
}

export function nav(p) {
  if(p!=='checkout'){clearChatOrder();clearQuickBuy();}
  if(p!=='chat')state.productQuestion=null;
  if(session?.recovery){state.page='login';requestRender();return}
  if(p==='admin'&&state.role!=='admin'){p=state.role?'account':'login'}
  if(state.role==='admin'&&['cart','checkout','wishlist'].includes(p)){p='admin';}
  if(p==='chat'&&!state.role)state.nextPage='chat';else if(p!=='chat'&&p!=='login')state.nextPage=null;
  closeModal(true);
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

