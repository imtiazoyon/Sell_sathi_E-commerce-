// Persist only authentication envelopes. Recovery links remain tab-local.
export function readStored(key, recoveryOnly=false) {
  try {
    const tab=JSON.parse(sessionStorage.getItem(key)||'null');
    if(recoveryOnly||tab?.recovery)return tab;
    let value=localStorage.getItem(key);
    if(value===null&&!localStorage.getItem(key+'-migrated')&&tab) {
      localStorage.setItem(key,JSON.stringify(tab));value=JSON.stringify(tab);
    }
    localStorage.setItem(key+'-migrated','1');
    sessionStorage.removeItem(key);
    return JSON.parse(value||'null');
  } catch {try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}}
}
export function writeStored(key, value, recoveryOnly=false) {
  try {
    if(recoveryOnly||value?.recovery) {sessionStorage.setItem(key,JSON.stringify(value));return;}
    localStorage.setItem(key+'-migrated','1');
    if(value) localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  } catch {try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}}
}
export function lockRefresh(key, fn){return globalThis.navigator?.locks?.request? navigator.locks.request('salessathi-refresh:'+key,fn):fn();}
export function subject(token){try{return JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub||null}catch{return null}}
export function watchAccount(key){window.addEventListener('storage',e=>{
 if(e.key!==key)return;
 let old,next;try{old=JSON.parse(e.oldValue||'null');next=JSON.parse(e.newValue||'null')}catch{return}
 if(!old||!next||!subject(old.access_token)||subject(old.access_token)!==subject(next.access_token))location.reload();
});}
