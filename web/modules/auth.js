import { state, persist } from './state.js';
import { rpc, refresh } from './api.js';
import { requestRender, toast, showModal, esc, run } from './ui.js';
import { orderList } from './orders.js';
import { session, signIn, signUp, recover, resend, updatePassword, logoutAccount, friendly } from './account-session.js';
let mode='login';
let notice='';
const authForm=(task,heading,body,button)=>'<form class="panel form" data-form="'+task+'"><h3>'+heading+'</h3>'+body+'<button class="primary">'+button+'</button></form>';
const emailInput='<label>Email / Gmail<input name="email" type="email" autocomplete="email" maxlength="254" required></label>';
const pwInput=(name,label,autocomplete='new-password')=>'<label>'+label+'<input name="'+name+'" type="password" autocomplete="'+autocomplete+'" minlength="8" maxlength="128" required></label>';
function resetLocal() {
 state.role=null; state.data={products:[],orders:[],audit:[]}; state.cart={};
 state.chat=[];state.draft=null;state.pendingReq=null;state.token=null;
 delete state.saved.token;persist();
}
async function accountLogin(email,password,expected){
 await signIn(email,password);
 try{
  resetLocal();
  const data=await refresh();
  if(data.role!==expected)throw new Error(expected==='admin'?'This account is not authorized as an administrator.':'Use the administrator login for this account.');
  state.page=state.nextPage==='chat'?'chat':expected==='admin'?'admin':'store';state.nextPage=null;notice='';mode='login';requestRender();
 }catch(e){await logoutAccount();resetLocal();state.page='login';throw e;}
}

export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');

export function setToken(t) {
  state.token = t;
  state.saved.token = t;
  persist();
}

export async function login(t, expected) {
  const d = await rpc('lab_snapshot', {
    p_token: t,
  });
  if (d.role !== expected) throw new Error('This is not a ' + expected + ' access code.');
  if(session)await logoutAccount();
  setToken(t);
  state.data = d;
  state.role = d.role;
  state.cart = {};
  state.pendingReq = null;
  persist();
  state.page = state.role === 'admin' ? 'admin' : 'store';
  requestRender();
}

export async function createWorkspace() {
  if(session)await logoutAccount();
  const a = randomToken(),
    b = randomToken();
  await rpc('lab_open', {
    p_admin: a,
    p_buyer: b,
  });
  state.saved = {
    admin: a,
    buyer: b,
    token: b,
  };
  state.token = b;
  state.cart = {};
  state.pendingReq = null;
  persist();
  await refresh();
  state.page = 'store';
  requestRender();
  showCredentials();
  toast('Your isolated 7-day demo workspace is ready.');
}

export function showCredentials() {
  if (!state.saved.admin || !state.saved.buyer) {
    toast('Create a demo workspace to receive both access codes.');
    return;
  }
  showModal(
    '<h2>Your private demo logins</h2><p class="callout">Save these test access codes privately; they expire after 7 days. Anyone with a code can access that role in your isolated fake store. Never use real personal or payment data.</p><div class="form"><label>Admin access code<div class="code">' +
      esc(state.saved.admin) +
      '</div></label><button data-copy="admin">Copy admin code</button><label>User access code<div class="code">' +
      esc(state.saved.buyer) +
      '</div></label><button data-copy="buyer">Copy user code</button><button class="primary" data-close>Start shopping</button></div>',
  );
}

function demoLoginView() {
  return (
    '<div class="portal panel"><h2>Demo access codes</h2><p class="muted">Choose your role to access the demonstration store. Roles are checked on the server.</p><div class="callout">Test lab only: create a private isolated workspace with 500 products, an admin code and a buyer code. Codes expire after 7 days. No real payments, deliveries, or personal data.</div><button class="primary" data-create>Start new demo workspace</button><div class="login-grid"><form class="panel form" data-form="login" data-role="buyer"><h3>User login</h3><p class="muted">Browse, discover related products, buy with mock checkout.</p><label>User access code<input name="code" type="password" autocomplete="off" required></label><button class="primary">Log in as user</button>' +
    (state.saved.buyer
      ? '<button type="button" data-switch="buyer">Use saved demo buyer</button>'
      : '') +
    '</form><form class="panel form" data-form="login" data-role="admin"><h3>Admin login</h3><p class="muted">Product upload, inventory, orders and agent.</p><label>Admin access code<input name="code" type="password" autocomplete="off" required></label><button class="primary">Log in as admin</button>' +
    (state.saved.admin
      ? '<button type="button" data-switch="admin">Use saved demo admin</button>'
      : '') +
    '</form></div></div>'
  );
}

