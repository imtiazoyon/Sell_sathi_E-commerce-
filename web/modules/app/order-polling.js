import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {decodeOrders} from '../customer/typed/account-react.js';
import {rpc} from '../core/api.js';
import {requestRender} from '../core/ui.js';

import {createOrderPolling} from '../core/order-polling-runtime.js';
export const startOrderPolling=createOrderPolling({state,session:()=>session,generation:()=>accountGeneration,subject,decodeOrders,rpc,requestRender});
