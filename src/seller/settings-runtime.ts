import type * as M from './tools.js';
import type {paintTools} from '../ui/seller-tools.js';
type Base={state:{role:'buyer'|'admin'|null;page:string;adminTab:string;data:{role?:unknown;email?:unknown;products:unknown[];orders:unknown[];audit:unknown[];settings?:unknown}};sellerScope:()=>string|null;run:(fn:()=>Promise<unknown>)=>unknown;toast:(text:string)=>void;requestRender:()=>void;mutate:(action:string,params:unknown,key:string|null,guard:()=>boolean,receipt?:(v:unknown)=>void)=>Promise<unknown>;refresh:(guard:()=>boolean)=>Promise<unknown>};
type Port=Base&Pick<typeof M,'websiteConfig'|'settingsSave'|'settingsReceipt'|'auditRows'>&{paintTools:typeof paintTools};
export function createSellerSettings(p:Port){
const {state,run,toast,requestRender,mutate,refresh,sellerScope,websiteConfig,settingsSave,settingsReceipt,auditRows,paintTools}=p;
const cfg=()=>websiteConfig(state.data.settings);
function maintenanceView(host:HTMLElement){
 if(!sellerScope()){paintTools(host,{kind:'denied'});return;}
 paintTools(host,{kind:'settings',config:cfg(),audit:auditRows(state.data.audit)});
}
function handleSettingsSubmit(f:HTMLFormElement,d:FormData){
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

return {cfg,maintenanceView,handleSettingsSubmit};
}
