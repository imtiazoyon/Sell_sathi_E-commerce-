import assert from 'node:assert/strict';import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import {randomUUID} from 'node:crypto';import pg from '../packages/db/node_modules/pg/lib/index.js';
const base='http://127.0.0.1:3003/v1',sellerOrigin='http://127.0.0.1:3001',adminOrigin='http://127.0.0.1:3002',pw=process.env.MP_FIXTURE_PASSWORD;
function req(route,{method='POST',body,headers={}}={}){return new Promise((resolve,reject)=>{const raw=body===undefined?undefined:JSON.stringify(body);const rq=http.request(base+route,{method,headers:{...(raw===undefined?{}:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(raw)}),...headers}},r=>{let out='';r.on('data',c=>out+=c);r.on('end',()=>{try{resolve({status:r.statusCode,body:JSON.parse(out),cookies:r.headers['set-cookie']||[]})}catch(e){reject(e)}})});rq.on('error',reject);if(raw!==undefined)rq.write(raw);rq.end()})}
function ex(r,s,code){assert.equal(r.status,s,JSON.stringify({status:r.status,code:r.body?.error?.code,expected:s}));if(code)assert.equal(r.body.error.code,code);return r}
async function login(email,audience){const origin=audience==='SELLER'?sellerOrigin:adminOrigin;const r=ex(await req('/auth/login',{body:{email,password:pw,audience,clientType:'WEB'},headers:{Origin:origin}}),200);assert.equal(r.cookies.length,2);return {headers:{Origin:origin,'x-marketpro-audience':audience,Cookie:r.cookies.map(x=>x.split(';')[0]).join('; ')},body:r.body}}
function get(url,h={}){return req(url,{method:'GET',headers:h})}
function post(url,h,body,k=randomUUID(),method='POST'){return req(url,{method,body,headers:{...h,'Idempotency-Key':k}})}
async function mail(email){const dir=process.env.MP_DEV_MAIL_DIR;const results=[];for(const f of await fs.readdir(dir)){const d=JSON.parse(await fs.readFile(path.join(dir,f),'utf8'));if(d.email===email&&d.purpose==='VERIFY')results.push(d)}return results}
const db=new pg.Client({connectionString:process.env.MP_OWNER_URL});await db.connect();
const sid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
 const one=(await login('seller1@example.invalid','SELLER')).headers,two=(await login('seller2@example.invalid','SELLER')).headers,pending=(await login('pending@example.invalid','SELLER')).headers,admin=(await login('operator@example.invalid','ADMIN')).headers,restricted=(await login('restricted@example.invalid','ADMIN')).headers;
 const base=n=>'/sellers/'+sid(n)+'/catalog';
 ex(await get(base(21),one),404);ex(await get(base(22),pending),403);ex(await get('/admin/catalog',restricted),403);ex(await get('/admin/catalog',one),403);
 const category=ex(await get('/catalog/taxonomy'),200).body.categories[0];
 const create={categoryId:category.id,brandId:null,title:'Synthetic jade phase5',slug:'jade-phase5',description:'Local QA only',confirmed:true};
 const k=randomUUID();const a=await Promise.all([post(base(20),one,create,k),post(base(20),one,create,k)]);a.forEach(x=>ex(x,200));assert.deepEqual(a[0].body,a[1].body);let p=a[0].body;
 ex(await post(base(20),one,{...create,title:'Conflict'},k),409,'IDEMPOTENCY_CONFLICT');
 ex(await post(base(20),one,create),409,'RECORD_CONFLICT');
 ex(await post(base(21)+'/'+p.id+'/state',two,{expectedRevision:p.revision,action:'SUBMIT',confirmed:true}),404);
 const variant={sku:'JADE-01',label:'Green / M',currencyCode:'BDT',priceMinor:'98765432101234567890',attributes:{color:'Green',size:'M'},active:true,confirmed:true};
 const path1=base(20)+'/'+p.id;
 p=ex(await post(path1+'/variants',one,{...variant,expectedRevision:p.revision}),200).body;assert.equal(p.variants[0].priceMinor,variant.priceMinor);
 ex(await post(path1+'/variants',one,{...variant,expectedRevision:p.revision}),409,'RECORD_CONFLICT');
 const v=p.variants[0];const adj={variantId:v.id,expectedInventoryRevision:v.inventory.revision,expectedStock:0,onHand:8,confirmed:true};
 const race=await Promise.all([post(path1+'/inventory',one,adj),post(path1+'/inventory',one,{...adj,onHand:9})]);assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);p=race.find(x=>x.status===200).body;
 await db.query('update "Inventory" set reserved=3 where "variantId"=$1',[v.id]);const stockNow=p.variants[0].inventory;
 ex(await post(path1+'/inventory',one,{variantId:v.id,expectedInventoryRevision:stockNow.revision,expectedStock:stockNow.onHand,onHand:2,confirmed:true}),409,'STOCK_RESERVED');
 await db.query('update "Inventory" set reserved=0 where "variantId"=$1',[v.id]);
 const bad={mime:'image/png',base64:'PHN2Zz4=',alt:'bad',expectedRevision:p.revision,confirmed:true};ex(await post(path1+'/images',one,bad),422);
 const fixture=ex(await get('/catalog/fixture'),200).body;p=ex(await post(path1+'/images',one,{mime:fixture.mime,base64:fixture.base64,alt:'Synthetic sample',expectedRevision:p.revision,confirmed:true}),200).body;
 ex(await get('/catalog/images/'+p.images[0].id),404);
 ex(await post('/admin/catalog/'+p.id+'/decision',admin,{decision:'APPROVE',expectedRevision:p.revision,confirmed:true}),409,'SUBMISSION_REQUIRED');
 p=ex(await post(path1+'/state',one,{action:'SUBMIT',expectedRevision:p.revision,confirmed:true}),200).body;
 p=ex(await post('/admin/catalog/'+p.id+'/decision',admin,{decision:'REJECT',expectedRevision:p.revision,confirmed:true}),200).body;assert.equal(p.moderationState,'REJECTED');assert.equal(ex(await get('/catalog?q=jade'),200).body.records.length,0);
 p=ex(await post(path1+'/state',one,{action:'SUBMIT',expectedRevision:p.revision,confirmed:true}),200).body;
 p=ex(await post('/admin/catalog/'+p.id+'/decision',admin,{decision:'APPROVE',expectedRevision:p.revision,confirmed:true}),200).body;assert.equal(p.status,'ACTIVE');assert.equal(ex(await get('/catalog?q=jade'),200).body.records.length,0);
 for(const [n,h] of [[20,one],[21,two]]){const s=ex(await get('/seller/applications/'+sid(n),h),200).body;ex(await post('/sellers/'+sid(n)+'/profile',h,{slug:s.slug,publicName:'Synthetic store '+n,description:'Local QA',published:true,expectedRevision:s.revision,confirmed:true},randomUUID(),'PATCH'),200)}
 let p2=ex(await post(base(21),two,create),200).body;const path2=base(21)+'/'+p2.id;
 p2=ex(await post(path2+'/variants',two,{...variant,expectedRevision:p2.revision}),200).body;
 p2=ex(await post(path2+'/state',two,{action:'SUBMIT',expectedRevision:p2.revision,confirmed:true}),200).body;
 p2=ex(await post('/admin/catalog/'+p2.id+'/decision',admin,{decision:'APPROVE',expectedRevision:p2.revision,confirmed:true}),200).body;
 const search=ex(await get('/catalog?q=jade'),200).body;assert.equal(search.records.length,2);assert(!JSON.stringify(search).includes('sellerId'));assert(!JSON.stringify(search).includes('reserved'));assert.equal(ex(await get('/catalog?seller=synthetic-seller1&q=jade'),200).body.records.length,1);assert.equal(ex(await get('/catalog?q=notfound123'),200).body.records.length,0);ex(await get('/catalog/images/'+p.images[0].id),200);
 const s=ex(await get('/seller/applications/'+sid(20),one),200).body;ex(await post('/admin/sellers/'+sid(20)+'/decision',admin,{decision:'SUSPEND',reasonCode:'POLICY_PAUSE',expectedRevision:s.revision,confirmed:true}),200);assert.equal(ex(await get('/catalog?q=jade'),200).body.records.length,1);ex(await get('/catalog/'+p.id),404);ex(await get('/catalog/images/'+p.images[0].id),404);
 const taxonomy=ex(await get('/admin/taxonomy',admin),200).body;assert(taxonomy.categories.length);
 ex(await post('/admin/categories',restricted,{slug:'test-denied',name:'Denied',active:true,confirmed:true}),403);
 const cat=ex(await post('/admin/categories',admin,{slug:'phase5-test-category',name:'Phase5 synthetic category',active:true,confirmed:true}),200).body;
 ex(await post('/admin/categories',admin,{id:cat.id,slug:cat.slug,name:cat.name,active:false,expectedRevision:cat.revision,confirmed:true}),200);
 const movements=await db.query('select count(*)::int n from "InventoryMovement" where "variantId"=$1',[v.id]);assert.equal(movements.rows[0].n,1);await assert.rejects(db.query('update "InventoryMovement" set delta=1 where "variantId"=$1',[v.id]));
 console.log('PASS Phase5 two sellers, duplicate SKU per tenant, exact 20-digit minor price, stock revision race and immutable movement, synthetic invalid image, moderation reject/resubmit, public seller filters, suspend hides');
}finally{await db.end()}
