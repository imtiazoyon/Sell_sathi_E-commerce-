import {readStored,writeStored,lockRefresh,watchAccount,subject,reuseSession} from './auth-storage.js';
import { BASE, KEY, STORE } from '../config.js';
import {requestJson,textField} from './http-json.js';
const SESSION = STORE + '-account';
const redirect = () => location.origin + location.pathname;
export class AuthError extends Error {
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}
function load() { try { return readStored(SESSION); } catch { return null; } }
export let session = load();
export let accountGeneration=0;
function checked(value){const a=subject(session?.access_token||''),b=subject(value?.access_token||'');if(a&&b&&a!==b){location.reload();throw new AuthError('Account changed.','invalid_session',401);}return reuseSession(session,value);}
watchAccount(SESSION);
let refreshPromise = null;
function cleanSession(data, recovery=false) {
  if (!data || typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string') throw new AuthError('Email verification required.','email_not_confirmed',400);
  const exp = Number(data.expires_at) || Math.floor(Date.now()/1000) + Number(data.expires_in || 3600);
  if (!Number.isFinite(exp)) throw new AuthError('Invalid session.','invalid_session',400);
  return {access_token:data.access_token,refresh_token:data.refresh_token,expires_at:exp,recovery:!!recovery};
}
export function saveSession(value,refreshingSameAccount=false) {
  if(!refreshingSameAccount)accountGeneration++;
  session=value;
  writeStored(SESSION,value);
}
async function authRequest(path, data, access=null, method='POST') {
  const r=await requestJson({url:BASE+'/auth/v1/'+path,key:KEY,access,method,payload:data});
  if(!r.ok)throw new AuthError(textField(r.value,'msg','message')||'Authentication unavailable. Try again.',textField(r.value,'error_code','code')||'',r.status);
  return r.value;
}
export function friendly(e) {
  if (e.code==='email_not_confirmed') return 'Verify your email first. Check your inbox and spam folder.';
  if (e.code==='invalid_credentials') return 'Incorrect email or password.';
  if (e.status===429) return 'Too many attempts. Please wait and try again.';
  if (e.code==='email_address_not_authorized') return 'Email delivery is not enabled for this address yet. Contact support.';
  if (e.code==='weak_password') return 'Use a stronger password.';
  return e instanceof AuthError ? 'Could not complete authentication. Check your details and try again.' : e.message||'Connection unavailable. Try again.';
}
export async function signIn(email,password) {
  const j=await authRequest('token?grant_type=password',{email,password});
  saveSession(cleanSession(j));
}
export async function signUp(name,email,password) {
  // No role or admin flag in sign-up payload.
  const j=await authRequest('signup?redirect_to='+encodeURIComponent(redirect()),{email,password,data:{name}});
  // Never automatically sign in after a registration. Confirm Email must be ON.
  if(j?.access_token) throw new AuthError('Email confirmation is not enabled in the project.','verification_disabled',409);
}
export async function recover(email) {
  await authRequest('recover?redirect_to='+encodeURIComponent(redirect()),{email});
}
export async function resend(email) {
  await authRequest('resend?redirect_to='+encodeURIComponent(redirect()),{type:'signup',email});
}
export async function currentAccess(force=false) {
  session=checked(load());
  if(!session)throw new AuthError('Please log in.','invalid_session',401);
  if(!force&&session.expires_at > Date.now()/1000+60)return session.access_token;
  if(refreshPromise)return refreshPromise;
  const old=session;
  refreshPromise=lockRefresh(SESSION,async()=>{
    try {
      const before=checked(load());if(!before)throw new AuthError('Session ended.','invalid_session',401);if(before.refresh_token!==old.refresh_token){session=before;return session.access_token;}
      const j=await authRequest('token?grant_type=refresh_token',{refresh_token:old.refresh_token});
      const latest=checked(load());if(!latest)throw new AuthError('Session ended.','invalid_session',401);if(latest.refresh_token!==old.refresh_token){session=latest;return session.access_token;}
      saveSession(cleanSession(j,old.recovery),true);
      return session.access_token;
    }catch(e){
      const latest=checked(load());if(latest&&latest.refresh_token!==old.refresh_token){session=latest;return session.access_token;}
      if(latest?.refresh_token===old.refresh_token && e instanceof AuthError && (['refresh_token_not_found','refresh_token_already_used','session_not_found','invalid_grant'].includes(e.code)||e.status===401))saveSession(null);
      throw e;
    }finally{refreshPromise=null;}
  });
  return refreshPromise;
}
export async function logoutAccount() {
  session=load();
  if(!session)return;
  const old=session;
  saveSession(null);
  try { await authRequest('logout?scope=local',null,old.access_token); } catch {}
}
export function handleRedirect() {
  const q=new URLSearchParams(location.hash.slice(1));
  const search=new URLSearchParams(location.search);
  const hasAuth=q.has('access_token')||q.has('error')||search.has('error');
  if(!hasAuth)return null;
  history.replaceState(null,'',location.pathname);
  if(q.has('error')||search.has('error'))return 'error';
  if(q.has('access_token')&&q.has('refresh_token')){
    try {
      saveSession(cleanSession({access_token:q.get('access_token'),refresh_token:q.get('refresh_token'),expires_at:q.get('expires_at'),expires_in:q.get('expires_in')},q.get('type')==='recovery'));
      return session.recovery?'recovery':'confirmed';
    }catch{return 'error';}
  }
  return 'error';
}
export async function updatePassword(password) {
  if(!session?.recovery)throw new AuthError('Request a fresh reset link.','invalid_session',401);
  await authRequest('user',{password},await currentAccess(),'PUT');
  await logoutAccount();
}
