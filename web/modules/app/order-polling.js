import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {decodeOrders} from '../customer/typed/account-react.js';
import {rpc} from '../core/api.js';
import {requestRender} from '../core/ui.js';

export function startOrderPolling(){
  // Lightweight, authorized order updates while the customer/seller watches Orders.
  // No push or background notification is implied.
  let orderPolling=false;
  const onOrders=()=>state.page==='account'||(state.page==='admin'&&state.adminTab==='orders');
  setInterval(async()=>{
   if(orderPolling||state.busy||document.hidden||!session||session.recovery||!state.role||!onOrders())return;
   orderPolling=true;const before=accountGeneration,account=subject(session.access_token),email=state.data.email,view=state.page,role=state.role;
   const guard=()=>!!session&&!session.recovery&&accountGeneration===before&&subject(session.access_token)===account&&state.data.email===email&&state.role===role&&state.page===view&&!state.busy&&onOrders();
   try{
    const next=await rpc('account_orders',{},true,false,guard);
    if(!guard()||!decodeOrders(next,role))return;
    if(JSON.stringify(state.data.orders)!==JSON.stringify(next)){state.data.orders=next;requestRender();}
   }catch{/* Preserve the current session and order view on temporary errors. */}
   finally{orderPolling=false;}
  },20000);
}
