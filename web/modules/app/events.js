import {openVoiceDemo} from '../voice/voice-demo.js';
import {handleCouponClick,handleCouponSubmit,handleCouponInput} from '../seller/coupons.js';
import {handleEngagementClick,handleEngagementSubmit} from '../storefront/engagement.js';
import {handleSavedAddressClick,handleSavedAddressSubmit} from '../customer/saved-addresses.js';
import {handleSettingsSubmit} from '../seller/settings.js';
import {run, requestRender, closeModal, toast} from '../core/ui.js';
import {state} from '../core/state.js';
import {session} from '../core/account-session.js';
import {handleAuthClick, handleAuthSubmit} from '../customer/auth.js';
import {handleProductDetailClick,product} from '../storefront/products.js';
import {handleCatalogClick, handleCatalogSubmit, handleCatalogChange} from '../storefront/catalog.js';
import {handleCheckoutSubmit,handleCheckoutChange,handleCheckoutInput} from '../customer/checkout.js';
import {handleCartClick,handleCartChange} from '../customer/cart.js';
import {handleAdminClick, handleAdminSubmit} from '../seller/admin.js';
import {refresh} from '../core/api.js';
import {handleProductsClick,handleProductsSubmit} from '../seller/product-editor.js';
import {handleOrdersClick} from '../seller/orders.js';
import {handleAgentClick,handleAgentSubmit} from '../seller/agent.js';
import {handleChatClick,handleChatInput,handleChatSubmit} from '../inbox/chat.js';
import {nav} from './router.js';

export function registerEvents(){
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button,a[data-product]');
    if (!button) return;
    const d = button.dataset;
    if (d.close !== undefined || d.detailStore !== undefined) {
      closeModal();
      return;
    }
    if (state.busy) return;
    if (d.voiceDemoOpen!==undefined){openVoiceDemo();return;}
    if(session?.recovery){if(d.logout!==undefined)handleAuthClick(e,d);return;}
    if (d.nav) {
      if(d.nav==='chat'&&state.role==='buyer'&&d.productQuestion){
        const p=product(d.productQuestion);
        if(p?.active)state.productQuestion='I have a question about '+p.title+' (SKU #'+p.id+'): ';
      }
      nav(d.nav);
      return;
    }
    if (
      handleProductDetailClick(d) || handleCouponClick(e,d) || handleEngagementClick(e,d) || handleSavedAddressClick(e,d) || handleChatClick(d) ||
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
  document.addEventListener('input',handleCheckoutInput);
  document.addEventListener('change', (e) => {
    handleCatalogChange(e);
    handleCartChange(e);
    handleCheckoutChange(e);
  });
}
