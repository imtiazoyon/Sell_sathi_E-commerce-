import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const file of ['README.md','docs/01-current-state.md','docs/02-architecture.md','docs/03-data-model.md','docs/erd.mmd','docs/04-screen-journeys.md','docs/sitemap.mmd','docs/05-api-contract.md','docs/06-roadmap-risk.md','design/tokens.json','contracts/api-v1.json','contracts/screens.csv','contracts/requirements.csv'])assert(read(file).length>100,file);
const t=JSON.parse(read('design/tokens.json'));
assert.deepEqual(t.mobile.frames,[[390,844],[360,800],[375,812],[393,873],[412,915],[430,932]]);
assert(t.mobile.screenPadding===16&&t.mobile.gridGap===12&&t.mobile.touchMin>=44&&t.mobile.header>=56&&t.mobile.header<=64&&t.mobile.bottomNav>=64&&t.mobile.bottomNav<=72&&t.mobile.safeArea&&t.mobile.typicalGridColumns===2);
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
const lum=h=>rgb(h).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
for(const [a,b] of [['text','background'],['textSecondary','background'],['onAccent','accent'],['danger','surface'],['success','surface'],['warning','surface']]){const z=contrast(t.colors[a],t.colors[b]);assert(z>=4.5,`contrast ${a}/${b} ${z}`);console.log('contrast',a,b,z.toFixed(2))}
const api=JSON.parse(read('contracts/api-v1.json'));assert.equal(api.status,'planned-not-implemented');
const keys=new Set;for(const o of api.operations){assert(!keys.has(o.method+' '+o.path));keys.add(o.method+' '+o.path);assert(o.path.startsWith('/v1/'));assert(o.scope&&o.response&&o.phase>=3&&o.phase<=10);if(o.path.startsWith('/v1/admin/'))assert(o.auth.startsWith('admin:'));if(o.path.startsWith('/v1/sellers/'))assert(o.auth==='seller'&&o.scope.includes('own')||o.auth==='seller'&&o.scope.includes('membership'));if(o.path.startsWith('/v1/webhooks/'))assert(o.auth==='verified-webhook'&&o.idempotencyKey);if(o.expectedRevision)assert(o.idempotencyKey);if(o.method==='GET')assert(!o.idempotencyKey);}
for(const k of ['POST /v1/checkout/quotes','POST /v1/checkout/orders','POST /v1/webhooks/payment/{provider}','POST /v1/admin/refunds','POST /v1/sellers/{sellerId}/withdrawals','POST /v1/admin/withdrawals/{id}/decision'])assert(keys.has(k),k);
assert(!api.operations.some(o=>/(set.balance|balance.adjust)/i.test(o.path)));
const screen=read('contracts/screens.csv').trim().split(/\r?\n/).slice(1);assert(screen.length>=50);for(const role of ['customer','seller','admin'])assert(screen.some(s=>s.startsWith(role+',')));
const req=read('contracts/requirements.csv').trim().split(/\r?\n/).slice(1);assert.equal(req.length,35);assert.equal(new Set(req.map(s=>s.split(',')[0])).size,35);const roadmap=read('docs/06-roadmap-risk.md');for(let i=1;i<=12;i++)assert(roadmap.includes('| '+i+' '),`phase ${i}`);
assert(read('docs/03-data-model.md').includes('sum debits=credits'));
console.log(`PASS Phase1 artifact completeness, six screen frames, color contrast, ${keys.size} unique endpoint policies, ${screen.length} screens, 35 requirement rows, 12 sequential phase gates. Document/contract checks only, no app/runtime implementation.`);
