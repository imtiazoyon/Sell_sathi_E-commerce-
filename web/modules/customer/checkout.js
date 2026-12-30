import {paintCheckout,unmountCheckoutPage,formDraft,captureCheckout,checkoutSubmission,deliveryFee,couponFingerprint,orderReceipt} from './typed/checkout-react.js';
import {confirmChatOrder,clearChatOrder} from '../inbox/chat-order.js';
import {state,persist} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {currentCheckoutLines as items} from './checkout-lines.js';
import {app,money,toast,requestRender,run} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {cfg} from '../seller/settings.js';
import {checkoutCouponCode, checkoutCouponDiscount, checkoutCouponParams, clearCheckoutCoupon, updateCouponSummary} from '../seller/coupons.js';

import {createCheckout} from './checkout-runtime.js';
export {unmountCheckoutPage};
export const {mountCheckoutReview,handleCheckoutInput,handleCheckoutSubmit,handleCheckoutChange}=createCheckout({paintCheckout,formDraft,captureCheckout,checkoutSubmission,deliveryFee,couponFingerprint,orderReceipt,confirmChatOrder,clearChatOrder,state,persist,session:()=>session,generation:()=>accountGeneration,subject,items,app,money,toast,requestRender,run,mutate,refresh,cfg,checkoutCouponCode,checkoutCouponDiscount,checkoutCouponParams,clearCheckoutCoupon,updateCouponSummary});
