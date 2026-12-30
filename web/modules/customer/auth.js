import {clearChatOrder} from '../inbox/chat-order.js';
import {clearCouponState} from '../seller/coupons.js';
import {resetAnalytics} from '../seller/analytics.js';
import {resetEngagement} from '../storefront/engagement.js';
import {resetSavedAddresses} from './saved-addresses.js';
import { state, persist } from '../core/state.js';
import { refresh } from '../core/api.js';
import { requestRender, run } from '../core/ui.js';
import {paintLogin,paintAccount,unmountAccount,authTask,authSubmission,accountIdentity,decodeOrders} from './typed/account-react.js';
import {subject} from '../core/auth-storage.js';
import { session, accountGeneration, signIn, signUp, recover, resend, updatePassword, logoutAccount, friendly } from '../core/account-session.js';
let mode='login',notice='';
export function resetLocal(){
 clearChatOrder();
 resetEngagement();resetSavedAddresses();clearCouponState();resetAnalytics();
 state.role=null;state.data={products:[],orders:[],audit:[]};state.cart={};state.checkoutDraft=null;state.quickBuy=null;state.productQuestion=null;
 state.chat=[];state.draft=null;state.pendingReq=null;state.adminQ='';state.adminLimit=20;
 persist();
}
async function accountLogin(email,password){
 await signIn(email,password);
 try{
  const nextPage=state.nextPage;
  resetLocal();const data=await refresh();
  // No client-supplied role. Verified administrator membership is checked by SQL.
  if(!['buyer','admin'].includes(data.role))throw Error('Account access is unavailable.');
  state.page=nextPage==='chat'?'chat':data.role==='admin'?'admin':'store';
  state.nextPage=null;notice='';mode='login';requestRender();
 }catch(e){if(!session)resetLocal();state.page='login';throw e}
}
export {unmountAccount};
export function loginView(host){
 paintLogin(host,{mode,notice,recovery:!!session?.recovery});
}
export function accountView(host){
 const identity=session&&!session.recovery&&accountIdentity(state.data,state.role);
 if(!identity)return loginView(host);
 paintAccount(host,{...identity,orders:decodeOrders(state.data.orders,identity.role)},JSON.stringify([accountGeneration,subject(session.access_token),identity.email,identity.role]));
}
export function handleAuthClick(e,d){
 if(d.authMode&&!session?.recovery&&['login','register','forgot','resend'].includes(d.authMode)){mode=d.authMode;notice='';state.page='login';requestRender();return true}
 if(d.logout!==undefined){
  if(!confirm('Are you sure you want to log out?'))return true;
  run(async()=>{await logoutAccount();resetLocal();state.page='login';mode='login';notice='';state.nextPage=null;requestRender()});
  return true;
 }
 return false;
}
export function handleAuthSubmit(f,d){
 const task=f.dataset.form;
 if(!authTask(task))return false;
 if(session?.recovery&&task!=='account-reset')return true;
 run(async()=>{
  try{
   const input=authSubmission(task,d,!!session?.recovery);
   if(input.task==='account-login')return await accountLogin(input.email,input.password);
   if(input.task==='account-register'){
    await signUp(input.name,input.email,input.password);notice='If the email can be registered, a verification link will arrive. Confirm it before signing in.';
   }else if(input.task==='account-forgot'){
    await recover(input.email);notice='If this email has an account, a reset link will arrive.';
   }else if(input.task==='account-resend'){
    await resend(input.email);notice='If verification is pending, check your inbox for a link.';
   }else if(input.task==='account-reset'){
    await updatePassword(input.password);resetLocal();notice='Password updated. Please sign in again.';
   }
   mode='login';state.page='login';requestRender();
  }catch(e){throw Error(friendly(e))}
 });
 return true;
}
