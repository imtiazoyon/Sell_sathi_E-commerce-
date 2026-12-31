import assert from 'node:assert/strict';
import qaWorker from '../qa/worker.mjs';
import {createGeminiChat} from '../qa/gemini-chat.mjs';

const controller='https://salessathi-controller-qa.imtiazahmedoyon.workers.dev';
const market='https://salessathi-market-qa.imtiazahmedoyon.workers.dev';
const endpoint='/api/qa/gemini-chat';
const consent='adult-public-qa-v1';
const key='fixture-key-never-real';
const token='fixture.owner.token';
const env={GEMINI_API_KEY:key,QA_ACCESS_PASSWORD:'fixture-only-password-never-real'};
let providers=0,auths=0,shops=0,status=200,actor='owner',clock=0;
const calls=[];
const handler=createGeminiChat({now:()=>clock,fetcher:async(url,o)=>{
 calls.push({url,o});
 if(url.endsWith('/auth/v1/user')){
  auths++;
  assert.equal(o.headers.Authorization,'Bearer '+token);
  return Response.json({id:'private-user-id',email:'private@notforwarded.invalid',email_confirmed_at:'fixture',customer:'private-record'});
 }
 if(url.endsWith('/rest/v1/rpc/ss_shops')){
  shops++;assert.equal(o.body,'{}');return Response.json([{id:23,name:'private-shop',role:actor}]);
 }
 providers++;
 assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
 assert.deepEqual(Object.keys(o.headers).sort(),['Content-Type','x-goog-api-key']);
 assert.equal(o.headers['x-goog-api-key'],key);
 assert(!JSON.stringify(o.body).includes('private-'));
 assert(!JSON.stringify(o.body).includes(token));
 assert(!JSON.stringify(o.body).includes('fixture-only-password'));
 const payload=JSON.parse(o.body);
 assert.equal(payload.contents.length,1);assert.equal(payload.contents[0].role,'user');
 assert.match(payload.systemInstruction.parts[0].text,/fictional/);
 assert.equal(payload.generationConfig.maxOutputTokens,400);
 if(status!==200)return new Response('raw private error',{status});
 return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'hidden',thought:true},{text:'ভালো আছি, ধন্যবাদ!'}]}}]});
}});
function req({origin=controller,site=origin,method='POST',data={message:'Ki kobhor',consent},session=token,auth=null}={}){
 return new Request(site+endpoint,{method,headers:{'Content-Type':'application/json',Origin:origin,'X-QA-Session':session,...(auth?{Authorization:auth}:{})},...(method==='GET'?{}:{body:JSON.stringify(data)})});
}
const r=await handler(req(),env,'controller');assert.equal(r.status,200);assert.deepEqual(await r.json(),{reply:'ভালো আছি, ধন্যবাদ!',model:'gemini-3.5-flash-lite'});
assert.equal(providers,1);assert.equal(auths,1);assert.equal(shops,1);
assert.equal((await handler(req({origin:market}),env,'market')).status,200);
assert.equal(shops,1);assert.equal(providers,2);
for(const options of [{data:{message:'hello',consent:'no'}},{data:{message:'my email a@abc.com',consent}},{data:{message:'ফোন ০১৭ ১২৩৪৫৬৭৮',consent}},{data:{message:'password example',consent}},{data:{message:'hello',consent,history:[{text:'private'}]}},{origin:'https://not.allowed.invalid',site:controller},{method:'GET'},{session:'bad'}]){
 const before=providers,authBefore=auths;const response=await handler(req(options),env,'controller');assert(response.status>=400);assert.equal(providers,before);assert.equal(auths,authBefore);
}
assert.equal((await handler(req(),{},'controller')).status,503);assert.equal(providers,2);
actor='staff';assert.equal((await handler(req(),env,'controller')).status,403);assert.equal(providers,2);
actor='owner';status=429;assert.equal((await handler(req(),env,'controller')).status,429);assert.equal(providers,3);
assert.equal((await handler(req(),env,'controller')).status,429);assert.equal(providers,3);
clock=60001;status=503;const failure=await handler(req(),env,'controller');assert.equal(failure.status,503);assert(!(await failure.text()).includes('raw private error'));
const auth='Basic '+btoa('qa:'+env.QA_ACCESS_PASSWORD);
assert.equal((await qaWorker.fetch(req({origin:market}),env)).status,401);
assert.equal((await qaWorker.fetch(req({origin:market,auth}),{...env,GEMINI_API_KEY:''})).status,503);
for(const route of ['/api/agent/chat','/api/agent/customer','/api/agent/gemini-text-pilot','/api/agent/voice-demo','/api/agent/native-capabilities','/api/meta/webhook']){
 assert.equal((await qaWorker.fetch(new Request(market+route,{headers:{Authorization:auth}}),env)).status,503);
}
const assetEnv={...env,ASSETS:{fetch:async r=>{assert.equal(r.headers.get('Authorization'),null);return new Response('fixture asset')}}};
assert.equal((await qaWorker.fetch(new Request(market+'/',{headers:{Authorization:auth}}),assetEnv)).status,200);
assert.equal((await qaWorker.fetch(new Request(market+'/'),assetEnv)).status,401);
console.log('PASS private Gemini normal route: exact auth/origin, consent, no private data/history/tools/writes, rate limits, key-only server, no other provider, legacy routes blocked.');
