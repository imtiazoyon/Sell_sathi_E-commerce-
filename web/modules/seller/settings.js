import {state} from '../core/state.js';
import {run,toast,requestRender} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {sellerScope} from './scope.js';
import {baseCfg,websiteConfig,settingsSave,settingsReceipt,auditRows,paintTools} from './typed/seller-tools-react.js';
export {baseCfg};
export const cfg=()=>websiteConfig(state.data.settings);
export function maintenanceView(host){
 if(!sellerScope()){paintTools(host,{kind:'denied'});return;}
 paintTools(host,{kind:'settings',config:cfg(),audit:auditRows(state.data.audit)});
}
export function handleSettingsSubmit(f,d){
 if(f.dataset.form!=='site-settings')return false;
 const scope=sellerScope(),guard=()=>!!scope&&sellerScope()===scope;
 if(!scope||state.page!=='admin'||state.adminTab!=='maintenance'||!f.reportValidity())return true;
 run(async()=>{
  if(!guard()||state.page!=='admin'||state.adminTab!=='maintenance'||!f.isConnected)throw Error('Account or view changed.');
  const p=settingsSave(d);
  await mutate('site_update',p,null,guard,result=>{if(!settingsReceipt(result))throw Error('Invalid settings receipt. Refresh and verify.')});
  if(!guard())return;
  toast('Changes saved.');
  try{await refresh(guard);if(guard())requestRender()}catch{if(guard())toast('Action completed, but refresh failed. Use Refresh.')}
 });
 return true;
}
