// Existing authentication storage contract: verified normal sessions survive
// reload, recovery stays tab-local. JWT subject is an account-change hint only;
// real authorization remains in server-side Supabase authentication and RLS.
export interface SessionEnvelope {
 access_token:string;
 refresh_token:string;
 expires_at:number;
 recovery?:boolean;
}
type UnknownRecord=Record<string,unknown>;
export function asSessionEnvelope(value:unknown):SessionEnvelope|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const candidate=value as UnknownRecord;
 if(typeof candidate.access_token!=='string'||!candidate.access_token||
    typeof candidate.refresh_token!=='string'||!candidate.refresh_token||
    typeof candidate.expires_at!=='number'||!Number.isFinite(candidate.expires_at)||
    (candidate.recovery!==undefined&&typeof candidate.recovery!=='boolean'))return null;
 return {access_token:candidate.access_token,refresh_token:candidate.refresh_token,expires_at:candidate.expires_at,
    ...(candidate.recovery===undefined?{}:{recovery:candidate.recovery})};
}
// An unchanged storage read must not create a new in-memory owner identity.
// Private view caches intentionally invalidate on real token/session changes.
export function reuseSession(current:SessionEnvelope|null,next:SessionEnvelope|null):SessionEnvelope|null{
 if(current&&next&&current.access_token===next.access_token&&current.refresh_token===next.refresh_token&&current.expires_at===next.expires_at&&!!current.recovery===!!next.recovery)return current;
 return next;
}
function decodeStored(value:string|null):SessionEnvelope|null{
 try{return asSessionEnvelope(JSON.parse(value||'null') as unknown)}catch{return null}
}
export function readStored(key:string,recoveryOnly=false):SessionEnvelope|null{
 try{
  const tab=decodeStored(sessionStorage.getItem(key));
  if(recoveryOnly||tab?.recovery)return tab;
  let value=localStorage.getItem(key);
  if(value===null&&!localStorage.getItem(key+'-migrated')&&tab){
   localStorage.setItem(key,JSON.stringify(tab));value=JSON.stringify(tab);
  }
  localStorage.setItem(key+'-migrated','1');
  sessionStorage.removeItem(key);
  return decodeStored(value);
 }catch{try{return decodeStored(sessionStorage.getItem(key))}catch{return null}}
}
export function writeStored(key:string,value:SessionEnvelope|null,recoveryOnly=false):void{
 // Never persist additional fields left on a raw response object.
 const envelope=asSessionEnvelope(value);
 try{
  if(recoveryOnly||envelope?.recovery){
   if(envelope)sessionStorage.setItem(key,JSON.stringify(envelope));else sessionStorage.removeItem(key);
   return;
  }
  localStorage.setItem(key+'-migrated','1');
  if(envelope)localStorage.setItem(key,JSON.stringify(envelope));else localStorage.removeItem(key);
  sessionStorage.removeItem(key);
 }catch{try{if(envelope)sessionStorage.setItem(key,JSON.stringify(envelope));else sessionStorage.removeItem(key)}catch{}}
}
export async function lockRefresh<T>(key:string,fn:()=>T|Promise<T>):Promise<T>{
 if(typeof globalThis.navigator?.locks?.request==='function')return await navigator.locks.request('salessathi-refresh:'+key,fn);
 return await fn();
}
export function subject(token:unknown):string|null{
 if(typeof token!=='string')return null;
 try{
  const encoded=token.split('.')[1];if(!encoded)return null;
  const raw:unknown=JSON.parse(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')));
  if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
   const sub=(raw as UnknownRecord).sub;return typeof sub==='string'&&sub?sub:null;
  }
 }catch{}
 return null;
}
export function watchAccount(key:string):void{
 window.addEventListener('storage',e=>{
  if(e.key!==key)return;
  const old=decodeStored(e.oldValue),next=decodeStored(e.newValue);
  if(!old||!next||!subject(old.access_token)||subject(old.access_token)!==subject(next.access_token))location.reload();
 });
}
