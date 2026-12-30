import type * as M from './catalog.js';
export function createVariantSave(p:Pick<typeof M,'variantRequest'|'variantReceipt'>&{state:{pendingReq:{finger:string;key:string}|null};rpc:(name:string,args:unknown,auth:boolean,retry:boolean,guard:()=>boolean)=>Promise<unknown>;sellerScope:()=>string|null}){
 const {state,rpc,sellerScope,variantRequest,variantReceipt}=p;
async function saveVariant(product:unknown,d:FormData,guard:(()=>boolean)|null=null) {
  const scope=sellerScope();
  if(!scope)throw Error('Market admin and product revision required.');
  const current=()=>sellerScope()===scope&&(!guard||guard());
  if(!current())throw Error('Account or view changed.');
  const args=variantRequest(product,d);
  const finger=JSON.stringify(['product_variant',args]);
  if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};
  const key=state.pendingReq.key;
  const result=await rpc('account_product_variant',{...args,p_key:key},true,false,current);
  if(!variantReceipt(result,args))throw Error('Invalid variant receipt. Refresh and verify.');
  if(current()&&state.pendingReq?.key===key)state.pendingReq=null;
  return result;
}

return saveVariant;
}
