import {converse,MODEL} from './brain.mjs';
import {mintVoiceDemo} from './voice-demo.mjs';
import {usageAttempt} from './ai-usage.mjs';
import {safeContext,contextHasData,checkVoiceAction,publicVoiceProducts,catalogVoiceProducts} from './shared-context.mjs';
const PROJECTS=Object.freeze({
 main:{base:'https://gkugkjjgjamxqbfmbfzn.supabase.co',key:'sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu'},
 market:{base:'https://frbikbjrecggtztnohrg.supabase.co',key:'sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A'}
});
const fail=(status,message)=>Object.assign(Error(message),{status});
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bearer=(s)=>{if(typeof s!=='string'||!/^Bearer [A-Za-z0-9._-]{10,8192}$/.test(s))throw fail(401,'Please sign in and connect Market');return s};
async function db(project,path,token,body=null,fetcher=fetch){
 const config=PROJECTS[project],res=await fetcher(config.base+path,{method:body===null?'GET':'POST',headers:{apikey:config.key,'Authorization':token,'Content-Type':'application/json'},...(body===null?{}:{body:JSON.stringify(body)})});
 if(!res.ok)throw fail(res.status===401||res.status===403?403:503,'Connection or permission check failed');
 return res.json();
}
async function scope(req,body,fetcher){
 const mainToken=bearer(req.headers.get('Authorization')),marketToken=bearer(req.headers.get('X-Market-Authorization'));
 if(mainToken===marketToken)throw fail(403,'Separate project accounts required');
 if(!/^\d{1,18}$/.test(String(body.shopId??'')))throw fail(400,'Invalid shop');
 const shopId=String(body.shopId);
 const [user,shops]=await Promise.all([db('main','/auth/v1/user',mainToken,null,fetcher),db('main','/rest/v1/rpc/ss_shops',mainToken,{},fetcher)]);
 if(!user?.id||!user?.email_confirmed_at||!user.email||!Array.isArray(shops)||!shops.some(x=>String(x.id)===shopId&&x.role==='owner'))throw fail(403,'Verified shop owner required');
 // Market must be independently authenticated; never forward either token to the other project.
 const [market,main]=await Promise.all([db('market','/rest/v1/rpc/account_snapshot',marketToken,{},fetcher),db('main','/rest/v1/rpc/ss_dashboard',mainToken,{p_shop:shopId},fetcher)]);
 if(market?.role!=='admin'||String(market.email||'').toLowerCase()!==String(user.email).toLowerCase()||main?.role!=='owner'||String(main.shop_id)!==shopId||!Array.isArray(market.products)||!Array.isArray(main.products))throw fail(403,'Verified matching Market administrator required');
 // Verified Market admin only. Unavailable coupons must not break existing product/order tools.
 let coupons=null;try{const rows=await db('market','/rest/v1/rpc/account_coupons',marketToken,{},fetcher);if(Array.isArray(rows))coupons=rows;}catch{}
 return {uid:user.id,main,market:{...market,coupons}};
}
async function readLimited(req,max=16000){
 if(Number(req.headers.get('Content-Length'))>max)throw fail(413,'Message too large');
 if(!req.body)throw fail(400,'Invalid JSON');
 const reader=req.body.getReader();const decoder=new TextDecoder();let size=0,out='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw fail(413,'Message too large')}out+=decoder.decode(value,{stream:true})}
  return out+decoder.decode();
 }finally{reader.releaseLock()}
}
const MARKET_ORIGIN='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
function customerResponse(body,status=200){
 return Response.json(body,{status,headers:{'Access-Control-Allow-Origin':MARKET_ORIGIN,'Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
function nativeVoiceGuard(req,env){
 if(env.NATIVE_VOICE_ENABLED!=='true')return json({error:'Native voice unavailable'},503);
 if(req.headers.has('Origin')||req.headers.has('Cookie')||req.headers.has('Sec-Fetch-Site')||req.headers.has('Sec-Fetch-Mode'))return json({error:'Native credential route only'},403);
 return null;
}
async function voiceDemoRoute(req,env,fetcher,native=false){
 const reply=native?json:customerResponse;
 if(native){const denied=nativeVoiceGuard(req,env);if(denied)return denied;}
 if(!native&&req.headers.get('Origin')!==MARKET_ORIGIN)return json({error:'Origin denied'},403);
 if(!native&&req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':MARKET_ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(req.headers.has('X-Market-Authorization'))return reply({error:'Invalid credentials'},400);
 try{
  const body=JSON.parse(await readLimited(req,1024));
  if(native){if(!body||body.adult!==true||!uuid(body.routeId)||!uuid(body.deviceId)||body.catalogPolicy!=='catalog-v2'||body.idlePolicy!=='silence-v1')return reply({error:'Verified adult routed consent required'},400);delete body.adult;}

  const result=await mintVoiceDemo({env,authorization:req.headers.get('Authorization'),body,verifyUser:token=>db('market','/auth/v1/user',token,null,fetcher),claimRoute:(id,device)=>db('market','/rest/v1/rpc/market_human_call_ai',req.headers.get('Authorization'),{p_id:id,p_device:device,p_secret:env.CUSTOMER_AI_WRITE_SECRET},fetcher),claimShared:(id,device)=>db('market','/rest/v1/rpc/market_shared_voice_claim',req.headers.get('Authorization'),{p_call:id,p_device:device,p_secret:env.CUSTOMER_AI_WRITE_SECRET},fetcher),issueCall:id=>db('market','/rest/v1/rpc/market_voice_call_issue',req.headers.get('Authorization'),{p_call:id,p_secret:env.CUSTOMER_AI_WRITE_SECRET},(url,opts)=>fetcher(url,{...opts,signal:AbortSignal.timeout(2500)})),fetcher});
  if(native&&result.status===200&&result.body.callId!==body.routeId)return reply({error:"Call record unavailable"},503);return reply(result.body,result.status);
 }catch(e){return reply({error:'Invalid voice demo request.'},e.status===413?413:400);}
}
// Voice tools accept only structured public-catalog queries or verified IDs/topics.
// The SQL guard validates the current buyer, exact opted-in AI call, route and device.
async function voiceContextRoute(req,env,fetcher,native=false){
 const reply=native?json:customerResponse;
 if(native){const denied=nativeVoiceGuard(req,env);if(denied)return denied;}
 if(!native&&req.headers.get('Origin')!==MARKET_ORIGIN)return json({error:'Origin denied'},403);
 if(!native&&req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':MARKET_ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(!['true','verified'].includes(env.VOICE_DEMO_ENABLED)||!env.AGENT_LIMITER||!/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||''))return reply({error:'Voice context unavailable'},503);
 try{
  const token=bearer(req.headers.get('Authorization'));
  if(req.headers.has('X-Market-Authorization'))throw fail(400,'Invalid credentials');
  const b=JSON.parse(await readLimited(req,1024)),a=checkVoiceAction(b);
  if(!a)throw fail(400,'Invalid voice context tool request');
  const user=await db('market','/auth/v1/user',token,null,fetcher);
  if(!user?.id||!user.email_confirmed_at||typeof user.email!=='string'||(env.VOICE_DEMO_ENABLED==='true'&&user.email.toLowerCase()!==String(env.VOICE_DEMO_TEST_EMAIL||'').toLowerCase().trim()))throw fail(403,'Verified demo account required');
  const limiter=a.action==='catalog'?env.VOICE_CATALOG_LIMITER:env.AGENT_LIMITER;
  if(!limiter||!(await limiter.limit({key:(a.action==='catalog'?'voice-catalog:':'voice-tool:')+user.id})).success)throw fail(429,'Voice tool limit');
  const args={p_call:b.routeId,p_device:b.deviceId,p_secret:env.CUSTOMER_AI_WRITE_SECRET};
  if(a.action==='catalog'){
   const products=await db('market','/rest/v1/rpc/market_voice_catalog_search',token,{...args,p_query:a.query,p_mode:a.mode,p_max_price:a.maxPrice},(url,o)=>fetcher(url,{...o,signal:AbortSignal.timeout(5000)}));
   if(!Array.isArray(products))throw fail(503,'Catalog unavailable');
   return reply({products:catalogVoiceProducts(products)});
  }
  if(a.action==='search'){
   const products=await db('market','/rest/v1/rpc/market_shared_voice_search',token,{...args,p_query:a.query},fetcher);
   return reply({products:publicVoiceProducts(products)});
  }
  const saved=await db('market','/rest/v1/rpc/market_shared_voice_remember',token,{...args,p_ids:a.productIds,p_topic:a.topic},fetcher);
  return reply({saved:!!saved?.saved});
 }catch(e){return reply({error:'Voice context unavailable'},Number.isInteger(e.status)?e.status:400);}
}
async function textReplyContext(id,fetcher){
 const result=await scheduledRpc('market_text_reply_context',id,fetcher,AbortSignal.timeout(10000));
 if(!Array.isArray(result?.products))throw Error('Catalog unavailable');
 return {products:result.products,sharedContext:safeContext(result.context)};
}
async function saveShared(id,done,result,fetcher){
 if(!done?.saved||!Number.isSafeInteger(done.id)||!contextHasData(result.sharedContext))return;
 const c=safeContext(result.sharedContext);
 try{await scheduledRpc('market_shared_text_save',{...id,p_reply:done.id,p_ids:c.product_ids,p_topic:c.topic},fetcher,AbortSignal.timeout(2500));}catch{}
}
async function customerRoute(req,env,fetcher,ctx){
 if(req.headers.get('Origin')!==MARKET_ORIGIN)return json({error:'Origin denied'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':MARKET_ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Max-Age':'600','Vary':'Origin'}});
 if(req.method!=='POST')return customerResponse({error:'Method not allowed'},405);
 if(env.AI_DEMO_ENABLED!=='true'||env.CUSTOMER_AI_ENABLED!=='true'||!env.AI||!env.AGENT_LIMITER||!(/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||'')))return customerResponse({error:'AI support is not available. Human support remains available.'},503);
 let usage;
 try{
  const token=bearer(req.headers.get('Authorization'));
  if(req.headers.has('X-Market-Authorization'))throw fail(400,'Invalid credentials');
  const raw=await readLimited(req,2048);let b;try{b=JSON.parse(raw)}catch{throw fail(400,'Invalid JSON')}
  if(!b||!uuid(b.threadId)||!Number.isSafeInteger(b.messageId)||b.messageId<1||Object.keys(b).some(k=>!['threadId','messageId'].includes(k)))throw fail(400,'Invalid message');
  const id={p_thread:b.threadId,p_message:b.messageId,p_secret:env.CUSTOMER_AI_WRITE_SECRET};
  if(!(await env.AGENT_LIMITER.limit({key:'customer-thread:'+b.threadId})).success)throw fail(429,'AI demo limit reached');
  const claim=await db('market','/rest/v1/rpc/market_ai_claim',token,id,fetcher);
  if(!claim?.claimed)return customerResponse({saved:false,reason:claim?.deferred?'human-priority':'already-handled'});
  usage=usageAttempt('customer_immediate',env,(p,signal)=>scheduledRpc('controller_ai_usage_record',p,fetcher,signal),ctx);
  const {products,sharedContext}=await textReplyContext(id,fetcher);
  const result=await converse({provider:params=>usage.provider(MODEL,params),mode:'customer',sharedContext,message:claim.message,history:Array.isArray(claim.history)?claim.history:[],market:{products},main:{products:[]},instructions:claim.ai_instructions});
  if(result.proposal||!result.reply)throw Error('Invalid customer reply');
  const done=await db('market',result.orderDraft?'/rest/v1/rpc/market_ai_complete_order':'/rest/v1/rpc/market_ai_complete',token,{...id,p_reply:result.reply,...(result.orderDraft?{p_items:result.orderDraft}:{})},fetcher);
  await saveShared(id,done,result,fetcher);
  await usage.finish(done?.saved?'succeeded':'not_saved',{draft:!!done?.saved&&!!result.orderDraft});
  return customerResponse({saved:!!done?.saved,id:done?.id??null});
 }catch(e){
  await usage?.finish('failed');
  const status=Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:503;
  return customerResponse({error:status===429?'AI demo limit reached. Human support remains available.':'AI support could not reply. Your message is still in the Inbox.'},status);
 }
}

// A scheduled tick processes at most one matured queue item, even with the buyer offline.
// Only the secret-guarded RPCs and public catalog are callable here, never private snapshots.
async function scheduledRpc(name,body,fetcher,signal){
 const m=PROJECTS.market;
 const res=await fetcher(m.base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:m.key,'Content-Type':'application/json'},body:JSON.stringify(body),signal});
 if(!res.ok)throw Error('Scheduled AI unavailable');
 return res.json();
}
export async function processDue(env,fetcher=fetch,ctx){
 if(env.AI_DEMO_ENABLED!=='true'||env.CUSTOMER_AI_ENABLED!=='true'||!env.AI||!(/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||'')))return {saved:false};
 const p_secret=env.CUSTOMER_AI_WRITE_SECRET;
 let usage;
 try{
  const claim=await scheduledRpc('market_ai_due_claim',{p_secret},fetcher);
  if(!claim?.claimed)return {saved:false};
  usage=usageAttempt('customer_scheduled',env,(p,signal)=>scheduledRpc('controller_ai_usage_record',p,fetcher,signal),ctx);
  if(!uuid(claim.thread_id)||!Number.isSafeInteger(claim.message_id))throw Error('Invalid claim');
  const id={p_thread:claim.thread_id,p_message:claim.message_id,p_secret};
  const {products,sharedContext}=await textReplyContext(id,fetcher);
  const reply=await converse({provider:params=>usage.provider(MODEL,params),mode:'customer',sharedContext,message:claim.message,history:claim.history||[],market:{products},main:{products:[]},instructions:claim.ai_instructions});
  if(reply.proposal||!reply.reply)throw Error('Invalid reply');
  const done=await scheduledRpc(reply.orderDraft?'market_ai_due_complete_order':'market_ai_due_complete',{p_thread:claim.thread_id,p_message:claim.message_id,p_reply:reply.reply,p_secret,...(reply.orderDraft?{p_items:reply.orderDraft}:{})},fetcher);
  await saveShared(id,done,reply,fetcher);
  await usage.finish(done?.saved?'succeeded':'not_saved',{draft:!!done?.saved&&!!reply.orderDraft});
  return {saved:!!done?.saved};
 }catch{ await usage?.finish('failed');return {saved:false}; }
}

export async function expireHumanCalls(env,fetcher=fetch){
 if(!/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||''))return;
 try{await scheduledRpc('market_human_call_expire',{p_secret:env.CUSTOMER_AI_WRITE_SECRET},fetcher,AbortSignal.timeout(2500));}catch{}
}
async function expireShared(env,fetcher){
 if(!/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||''))return;
 try{await scheduledRpc('market_shared_expire',{p_secret:env.CUSTOMER_AI_WRITE_SECRET},fetcher,AbortSignal.timeout(2500));}catch{}
}
export function createWorker(fetcher=fetch){
 return {async scheduled(_event,env,ctx){await Promise.all([processDue(env,fetcher,ctx),expireHumanCalls(env,fetcher),...(new Date().getUTCMinutes()===0?[expireShared(env,fetcher)]:[])])},async fetch(req,env,ctx){
  const path=new URL(req.url).pathname;
  if(!path.startsWith('/api/agent/'))return env.ASSETS.fetch(req);
  if(path==='/api/agent/voice-demo-native')return voiceDemoRoute(req,env,fetcher,true);
  if(path==='/api/agent/voice-context-native')return voiceContextRoute(req,env,fetcher,true);
  if(path==='/api/agent/voice-demo')return voiceDemoRoute(req,env,fetcher);
  if(path==='/api/agent/voice-context')return voiceContextRoute(req,env,fetcher);
  if(path==='/api/agent/customer')return customerRoute(req,env,fetcher,ctx);
  if(path!=='/api/agent/chat')return json({error:'Not found'},404);
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  // Explicit cross-origin browser requests denied. No cookies or CORS;
  // both project bearer credentials are required even for non-browser clients.
  const origin=req.headers.get('Origin'),fetchSite=req.headers.get('Sec-Fetch-Site');
  if((origin&&origin!==new URL(req.url).origin)||fetchSite==='cross-site'||fetchSite==='same-site')return json({error:'Origin denied'},403);
  if(env.AI_DEMO_ENABLED!=='true'||!env.AI||!env.AGENT_LIMITER)return json({error:'AI pilot not enabled. Existing tools remain available.'},503);
  let usage;
  try{
   const raw=await readLimited(req);
   let body;try{body=JSON.parse(raw)}catch{throw fail(400,'Invalid JSON')}
   if(!body||body.mode!=='owner'||typeof body.message!=='string'||body.message.trim().length<1||body.message.length>1200||body.history!==undefined&&(!Array.isArray(body.history)||body.history.length>6))throw fail(400,'Invalid chat request');
   const {uid,market,main}=await scope(req,body,fetcher);
   // Rate limiting is an additional best-effort protection; provider Free plan hard cap is required.
   if(!(await env.AGENT_LIMITER.limit({key:'owner:'+uid})).success)throw fail(429,'Free demo limit reached. Try again shortly.');
   usage=usageAttempt('owner',env,(p,signal)=>scheduledRpc('controller_ai_usage_record',p,fetcher,signal),ctx);
   const result=await converse({provider:params=>usage.provider(MODEL,params),mode:body.mode,message:body.message,history:body.history,market,main,instructions:market.ai_instructions?.owner});
   await usage.finish('succeeded',{proposal:!!result.proposal});
   return json(result);
  }catch(e){
   await usage?.finish('failed');
   const status=Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:503;
   // Do not echo provider errors, auth tokens, prompts or sample customer data.
   return json({error:status===503?'AI temporarily unavailable or free quota reached. No action taken.':e.message||'Request failed'},status);
  }
 }};
}
export default createWorker();
