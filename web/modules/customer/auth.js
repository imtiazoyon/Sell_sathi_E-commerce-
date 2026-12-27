import {clearChatOrder} from '../inbox/chat-order.js';
import {clearCouponState} from '../seller/coupons.js';
import {resetAnalytics} from '../seller/analytics.js';
import {resetEngagement} from '../storefront/engagement.js';
import {savedAddressPanel,resetSavedAddresses} from './saved-addresses.js';
import { state, persist } from '../core/state.js';
import { refresh } from '../core/api.js';
import { requestRender, esc, run } from '../core/ui.js';
import { orderList } from '../seller/orders.js';
import { session, signIn, signUp, recover, resend, updatePassword, logoutAccount, friendly } from '../core/account-session.js';
let mode='login',notice='';
const authForm=(task,heading,body,button)=>'<form class="form account-form" data-form="'+task+'">'+(heading?'<h3>'+heading+'</h3>':'')+body+'<button class="primary" type="submit">'+button+'</button></form>';
const emailInput='<label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" placeholder="Your email address" required></label>';
const pwInput=(name,label,autocomplete='new-password')=>'<label>'+label+'<input name="'+name+'" type="password" autocomplete="'+autocomplete+'" minlength="8" maxlength="128" required></label>';
const portal=(title,subtitle,content)=>'<section class="portal panel auth-portal"><div class="auth-brand"><span class="auth-mark">S</span><small>SALESSATHI MARKET</small></div><h1>'+title+'</h1><p class="muted">'+subtitle+'</p>'+content+'</section>';
const back='<button class="auth-text" data-auth-mode="login" type="button">Back to sign in</button>';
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
export function loginView(){
 const banner=notice?'<div class="callout" role="status">'+esc(notice)+'</div>':'';
 // Recovery links must never be bypassed by switching to registration or shop.
 if(session?.recovery)return portal('Set a new password','Choose a new password for your account.',banner+authForm('account-reset','',pwInput('password','New password')+pwInput('confirm','Confirm password'),'Save new password'));
 if(mode==='register')return portal('Create your account','Register and verify your email to start shopping.',banner+authForm('account-register','', '<label>Full name<input name="name" autocomplete="name" maxlength="100" required></label>'+emailInput+pwInput('password','Password')+pwInput('confirm','Confirm password'),'Create account')+back);
 if(mode==='forgot'||mode==='resend')return portal(mode==='forgot'?'Reset your password':'Resend verification','Enter the email address linked to your account.',banner+authForm(mode==='forgot'?'account-forgot':'account-resend','',emailInput,mode==='forgot'?'Send reset link':'Send verification link')+back);
 return portal('Customer login','Welcome back. Sign in to your SalesSathi Market account.',banner+authForm('account-login','',emailInput+pwInput('password','Password','current-password'),'Sign in')+'<div class="auth-links"><button class="auth-text" data-auth-mode="forgot">Forgot password?</button><button class="auth-text" data-auth-mode="resend">Resend verification</button></div><div class="auth-register"><span>New to SalesSathi Market?</span><button class="secondary" data-auth-mode="register">Create account</button></div>');
}
export function accountView(){
 if(!session||session.recovery||!state.role)return loginView();
 return '<div class="panel"><h1>My account</h1><h2>'+esc(state.data.name)+'</h2><p class="muted">'+esc(state.data.email)+' · Verified email</p><div class="row">'+(state.role==='admin'?'<button class="secondary" data-nav="admin">Seller Center</button>':'<button class="secondary" data-nav="wishlist">Wishlist</button>')+'<button class="danger" data-logout>Logout</button></div></div>'+(state.role==='buyer'?savedAddressPanel():'')+'<div class="panel"><div class="section-head"><h2>My orders</h2><button data-refresh>Refresh orders</button></div><p class="muted">Preview orders only. No payment or delivery is processed.</p>'+orderList(state.role==='admin')+'</div>';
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
 if(!['account-login','account-register','account-forgot','account-resend','account-reset'].includes(task))return false;
 if(session?.recovery&&task!=='account-reset')return true;
 const email=String(d.get('email')||'').trim(),password=String(d.get('password')||'');
 run(async()=>{
  try{
   if(task==='account-login')return await accountLogin(email,password);
   if(task==='account-register'||task==='account-reset'){
    if(password!==String(d.get('confirm')||''))throw Error('Passwords do not match.');
    if(password.length<8||password.length>128)throw Error('Use a password with 8–128 characters.');
   }
   if(task==='account-register'){
    const name=String(d.get('name')||'').trim();if(!name||name.length>100)throw Error('Enter your name.');
    await signUp(name,email,password);notice='If the email can be registered, a verification link will arrive. Confirm it before signing in.';
   }else if(task==='account-forgot'){
    await recover(email);notice='If this email has an account, a reset link will arrive.';
   }else if(task==='account-resend'){
    await resend(email);notice='If verification is pending, check your inbox for a link.';
   }else if(task==='account-reset'){
    await updatePassword(password);resetLocal();notice='Password updated. Please sign in again.';
   }
   mode='login';state.page='login';requestRender();
  }catch(e){throw Error(friendly(e))}
 });
 return true;
}
