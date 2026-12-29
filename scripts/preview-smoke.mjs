import assert from 'node:assert/strict';import http from 'node:http';
async function wait(url,expected=200){for(let i=0;i<60;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(2000)});if(r.status===expected)return r}catch{}await new Promise(r=>setTimeout(r,400))}throw Error('Local service not ready: '+url)}
const health=await (await wait('http://127.0.0.1:3003/v1/health')).json();assert.equal(health.status,'ready');
for(const port of [3001,3002,8081]){const r=await wait('http://127.0.0.1:'+port+(port===8081?'':'/login'));assert.equal(r.headers.get('x-frame-options'),'DENY');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert(r.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"))}
const cat=await(await wait('http://127.0.0.1:3003/v1/catalog')).json();assert(cat.records.length>=2);assert.deepEqual(Object.keys(health).sort(),['mode','providers','status']);
const pw=process.env.MP_FIXTURE_PASSWORD;
for(const [aud,port,name] of [['CUSTOMER',8081,'buyer1'],['SELLER',3001,'seller1'],['ADMIN',3002,'operator']]){
 const origin='http://127.0.0.1:'+port;
 const r=await fetch(origin+'/marketpro-api/v1/auth/login',{method:'POST',headers:{Origin:origin,'x-marketpro-audience':aud,'Content-Type':'application/json'},body:JSON.stringify({email:name+'@example.invalid',password:pw,audience:aud,clientType:'WEB'})});assert.equal(r.status,200,aud);
 const cookies=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');assert(cookies.length>0);
 const me=await fetch(origin+'/marketpro-api/v1/me',{headers:{Origin:origin,'x-marketpro-audience':aud,Cookie:cookies}});assert.equal(me.status,200,aud);
 const user=await me.json();assert.equal(user.audience,aud);
 const end=await fetch(origin+'/marketpro-api/v1/auth/logout',{method:'POST',headers:{Origin:origin,'x-marketpro-audience':aud,Cookie:cookies,'Content-Type':'application/json'},body:JSON.stringify({audience:aud,clientType:'WEB'})});assert.equal(end.status,200,aud);
}
console.log('PASS actual local service health, two visible synthetic offers, verified customer/seller/admin via fixed-audience BFF login/me/logout.');
