import {state} from '../core/state.js';
import {checkoutLines} from '../storefront/shopping-model.js';

// One typed selection source for the checkout summary, coupon quotes and server submit.
export function currentCheckoutLines(){
 return checkoutLines(state.data.products,state.cart,state.quickBuy,state.chatOrderDraft);
}
