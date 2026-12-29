// Server-only loopback proxy. Each shell has a fixed audience; same host cookies cannot be used across shells.
type Audience='SELLER'|'ADMIN';
const answer=(code:string,status:number)=>Response.json({error:{code}},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function proxyLocal(req:Request,role:Audience,parts:string[]){
 if(process.env.MP_LOCAL_API_PROXY!=='true'||process.env.MP_MODE!=='development')return answer('LOCAL_API_UNAVAILABLE',503);
 const expected=role==='SELLER'?'http://127.0.0.1:3001':'http://127.0.0.1:3002';
 const origin=req.headers.get('origin'),aud=req.headers.get('x-marketpro-audience');
 if(aud!==role||req.headers.has('authorization')||((req.method!=='GET'||origin)&&origin!==expected)||req.headers.get('sec-fetch-site')==='cross-site')return answer('SHELL_CONTEXT_DENIED',403);
 const route=parts.join('/'),method=req.method;
 const auth=['v1/auth/login','v1/auth/refresh','v1/auth/logout'];
 const sellerPublic=['v1/auth/seller/register','v1/auth/verify','v1/auth/resend','v1/auth/recovery','v1/auth/reset'];
 const allowed=method==='GET'&&(route==='v1/me'||(role==='ADMIN'&&['v1/admin/access','v1/admin/sellers'].includes(route))||(role==='SELLER'&&(route==='v1/seller/applications'||/^v1\/seller\/applications\/[a-f0-9-]{36}$/i.test(route)||/^v1\/sellers\/[a-f0-9-]{36}\/access$/i.test(route)||/^v1\/storefronts\/[a-z0-9-]{3,40}$/.test(route))))||
 method==='POST'&&(auth.includes(route)||(role==='SELLER'&&(sellerPublic.includes(route)||route==='v1/seller/applications'||/^v1\/seller\/applications\/[a-f0-9-]{36}\/(documents|resubmit)$/i.test(route)))||(role==='ADMIN'&&/^v1\/admin\/sellers\/[a-f0-9-]{36}\/decision$/i.test(route)))||
 method==='PATCH'&&role==='SELLER'&&/^v1\/sellers\/[a-f0-9-]{36}\/profile$/i.test(route);
 const catalogAllowed=method==='GET'&&(['v1/catalog','v1/catalog/taxonomy','v1/catalog/fixture'].includes(route)||/^v1\/catalog\/(?:images\/)?[a-f0-9-]{36}$/i.test(route)||(role==='SELLER'&&/^v1\/sellers\/[a-f0-9-]{36}\/catalog$/i.test(route))||(role==='ADMIN'&&['v1/admin/catalog','v1/admin/taxonomy'].includes(route)))||role==='SELLER'&&((method==='POST'&&/^v1\/sellers\/[a-f0-9-]{36}\/catalog(?:\/[a-f0-9-]{36}\/(state|variants|inventory|images))?$/i.test(route))||(method==='PATCH'&&/^v1\/sellers\/[a-f0-9-]{36}\/catalog\/[a-f0-9-]{36}$/i.test(route)))||role==='ADMIN'&&method==='POST'&&(['v1/admin/categories','v1/admin/brands'].includes(route)||/^v1\/admin\/catalog\/[a-f0-9-]{36}\/decision$/i.test(route));
 const orderAllowed=role==='SELLER'&&((method==='GET'&&/^v1\/sellers\/[a-f0-9-]{36}\/orders$/i.test(route))||(method==='POST'&&/^v1\/sellers\/[a-f0-9-]{36}\/orders\/[a-f0-9-]{36}\/action$/i.test(route)));
 const paymentAllowed=role==='ADMIN'&&((method==='GET'&&['v1/admin/payments','v1/admin/refunds'].includes(route))||(method==='POST'&&/^v1\/admin\/(?:payments\/[a-f0-9-]{36}\/(?:cod|simulate)|refunds\/[a-f0-9-]{36}\/decision)$/i.test(route)));
 const financeAllowed=role==='SELLER'&&((method==='GET'&&/^v1\/sellers\/[a-f0-9-]{36}\/finance$/i.test(route))||(method==='POST'&&/^v1\/sellers\/[a-f0-9-]{36}\/(?:finance\/release\/[a-f0-9-]{36}|withdrawals(?:\/[a-f0-9-]{36}\/cancel)?)$/i.test(route)))||role==='ADMIN'&&((method==='GET'&&['v1/admin/commission','v1/admin/withdrawals','v1/admin/reconciliation'].includes(route))||(method==='POST'&&(route==='v1/admin/commission'||/^v1\/admin\/withdrawals\/[a-f0-9-]{36}\/review$/i.test(route))));
 const platformAllowed=role==='ADMIN'&&((method==='GET'&&/^v1\/admin\/(overview|orders|audit|support|disputes|reviews|marketing|settings|coupons|notifications)$/.test(route))||(method==='POST'&&/^v1\/admin\/(marketing|settings|coupons|support\/[a-f0-9-]{36}\/(reply|state)|(?:disputes|reviews)\/[a-f0-9-]{36}\/decision|notifications\/[a-f0-9-]{36}\/read)$/.test(route)))||role==='SELLER'&&((method==='GET'&&/^v1\/sellers\/[a-f0-9-]{36}\/(support|disputes|notifications)$/.test(route))||(method==='POST'&&/^v1\/sellers\/[a-f0-9-]{36}\/(support(?:\/[a-f0-9-]{36}\/(reply|state))?|notifications\/[a-f0-9-]{36}\/read)$/.test(route)));
 if(!allowed&&!catalogAllowed&&!orderAllowed&&!paymentAllowed&&!financeAllowed&&!platformAllowed)return answer('SHELL_ROUTE_DENIED',404);
 let body:string|undefined;
 if(method==='POST'||method==='PATCH'){
  if(!(req.headers.get('content-type')||'').startsWith('application/json')||Number(req.headers.get('content-length')||0)>8192)return answer('INVALID_REQUEST',400);
  const reader=req.body?.getReader();if(!reader)return answer('INVALID_REQUEST',400);
  const chunks:Uint8Array[]=[];let size=0;while(true){const v=await reader.read();if(v.done)break;size+=v.value.byteLength;if(size>8192){await reader.cancel();return answer('BODY_TOO_LARGE',413)}chunks.push(v.value)}
  try{body=Buffer.concat(chunks).toString('utf8');const b=JSON.parse(body);if(auth.includes(route)&&(b?.audience!==role||b?.clientType!=='WEB'))return answer('SHELL_CONTEXT_DENIED',403)}catch{return answer('INVALID_JSON',400)}
 }
 const prefix='mp_'+role.toLowerCase()+'_';const cookies=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(prefix+'access=')||x.startsWith(prefix+'refresh=')).join('; ');
 const query=(route==='v1/admin/sellers'||route==='v1/catalog')?new URL(req.url).search:'';if(query.length>300)return answer('INVALID_QUERY',400);const idem=req.headers.get('idempotency-key');if(idem&&!/^[a-f0-9-]{36}$/i.test(idem))return answer('INVALID_IDEMPOTENCY_KEY',400);
 try{const upstream=await fetch('http://127.0.0.1:3003/'+route+query,{method:req.method,redirect:'error',cache:'no-store',headers:{'x-marketpro-audience':role,...(origin?{Origin:origin}:{}),...(req.headers.get('sec-fetch-site')?{'Sec-Fetch-Site':req.headers.get('sec-fetch-site')!}:{}),...(cookies?{Cookie:cookies}:{}),...(body?{'Content-Type':'application/json'}:{}),...(idem?{'Idempotency-Key':idem}:{})},body,signal:AbortSignal.timeout(10000)});
 const h=new Headers({'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});for(const c of upstream.headers.getSetCookie())if(c.startsWith(prefix+'access=')||c.startsWith(prefix+'refresh='))h.append('Set-Cookie',c);
 return new Response(await upstream.text(),{status:upstream.status,headers:h})
 }catch{return answer('LOCAL_API_UNAVAILABLE',503)}
}
