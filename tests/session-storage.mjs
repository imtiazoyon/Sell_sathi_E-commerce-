import assert from 'node:assert/strict';
class Store{data=new Map();getItem(k){return this.data.get(k)??null}setItem(k,v){this.data.set(k,String(v))}removeItem(k){this.data.delete(k)}}
globalThis.localStorage=new Store();globalThis.sessionStorage=new Store();
const {readStored,writeStored,asSessionEnvelope}=await import('../web/modules/core/auth-storage.js');
const k='example-session',owner={access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:9999999999};
sessionStorage.setItem(k,JSON.stringify(owner));assert.deepEqual(readStored(k),owner);assert.equal(sessionStorage.getItem(k),null);
globalThis.sessionStorage=new Store();assert.deepEqual(readStored(k),owner);
writeStored(k,null);sessionStorage.setItem(k,JSON.stringify(owner));assert.equal(readStored(k),null);
const recovery={...owner,recovery:true};writeStored(k,recovery);assert.deepEqual(readStored(k),recovery);
globalThis.sessionStorage=new Store();assert.equal(readStored(k),null);assert.equal(localStorage.getItem(k),null);
// Unknown JSON must not be treated as an authenticated session; extra fields are discarded.
assert.equal(asSessionEnvelope({access_token:'x',refresh_token:'y',expires_at:'bad'}),null);
assert.equal(asSessionEnvelope({access_token:'',refresh_token:'y',expires_at:0}),null);
assert.deepEqual(asSessionEnvelope({...owner,secret:'not-persisted'}),owner);
writeStored(k,{...owner,extra:'discard'});assert.deepEqual(readStored(k),owner);writeStored(k,null);
console.log('PASS: durable session migration, reopened tab, logout tombstone, tab-only recovery credentials.');
// Two independent module instances simulate tabs racing one rotated refresh token.
globalThis.window={addEventListener(){}};
globalThis.location={reload(){throw new Error('Unexpected account change')}};
let queue=Promise.resolve();
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request(_key,fn){const task=queue.then(fn);queue=task.catch(()=>{});return task}}}});
const key='ss-commerce-lab-v1-account';
writeStored(key,{access_token:'old',refresh_token:'old-refresh',expires_at:0});
let calls=0;
globalThis.fetch=async (_url,req)=>{
 assert.equal(JSON.parse(req.body).refresh_token,'old-refresh');
 calls++; await new Promise(r=>setTimeout(r,20));
 return {ok:true,json:async()=>({access_token:'new',refresh_token:'new-refresh',expires_in:3600})};
};
const [a,b]=await Promise.all([import('../web/modules/core/account-session.js?tab=a'),import('../web/modules/core/account-session.js?tab=b')]);
assert.deepEqual(await Promise.all([a.currentAccess(),b.currentAccess()]),['new','new']);assert.equal(calls,1);
const stable=a.session;
assert.equal(await a.currentAccess(),'new');assert.strictEqual(a.session,stable,'unchanged session keeps private view cache owner');
writeStored(key,{...stable,access_token:'changed'});assert.equal(await a.currentAccess(),'changed');assert.notStrictEqual(a.session,stable,'real credential change invalidates private cache');
writeStored(key,{access_token:'old',refresh_token:'old-refresh',expires_at:0});
let released;globalThis.fetch=()=>new Promise(r=>{released=r});
const pending=a.currentAccess();while(!released)await new Promise(r=>setTimeout(r,1));
writeStored(key,null);released({ok:true,json:async()=>({access_token:'resurrected',refresh_token:'r',expires_in:3600})});
await assert.rejects(pending,/Session ended/);assert.equal(readStored(key),null);
console.log('PASS: shared refresh rotates once; delayed refresh cannot resurrect logged-out session.');
