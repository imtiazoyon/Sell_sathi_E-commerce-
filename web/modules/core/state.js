import {readCart} from '../storefront/shopping-model.js';
import {STORE} from '../config.js';
import {createMarketState} from './state-runtime.js';
// One shared state instance; only the cart is persisted.
export const {state,persist}=createMarketState({key:STORE,storage:()=>sessionStorage,readCart});
