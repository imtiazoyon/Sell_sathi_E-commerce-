import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite(),read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
 await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
 await db.exec("insert into commerce_lab.templates select n,'Product '||n,'lab',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");
 for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_engagement','phase2_addresses','phase2_coupons','chat_order_drafts','controller_agent_order_guard','controller_ai_instructions','controller_inbox','controller_notifications','controller_bulk_catalog'])await db.exec(read('backend/'+f+'.sql'));
 const users={buyer:crypto.randomUUID(),admin:crypto.randomUUID(),admin2:crypto.randomUUID(),unverified:crypto.randomUUID()};
 for(const [k,id] of Object.entries(users))await db.query("insert into auth.users values($1,$2,$3,$4)",[id,k+'@example.invalid',k==='unverified'?null:new Date().toISOString(),JSON.stringify({name:k})]);
 for(const k of ['admin','admin2','unverified'])await db.query('insert into commerce_lab.account_admins values($1)',[users[k]]);
 const set=async k=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[k?users[k]:'']);await db.exec('set role '+(k?'authenticated':'anon'))};
 const rpc=async(n,p=[]) => (await db.query('select public.'+n+'('+p.map((_,i)=>'$'+(i+1)).join(',')+') as v',p)).rows[0].v;
 const bulk=(rows,key=crypto.randomUUID())=>rpc('account_bulk_catalog',[JSON.stringify(rows),key]);
 const snap=async()=>(await rpc('account_snapshot')).products;
 const row=(id,rev=1,stock=10)=>({id,revision:rev,title:'Product '+id,category:'lab',description:'fixture',price:500+id,stock,active:true,expected_stock:10});
 const fresh={id:null,revision:null,title:'New product',category:'lab',description:'new',price:91,stock:0,active:false,expected_stock:null};
 await set('buyer');await assert.rejects(()=>bulk([row(1)]),/Market admin/);await set('unverified');await assert.rejects(()=>bulk([row(1)]),/Verify your email/);await set();await assert.rejects(()=>bulk([row(1)]),/permission denied/);
 await set('admin');await assert.rejects(()=>bulk([row(1),row(1)]),/Duplicate/);await assert.rejects(()=>bulk([{...row(1),price:0}]),/Invalid price/);await assert.rejects(()=>bulk([{...row(1),image:'fake'}]),/Unexpected/);await assert.rejects(()=>bulk([{...row(1),stock:1.5}]),/Invalid product/);await assert.rejects(()=>bulk([{...row(1),expected_stock:9}]),/changed/);
 // A two-row batch with a stale second row must not alter first product or create anything.
 await assert.rejects(()=>bulk([{...row(1),stock:2},fresh,{...row(2,99),stock:4}]),/changed/);
 assert.equal((await snap()).find(p=>p.id===1).stock,10);assert.equal((await snap()).length,500);
 // Checkout reservation increments revision; both prior stock and revision are checked.
 await set('buyer');const order=await rpc('account_action',['checkout',JSON.stringify({items:[{id:2,quantity:1,price:502,variant_family:null,variant_size:null,variant_color:null}],payment_method:'cod_preview',fulfillment_version:1,delivery_fee_quote:60,preview_ack:true,delivery_address:{name:'Sample recipient',phone:'01700000000',district:'Dhaka',area:'Demo area',street:'Fake road',postal:'',notes:''}}),crypto.randomUUID()]);
 await set('admin');const p2=(await snap()).find(p=>p.id===2);assert.equal(p2.stock,9);await assert.rejects(()=>bulk([{...row(1),stock:4},{...row(2),stock:8}]),/changed/);assert.equal((await snap()).find(p=>p.id===1).stock,10);
 await rpc('account_product_variant',[1,1,'Family','M','Blue',crypto.randomUUID()]);
 const key=crypto.randomUUID(),batch=[{...row(1,2),title:'Updated title',price:123,stock:8},fresh,{...row(2,p2.revision),stock:9,expected_stock:9}];
 const result=await bulk(batch,key);assert.deepEqual(result,{updated:1,created:1,skipped:1});assert.deepEqual(await bulk(batch,key),result);
 await assert.rejects(()=>bulk([{...batch[0],price:124}],key),/reused/);
 const all=await snap(),p1=all.find(p=>p.id===1),created=all.find(p=>p.title==='New product');assert.equal(all.length,501);assert.equal(p1.stock,8);assert.equal(p1.variant_family,'Family');assert.equal(p1.variant_size,'M');assert.equal(p1.price,123);assert.equal(created.active,false);assert.equal(created.stock,0);assert.equal((await rpc('account_snapshot')).orders.find(o=>o.id===order.order_id).items[0].price,502);
 await set('admin2');await assert.rejects(()=>bulk(batch,key),/unavailable/);await set('buyer');assert(!(await snap()).some(p=>p.id===created.id));
 await db.exec('reset role');const other=(await db.query("insert into commerce_lab.workspaces(admin_hash,buyer_hash) values('a','b') returning id")).rows[0].id;await db.query("insert into commerce_lab.products(workspace,id,title,category,price,stock) values($1,999,'Other workspace','private',1,1)",[other]);await set('admin');await assert.rejects(()=>bulk([row(999)]),/changed/);
 await db.exec('reset role');assert.equal((await db.query("select count(*)::int n from commerce_lab.actions where kind='bulk_catalog'")).rows[0].n,1);assert.equal((await db.query("select stock from commerce_lab.products where workspace=$1 and id=999",[other])).rows[0].stock,1);
 console.log('PASS Controller bulk catalog SQL: owner only, stale revision and stock, foreign workspace, full rollback, exact idempotency, new/hidden products, unchanged row, preserve variants/order price and audit.');
}finally{await db.close()}
