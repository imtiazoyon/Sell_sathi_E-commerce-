// Sample coupons: only the server can quote or apply a discount. No payment gateway.
import {currentCheckoutLines} from '../customer/checkout-lines.js';
import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {couponFingerprint,couponCode,decodeCouponQuote,previewTotal} from '../customer/typed/checkout-react.js';
import {rpc} from '../core/api.js';
import {money,run,toast,requestRender} from '../core/ui.js';

import {sellerScope} from './scope.js';
import {decodeCoupons,couponSave,couponReceipt,paintTools} from './typed/seller-tools-react.js';
import {createCoupons} from './coupons-runtime.js';
export const {checkoutCouponDiscount,checkoutCouponCode,updateCouponSummary,checkoutCouponParams,clearCheckoutCoupon,handleCouponInput,resetCouponState,clearCouponState,couponAdminView,handleCouponClick,handleCouponSubmit}=createCoupons({state,session:()=>session,generation:()=>accountGeneration,subject,currentCheckoutLines:()=>currentCheckoutLines(),couponFingerprint,couponCode,decodeCouponQuote,previewTotal,rpc,money,run,toast,requestRender,sellerScope,decodeCoupons,couponSave,couponReceipt,paintTools});
