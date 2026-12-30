import type {decodeOrders} from '../customer/orders.js';
type Port={state:{page:string;adminTab:string;busy:boolean;role:'buyer'|'admin'|null;data:{email?:unknown;orders:unknown[]}};session:()=>{access_token:string;recovery?:boolean}|null;generation:()=>number;subject:(v:unknown)=>string|null;decodeOrders:typeof decodeOrders;rpc:(name:string,args:unknown,auth:boolean,retry:boolean,guard:()=>boolean)=>Promise<unknown>;requestRender:()=>void};
export function createOrderPolling(p:Port){
 const {state,subject,decodeOrders,rpc,requestRender}=p;
function startOrderPolling(){
  // Lightweight, authorized order updates while the customer/seller watches Orders.
  // No push or background notification is implied.
  let orderPolling=false;
  const onOrders=()=>state.page==='account'||(state.page==='admin'&&state.adminTab==='orders');
  setInterval(async()=>{
   const session=p.session();if(orderPolling||state.busy||document.hidden||!session||session.recovery||!state.role||!onOrders())return;
   orderPolling=true;const before=p.generation(),account=subject(session.access_token),email=state.data.email,view=state.page,role=state.role;
   const guard=()=>{const session=p.session();return !!session&&!session.recovery&&p.generation()===before&&subject(session.access_token)===account&&state.data.email===email&&state.role===role&&state.page===view&&!state.busy&&onOrders();};
   try{
    const next=await rpc('account_orders',{},true,false,guard);
    if(!guard()||!Array.isArray(next)||!decodeOrders(next,role))return;
    if(JSON.stringify(state.data.orders)!==JSON.stringify(next)){state.data.orders=next;requestRender();}
   }catch{/* Preserve the current session and order view on temporary errors. */}
   finally{orderPolling=false;}
  },20000);
}

return startOrderPolling;
}
