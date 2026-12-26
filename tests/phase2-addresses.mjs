import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite(),read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
 await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
 await db.exec("insert into commerce_lab.templates select n,'Example product '||n,'test',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
 for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_addresses'])await db.exec(read('backend/'+f+'.sql'));
 const ids={a:crypto.randomUUID(),b:crypto.randomUUID(),seller:crypto.randomUUID(),pending:crypto.randomUUID()};
 for(const [k,v] of Object.entries(ids))await db.query('insert into auth.users values($1,$2,case when $3 then now() else null end,$4::jsonb)',[v,k+'@example.invalid',k!=='pending',JSON.stringify({name:k,role:'admin'})]);
 await db.query('insert into commerce_lab.account_admins values($1)',[ids.seller]);
 const role=async k=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[k?ids[k]:'']);await db.exec('set role '+(k?'authenticated':'anon'));};
 const rpc=async(n,params=[]) => (await db.query('select public.'+n+'('+params.map((_,i)=>'$'+(i+1)).join(',')+') as v',params)).rows[0].v;
 const list=()=>rpc('account_saved_addresses');
 const change=(act,id,rev,label,addr)=>rpc('account_saved_address_change',[act,id,rev,label,addr===null?null:JSON.stringify(addr)]);
 const addr={name:'Fictional buyer',phone:'01700000000',district:'Dhaka',area:'Demo area',street:'Sample street 1',postal:'1200',notes:'Fictional directions'};
 const id=crypto.randomUUID();
 await role();await assert.rejects(list);await assert.rejects(()=>change('create',id,0,'Demo Home',addr));
 await role('pending');await assert.rejects(list);await assert.rejects(()=>change('create',id,0,'Demo Home',addr));
 await role('seller');await assert.rejects(list);await assert.rejects(()=>change('create',id,0,'Demo Home',addr));
 await role('a');assert.deepEqual(await list(),[]);
 await assert.rejects(()=>db.query('select * from commerce_lab.saved_addresses'));
 await assert.rejects(()=>db.query("insert into commerce_lab.saved_addresses values(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'demo','{}')"));
 for(const invalid of [{...addr,phone:'123'},{...addr,district:'Outside'},{...addr,name:'A'},{...addr,street:'A'},{...addr,area:'A'},{...addr,postal:'123'},{...addr,notes:'x'.repeat(201)},{...addr,owner_id:ids.b},{...addr,name:42},{...addr,street:null}]){
  await assert.rejects(()=>change('create',id,0,'Demo Home',invalid));
 }
 await assert.rejects(()=>change('create',id,0,' ',addr));
 await assert.rejects(()=>change('create',id,0,'x'.repeat(41),addr));
 await assert.rejects(()=>change('create',id,5,'Demo Home',addr));
 const result=await change('create',id,0,' Demo Home ',{...addr,name:' '+addr.name+' '});
 assert.deepEqual(result,{id,revision:1});assert.deepEqual(await change('create',id,0,'Demo Home',addr),result);
 assert.deepEqual(await list(),[{id,label:'Demo Home',address:addr,revision:1}]);
 await assert.rejects(()=>change('create',id,0,'Another label',addr));
 await assert.rejects(()=>change('create',crypto.randomUUID(),0,'demo home',addr));
 // Buyer B may only act on rows in their own scope, even when guessing an existing UUID.
 await role('b');assert.deepEqual(await list(),[]);
 await assert.rejects(()=>change('update',id,1,'Stolen',addr));
 await assert.rejects(()=>change('delete',id,1,null,null));
 await change('create',id,0,'Own sample',{...addr,name:'Buyer B fictional'});
 assert.equal((await list())[0].address.name,'Buyer B fictional');
 await role('a');assert.equal((await list())[0].address.name,addr.name);
 const addr2={...addr,district:'Sylhet',postal:'3100',street:'Sample street 2'};
 const updated=await change('update',id,1,'Demo Travel',addr2);assert.equal(updated.revision,2);
 assert.deepEqual(await change('update',id,1,'Demo Travel',addr2),updated);
 await assert.rejects(()=>change('update',id,1,'Stale update',addr));
 await assert.rejects(()=>change('delete',id,1,null,null));
 for(let i=0;i<4;i++)await change('create',crypto.randomUUID(),0,'Sample '+i,addr);
 assert.equal((await list()).length,5);
 await assert.rejects(()=>change('create',crypto.randomUUID(),0,'More',addr));
 // Explicit use as a normal phase1 checkout: address book creates no orders by itself,
 // server validates the copied address and district fee; deleting saved address never changes the order.
 assert.deepEqual(await rpc('account_orders'),[]);
 const checkout={items:[{id:1,quantity:1,price:501}],delivery_address:(await list()).find(a=>a.id===id).address,payment_method:'cod_preview',simulation_result:null,preview_ack:true,fulfillment_version:1,delivery_fee_quote:120};
 const order=await rpc('account_action',['checkout',JSON.stringify(checkout),crypto.randomUUID()]);
 assert.equal(order.total_due,621);
 await change('delete',id,2,null,null);
 assert.equal((await list()).length,4);
 assert.deepEqual((await rpc('account_orders'))[0].delivery_address,addr2);
 await role('b');assert.equal((await list())[0].address.name,'Buyer B fictional');assert.deepEqual(await rpc('account_orders'),[]);
 await role('seller');await assert.rejects(list);await assert.rejects(()=>change('delete',id,1,null,null));
 const snapshot=await rpc('account_snapshot');
 assert(!('saved_addresses' in snapshot));assert(!JSON.stringify(snapshot.audit).includes(addr.phone));assert(!JSON.stringify(snapshot.audit).includes(addr2.street));
 await db.exec('reset role');
 const priv=(await db.query("select has_table_privilege('authenticated','commerce_lab.saved_addresses','SELECT') readable,has_function_privilege('anon','public.account_saved_addresses()','EXECUTE') public_read,relrowsecurity rls from pg_class where oid='commerce_lab.saved_addresses'::regclass")).rows[0];
 assert.deepEqual(priv,{readable:false,public_read:false,rls:true});
 console.log('PASS phase2 private saved addresses: verified buyer-only CRUD, validation, revision and exact retry, five-address cap, cross-buyer isolation, no seller/direct/anon access, copied checkout fee, preserved historical order and no address audit data.');
}finally{await db.close();}
