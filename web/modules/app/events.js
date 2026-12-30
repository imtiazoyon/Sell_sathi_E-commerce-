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

import {registerMarketEvents} from '../core/events-runtime.js';
export function registerEvents(){return registerMarketEvents({openVoiceDemo,handleCouponClick,handleCouponSubmit,handleCouponInput,handleEngagementClick,handleEngagementSubmit,handleSavedAddressClick,handleSavedAddressSubmit,handleSettingsSubmit,run,requestRender,closeModal,toast,state,handleAuthClick,handleAuthSubmit,handleProductDetailClick,product,handleCatalogClick,handleCatalogSubmit,handleCatalogChange,handleCheckoutSubmit,handleCheckoutChange,handleCheckoutInput,handleCartClick,handleCartChange,handleAdminClick,handleAdminSubmit,refresh,handleProductsClick,handleProductsSubmit,handleOrdersClick,handleAgentClick,handleAgentSubmit,handleChatClick,handleChatInput,handleChatSubmit,nav,session:()=>session})}
