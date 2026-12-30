import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {esc,money,pretty,run,toast,requestRender} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {decodeOrders,orderActions,orderState as current,orderLabel as label,orderTime as asTime,orderAmount as amount,itemCaption,paintOrders,unmountOrders} from '../customer/typed/account-react.js';
import {createOrders} from './orders-runtime.js';
export const {mountSellerOrders,invoiceMarkup,handleOrdersClick}=createOrders({state,session:()=>session,generation:()=>accountGeneration,subject,esc,money,pretty,run,toast,requestRender,mutate,refresh,decodeOrders,orderActions,current,label,asTime,amount,itemCaption,paintOrders});
export {unmountOrders};
