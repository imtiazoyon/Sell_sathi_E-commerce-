import {requestJson,textField} from './http-json.js';
type Role='buyer'|'admin';
type R=Record<string,unknown>;
type Snapshot=R&{role:Role;products:unknown[];email:string;orders:unknown[];audit:unknown[]};
type State={role:Role|null;data:R&{products:unknown[]};pendingReq?:{finger:string;key:string}|null};
type Port={base:string;key:string;state:()=>State;session:()=>{recovery?:boolean}|null;generation:()=>number;currentAccess:(force?:boolean)=>Promise<string>;requestKey:()=>string;toast:(msg:string)=>void;render:()=>void;fetcher?:typeof fetch};
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
export function parseSnapshot(v:unknown):Snapshot{
 const r=rec(v);if(!r||(r.role!=='buyer'&&r.role!=='admin')||!Array.isArray(r.products)||typeof r.email!=='string'||!r.email||!Array.isArray(r.orders)||!Array.isArray(r.audit))throw Error('Store data unavailable.');
 return {...r,role:r.role,products:r.products,email:r.email,orders:r.orders,audit:r.audit};
}
export function createMarketApi(p:Port){
 const authorized=()=>!!p.session()&&!p.session()?.recovery;
 const check=(guard:()=>boolean)=>{if(!guard())throw Error('Account or view changed.')};
 async function rpc(n:string,args:unknown,account=false,retried=false,guard:(()=>boolean)|null=null):Promise<unknown>{
  if(!/^[a-z][a-z0-9_]{0,99}$/.test(n))throw Error('Invalid request.');
  const gen=p.generation(),valid=()=> (!account||gen===p.generation()&&authorized())&&(!guard||guard());
  check(valid);const access=account?await p.currentAccess(retried):null;
  check(valid);const r=await requestJson({url:p.base+'/rest/v1/rpc/'+n,key:p.key,access,method:'POST',payload:args},p.fetcher);check(valid);
  if(account&&!retried&&r.status===401)return rpc(n,args,account,true,valid);
  if(!r.ok)throw Error((textField(r.value,'message')||'Connection unavailable').replace(/^Demo /,'Account '));
  return r.value;
 }
 async function refresh(guard:(()=>boolean)|null=null){
  if(!authorized())throw Error('Please log in.');
  const gen=p.generation(),valid=()=>gen===p.generation()&&authorized()&&(!guard||guard());
  const next=parseSnapshot(await rpc('account_snapshot',{},true,false,valid));check(valid);
  p.state().role=next.role;p.state().data=next;return next;
 }
 async function mutate(action:string,params:unknown,key:string|null=null,guard:(()=>boolean)|null=null,validateReceipt:((result:unknown)=>void)|null=null){
  const s=p.state(),gen=p.generation(),valid=()=>gen===p.generation()&&authorized()&&(!guard||guard());
  if(!authorized()||(s.role!=='buyer'&&s.role!=='admin'))throw Error('Please sign in.');
  check(valid);const finger=JSON.stringify([s.role,action,params]);
  if(!key){if(s.pendingReq?.finger!==finger)s.pendingReq={finger,key:p.requestKey()};key=s.pendingReq.key}
  const result=await rpc('account_action',{p_action:action,p_data:params,p_key:key},true,false,valid);check(valid);
  validateReceipt?.(result);if(s.pendingReq?.key===key)s.pendingReq=null;return result;
 }
 async function doAction(action:string,params:unknown,key:string|null=null){
  const gen=p.generation(),result=await mutate(action,params,key);if(gen!==p.generation())return result;
  p.toast('Changes saved.');try{await refresh(()=>gen===p.generation());p.render()}catch{if(gen===p.generation())p.toast('Action completed, but refresh failed. Use Refresh.')}
  return result;
 }
 return {rpc,refresh,mutate,doAction};
}
