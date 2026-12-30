// Typed JSON transport shared by the existing Supabase Auth and RPC adapters.
// Authentication and authorization remain server-side; the caller supplies
// the already-selected publishable key and account token, if applicable.
export type JsonMethod='GET'|'POST'|'PUT'|'PATCH'|'DELETE';
export interface JsonResponse {ok:boolean;status:number;value:unknown}
export interface JsonRequest {url:string;key:string;access:string|null;method:JsonMethod;payload:unknown}
export async function requestJson(input:JsonRequest,fetcher:typeof fetch=globalThis.fetch):Promise<JsonResponse>{
 const {url,key,access,method,payload}=input;
 const r=await fetcher(url,{
  method,cache:'no-store',
  headers:{apikey:key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},
  ...(payload===null?{}:{body:JSON.stringify(payload)})
 });
 const value:unknown=await r.json().catch(()=>null);
 return {ok:r.ok,status:r.status,value};
}
export function textField(input:unknown,...keys:string[]):string|undefined{
 if(!input||typeof input!=='object'||Array.isArray(input))return undefined;
 const fields=input as Record<string,unknown>;
 for(const key of keys){
  const value=fields[key];
  if(typeof value==='string'&&value)return value;
 }
 return undefined;
}
