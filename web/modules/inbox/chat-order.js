import {state} from '../core/state.js';
import {rpc} from '../core/api.js';
import {requestRender,toast} from '../core/ui.js';
import {clearCheckoutCoupon} from '../seller/coupons.js';

import {accountGeneration} from '../core/account-session.js';
import {createChatOrder} from './chat-order-runtime.js';
export const {clearChatOrder,startChatOrder,confirmChatOrder}=createChatOrder({state,generation:()=>accountGeneration,rpc,requestRender,toast,clearCheckoutCoupon});