export function loginView() {
 const banner=notice?'<div class="callout" role="status">'+esc(notice)+'</div>':'';
 if(mode==='register')return '<div class="portal panel auth-portal"><h1>Create your account</h1><p class="muted">Verify your email to start shopping.</p>'+banner+
 authForm('account-register','User registration','<label>Full name<input name="name" autocomplete="name" maxlength="100" required></label>'+emailInput+pwInput('password','Password')+pwInput('confirm','Confirm password'),'Register & verify email')+'<button data-auth-mode="login">Back to login</button></div>';
 if(mode==='forgot'||mode==='resend')return '<div class="portal panel auth-portal"><h1>'+(mode==='forgot'?'Reset your password':'Resend verification')+'</h1>'+banner+
 authForm(mode==='forgot'?'account-forgot':'account-resend','Email verification',emailInput,mode==='forgot'?'Send reset link':'Send verification link')+'<button data-auth-mode="login">Back to login</button></div>';
 if(session?.recovery)return '<div class="portal panel auth-portal"><h1>Set a new password</h1>'+banner+authForm('account-reset','New password',pwInput('password','New password')+pwInput('confirm','Confirm password'),'Save new password')+'</div>';
 const loginForm=(role,label)=>'<form class="panel form" data-form="account-login" data-account-role="'+role+'"><h3>'+label+'</h3>'+emailInput+pwInput('password','Password','current-password')+'<button class="primary">Log in as '+(role==='admin'?'admin':'user')+'</button></form>';
 return '<div class="portal panel auth-portal"><h1>Welcome to SalesSathi Market</h1><p class="muted">Sign in with your verified email and password. Your role is checked securely on the server.</p>'+banner+
 '<div class="login-grid">'+loginForm('buyer','User login')+loginForm('admin','Admin login')+'</div><div class="row auth-links"><button class="primary" data-auth-mode="register">Create account</button><button data-auth-mode="forgot">Forgot password?</button><button data-auth-mode="resend">Resend verification</button></div><details><summary>Existing isolated demo workspaces</summary>'+demoLoginView()+'</details></div>';
}
export function accountView() {
  if (session) return '<div class="panel"><h1>My account</h1><h2>'+esc(state.data.name)+'</h2><p class="muted">'+esc(state.data.email)+' · Verified email · '+(state.role==='admin'?'Administrator':'User')+'</p><div class="row"><button class="primary" data-nav="chat">Inbox</button><button class="danger" data-logout>Logout</button></div></div><div class="panel"><h2>My test orders</h2>'+orderList(state.role==='admin')+'</div>';
  return (
    '<div class="panel"><h1>My account</h1><p class="muted">' +
    (state.role === 'buyer' ? 'Demo buyer' : 'Demo administrator') +
    ' · Seven-day test session</p><div class="row" style="margin-top:15px">' +
    (state.saved.admin ? '<button class="primary" data-switch="admin">Admin login</button>' : '') +
    (state.saved.buyer ? '<button data-switch="buyer">User login</button>' : '') +
    (state.saved.admin && state.saved.buyer
      ? '<button data-codes>View my test codes</button>'
      : '') +
    '<button class="danger" data-logout>Logout</button></div></div><div class="panel"><h2>My test orders</h2>' +
    orderList() +
    '</div>'
  );
}

export function handleAuthClick(e, d) {
  if(d.authMode) {mode=d.authMode;notice='';state.page='login';requestRender();return true;}
  if(d.logout !== undefined && session){
    run(async()=>{await logoutAccount();resetLocal();state.page='login';mode='login';notice='';requestRender();});
    return true;
  }

  if (d.create !== undefined) {
    run(createWorkspace);
    return true;
  }
  if (d.switch) {
    run(() => login(state.saved[d.switch], d.switch));
    return true;
  }
  if (d.codes !== undefined) {
    showCredentials();
    return true;
  }
  if (d.copy) {
    navigator.clipboard
      ?.writeText(state.saved[d.copy])
      .then(() => toast('Copied. Keep this code private.'))
      .catch(() => toast('Copy the displayed code manually.'));
    return true;
  }
  if (d.logout !== undefined) {
    state.token = null;
    state.role = null;
    delete state.saved.token;
    state.data = {
      products: [],
      orders: [],
      audit: [],
    };
    state.cart = {};
    state.chat = [];
    state.draft = null;
    state.pendingReq = null;
    persist();
    state.page = 'login';
    requestRender();
    return true;
  }
  return false;
}

export function handleAuthSubmit(f, d) {
  const task=f.dataset.form;
  if(task?.startsWith('account-')){
   const email=String(d.get('email')||'').trim(), password=String(d.get('password')||'');
   run(async()=>{
    try {
      if(task==='account-login')return await accountLogin(email,password,f.dataset.accountRole);
      if(task==='account-register'||task==='account-reset'){
        if(password!==String(d.get('confirm')||''))throw new Error('Passwords do not match.');
        if(password.length<8||password.length>128)throw new Error('Use a password with 8–128 characters.');
      }
      if(task==='account-register'){
        const name=String(d.get('name')||'').trim();
        if(!name||name.length>100)throw new Error('Enter your name.');
        await signUp(name,email,password);
        notice='If the email can be registered, a verification link will arrive. Confirm it before signing in.';
      }else if(task==='account-forgot'){
        await recover(email);notice='If this email has an account, a reset link will arrive.';
      }else if(task==='account-resend'){
        await resend(email);notice='If verification is pending, check your inbox for a link.';
      }else if(task==='account-reset'){
        await updatePassword(password);resetLocal();notice='Password updated. Please sign in again.';
      }
      mode='login';state.page='login';requestRender();
    }catch(e){throw new Error(friendly(e));}
   });
   return true;
  }

  if (f.dataset.form === 'login') {
    run(() => login(String(d.get('code')).trim(), f.dataset.role));
    return true;
  }
  return false;
}
