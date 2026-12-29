import assert from 'node:assert/strict';
import {createWorker} from '../voice-worker/index.mjs';
const routeId=crypto.randomUUID(),deviceId=crypto.randomUUID(),secret='a'.repeat(64),auth='Bearer verified.synthetic.buyer',origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
let calls=[],setup,claim=true,user=true,record=true,catalogAllowed=true;
const env={NATIVE_VOICE_ENABLED:'true',VOICE_DEMO_ENABLED:'verified',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_WRITE_SECRET:secret,AGENT_LIMITER:{limit:async()=>({success:true})},VOICE_CATALOG_LIMITER:{limit:async()=>({success:catalogAllowed})}};
const worker=createWorker(async(url,opts)=>{calls.push(url);let b=opts.body?JSON.parse(opts.body):{};if(url.endsWith('/auth/v1/user'))return Response.json({id:'buyer',email:'fixture@example.invalid',email_confirmed_at:user?'yes':null});
 if(url.endsWith('/market_human_call_ai')){assert.equal(b.p_id,routeId);assert.equal(b.p_device,deviceId);return Response.json({claimed:claim,instructions:{language:'bn'}});}
 if(url.endsWith('/market_shared_voice_claim'))return Response.json({claimed:claim,context:{product_ids:[42],topic:'price',raw:'PRIVATE'}});
 if(url.endsWith('/auth_tokens')){setup=b.bidiGenerateContentSetup;assert.equal(b.uses,1);return Response.json({name:'auth_tokens/fixture-demo-token1234'});}
 if(url.endsWith('/market_voice_call_issue'))return Response.json({id:record?b.p_call:'wrong'});
 if(url.endsWith('/market_voice_catalog_search')){assert.equal(b.p_call,routeId);assert.equal(b.p_device,deviceId);assert.equal(b.p_query,'পানি');return Response.json([{id:42,name:'Water',category:'drinks',price_bdt:100,stock:3,description:'500 ml',workspace:'PRIVATE'}]);}
 throw Error('unexpected fixture route');});
const req=(path,body,headers={},cfg=env)=>worker.fetch(new Request('https://worker.example/api/agent/'+path,{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json',...headers},body:JSON.stringify(body)}),cfg);
const body={adult:true,consent:'sample-audio-google-v1',routeId,deviceId,idlePolicy:'silence-v1',catalogPolicy:'catalog-v2'};
assert.equal((await req('voice-demo-native',body,{}, {...env,NATIVE_VOICE_ENABLED:'false'})).status,503);
for(const h of [{Origin:origin},{Cookie:'test'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await req('voice-demo-native',body,h)).status,403);
assert.equal((await req('voice-demo-native',{...body,adult:false})).status,400);
assert.equal((await req('voice-demo-native',{...body,routeId:undefined})).status,400);
assert.equal((await req('voice-demo-native',body,{Authorization:''})).status,401);
user=false;assert.equal((await req('voice-demo-native',body)).status,403);user=true;claim=false;assert.equal((await req('voice-demo-native',body)).status,409);claim=true;record=false;assert.equal((await req('voice-demo-native',body)).status,503);record=true;
let r=await req('voice-demo-native',body);assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);assert.equal((await r.json()).callId,routeId);assert(setup.tools[0].functionDeclarations.some(x=>x.name==='find_market_products'));assert(!setup.tools[0].functionDeclarations.some(x=>x.name==='remember_public_context'));
assert.equal((await req('voice-demo-native',{...body,consent:'public-context-audio-google-v1'})).status,200);assert(setup.tools[0].functionDeclarations.some(x=>x.name==='remember_public_context'));assert(!JSON.stringify(setup).includes('PRIVATE'));
const search={routeId,deviceId,action:'catalog',mode:'suggest',query:'পানি',maxPrice:200};r=await req('voice-context-native',search);assert.equal(r.status,200);assert(!JSON.stringify(await r.json()).includes('PRIVATE'));assert.equal((await req('voice-context-native',{...search,query:'OTP 123456'})).status,400);catalogAllowed=false;assert.equal((await req('voice-context-native',search)).status,429);
let web={...body};delete web.adult;assert.equal((await req('voice-demo',web)).status,403);assert.equal((await req('voice-demo',web,{Origin:origin})).status,200);
console.log('PASS native voice endpoint feature gate, strict consent/route/verified buyer claim, record binding, token one-use, optional memory, fresh catalog validation/rate, no CORS, preserved browser origin.');
