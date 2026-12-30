import {couponAdminView} from './coupons.js';
import {analyticsView,handleAnalyticsClick} from './analytics.js';
import {state} from '../core/state.js';
import {requestRender} from '../core/ui.js';
import {agentView} from './agent.js';
import {maintenanceView} from './settings.js';
import {sellerProducts,sellerTab,paintSeller,unmountSeller} from './typed/seller-react.js';
import {sellerScope} from './scope.js';
export {unmountSeller};
export function adminView(host){
 const scope=sellerScope(),tab=sellerTab(state.adminTab)?state.adminTab:'products';
 paintSeller(host,{authorized:!!scope,tab,query:state.adminQ,limit:state.adminLimit,products:scope?sellerProducts(state.data.products):[],orders:scope?state.data.orders:[]},scope||'denied');
 // Existing coupons/agent/settings remain isolated legacy panels
 // until their own conversion; the React seller shell does not parse HTML.
 const panel=host.querySelector('[data-seller-legacy-panel]');
 if(scope&&panel){if(tab==='analytics')analyticsView(panel,state.data);else panel.innerHTML=tab==='coupons'?couponAdminView():tab==='agent'?agentView():maintenanceView();}
}
export function handleAdminClick(e, d) {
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

export function handleAdminSubmit(f, d) {
  if (f.dataset.form === 'adminsearch') {
    if(!sellerScope()||state.page!=='admin'||state.adminTab!=='products')return true;
    state.adminQ = String(d.get('q')).trim();
    state.adminLimit = 20;
    requestRender();
    return true;
  }
  return false;
}
