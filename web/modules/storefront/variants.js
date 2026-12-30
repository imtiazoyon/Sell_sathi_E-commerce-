import {state} from '../core/state.js';
import {rpc} from '../core/api.js';

// Raw label. Escape at the HTML rendering boundary.
import {variantLabel} from './catalog-model.js';
export {variantLabel};

// Separate save command to avoid silently saving unrelated price or stock edits.
import {variantRequest,variantReceipt} from '../seller/typed/seller-react.js';
import {sellerScope} from '../seller/scope.js';
export async function saveVariant(p,d,guard=null) {
  const scope=sellerScope();
  if(!scope)throw Error('Market admin and product revision required.');
  const current=()=>sellerScope()===scope&&(!guard||guard());
  if(!current())throw Error('Account or view changed.');
  const args=variantRequest(p,d);
  const finger=JSON.stringify(['product_variant',args]);
  if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};
  const result=await rpc('account_product_variant',{...args,p_key:state.pendingReq.key},true,false,current);
  if(!variantReceipt(result,args))throw Error('Invalid variant receipt. Refresh and verify.');
  state.pendingReq=null;
  return result;
}
