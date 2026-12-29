import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.mjs';
const thread='11111111-1111-1111-1111-111111111111',uid='22222222-2222-2222-2222-222222222222';
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
let verified=true,claim='yes',blocked=false,claims=0,completions=0,limits=[],provider=0;
const json=b=>Response.json(b);
const fetcher=async(url,opts)=>{
 const path=new URL(url).pathname,b=opts.body?JSON.parse(opts.body):null;
 if(path==='/auth/v1/user')return json({id:uid,email:'fixture@example.test',email_confirmed_at:verified?'2026-01-01':null});
 if(path.endsWith('/market_ai_claim')){claims++;assert.equal(b.p_thread,thread);assert.equal(b.p_message,8);if(claim==='wrong')return Response.json({error:'denied'},{status:403});return json(claim==='yes'?{claimed:true,message:'Water price',history:[],ai_instructions:{}}:{claimed:false,deferred:claim==='human'});}
 if(path.endsWith('/market_text_reply_context'))return json({products:[{id:42,title:'Water',category:'drinks',price:119,stock:53,active:true}],context:{}});
 if(path.endsWith('/market_ai_complete')){completions++;assert(b.p_reply.includes('119'));assert(b.p_reply.includes('?product=42'));return json({saved:true,id:9});}
 if(path.endsWith('/controller_ai_usage_record')||path.endsWith('/market_shared_text_save'))return json({ok:true});
 throw Error(path);
};
const worker=createWorker(fetcher);
const env={NATIVE_CUSTOMER_AI_ENABLED:'true',AI_DEMO_ENABLED:'true',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:'a'.repeat(64),AI:{run:async()=>{provider++;throw Error('unexpected');}},AGENT_LIMITER:{limit:async({key})=>{limits.push(key);return {success:!blocked};}}};
const req=(headers={},body={threadId:thread,messageId:8},path='customer-native',cfg=env)=>worker.fetch(new Request('https://worker.example/api/agent/'+path,{method:'POST',headers:{Authorization:'Bearer synthetic-token12345',...headers},body:JSON.stringify(body)}),cfg);
assert.equal((await req({},undefined,'customer-native',{...env,NATIVE_CUSTOMER_AI_ENABLED:'false'})).status,503);
for(const h of [{Origin:origin},{Cookie:'session=fixture'},{'Sec-Fetch-Site':'cross-site'}])assert.equal((await req(h)).status,403);
assert.equal((await req({},undefined,'customer')).status,403);
assert.equal((await req({Authorization:''})).status,401);
assert.equal((await req({}, {threadId:thread,messageId:8,text:'injection'})).status,400);
verified=false;assert.equal((await req()).status,403);verified=true;
blocked=true;assert.equal((await req()).status,429);blocked=false;
claim='wrong';assert.equal((await req()).status,403);assert.equal(completions,0);
claim='human';let r=await req();assert.equal((await r.json()).reason,'human-priority');assert.equal(completions,0);
claim='done';assert.equal((await (await req()).json()).reason,'already-handled');
claim='yes';r=await req();assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);assert.equal((await r.json()).saved,true);assert.equal(completions,1);assert.equal(provider,0);assert(limits.includes('native-customer:'+uid));assert(limits.includes('customer-thread:'+thread));
r=await req({Origin:origin},undefined,'customer');assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);assert.equal((await r.json()).saved,true);
console.log('PASS native route feature gate, no browser/cookie/CORS, strict auth/JSON, verified user, rate guards, shared claim/human/duplicate flow, grounded reply and preserved web origin.');
