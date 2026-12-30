import type * as M from './catalog.js';
import type {paintSeller} from '../ui/seller.js';
type Port=Pick<typeof M,'sellerProducts'|'sellerTab'>&{state:{adminTab:string;adminQ:string;adminLimit:number;page:string;data:{products:unknown[];orders:unknown[]}};sellerScope:()=>string|null;paintSeller:typeof paintSeller;couponAdminView:(host:HTMLElement)=>void;analyticsView:(host:HTMLElement,snapshot:unknown)=>void;handleAnalyticsClick:(d:DOMStringMap,render:()=>void)=>boolean;requestRender:()=>void;agentView:(host:HTMLElement)=>void;maintenanceView:(host:HTMLElement)=>void};
export function createSellerAdmin(p:Port){
const {state,sellerScope,paintSeller,sellerProducts,sellerTab,couponAdminView,analyticsView,handleAnalyticsClick,requestRender,agentView,maintenanceView}=p;
function adminView(host:HTMLElement){
 const scope=sellerScope(),tab=sellerTab(state.adminTab)?state.adminTab:'products';
 paintSeller(host,{authorized:!!scope,tab,query:state.adminQ,limit:state.adminLimit,products:scope?sellerProducts(state.data.products):[],orders:scope?state.data.orders:[]},scope||'denied');
 const panel=host.querySelector<HTMLElement>('[data-seller-tools-host]');
 if(scope&&panel){if(tab==='analytics')analyticsView(panel,state.data);else if(tab==='coupons')couponAdminView(panel);else if(tab==='agent')agentView(panel);else maintenanceView(panel);}
}
function handleAdminClick(_e:Event, d:DOMStringMap) {
  if(!sellerScope()||state.page!=='admin')return false;
  if(handleAnalyticsClick(d,requestRender))return true;
  if (d.admin) {
    if(!sellerTab(d.admin))return true;
    state.adminTab = d.admin;
    requestRender();
    return true;
  }
  if (d.adminmore !== undefined) {
    state.adminLimit += 20;
    requestRender();
    return true;
  }
  return false;
}

function handleAdminSubmit(f:HTMLFormElement, d:FormData) {
  if (f.dataset.form === 'adminsearch') {
    if(!sellerScope()||state.page!=='admin'||state.adminTab!=='products')return true;
    state.adminQ = String(d.get('q')).trim();
    state.adminLimit = 20;
    requestRender();
    return true;
  }
  return false;
}

return {adminView,handleAdminClick,handleAdminSubmit};
}
