import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite(),read=p=>fs.readFileSync(new URL('../backend/'+p+'.sql',import.meta.url),'utf8');
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
 for(const f of ['schema','public_catalog'])await db.exec(read(f));
 await db.exec("insert into commerce_lab.templates select n,'Product '||n,'lab',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");
 for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_engagement','phase2_addresses','phase2_coupons','chat_order_drafts','controller_agent_order_guard','controller_ai_instructions','controller_inbox','controller_notifications','controller_staff','controller_finance','controller_bulk_catalog','controller_ai_usage'])await db.exec(read(f));
 const secret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
 const users={owner:crypto.randomUUID(),buyer:crypto.randomUUID(),unverified:crypto.randomUUID(),staff:crypto.randomUUID()};
 for(const [k,id] of Object.entries(users))await db.query("insert into auth.users values($1,$2,$3,$4)",[id,k+'@example.invalid',k==='unverified'?null:new Date().toISOString(),JSON.stringify({name:'Sample '+k,role:'admin'})]);
 for(const k of ['owner','unverified'])await db.query('insert into commerce_lab.account_admins values($1)',[users[k]]);
 const set=async k=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[k?users[k]:'']);await db.exec('set role '+(k?'authenticated':'anon'))};
 const rpc=async(n,p=[]) => (await db.query('select public.'+n+'('+p.map((_,i)=>'$'+(i+1)).join(',')+') as v',p)).rows[0].v;
 const report=(d=7)=>rpc('controller_ai_usage_report',[d]),record=(s,mode,outcome,calls,ret,ms,proposal=false,draft=false)=>rpc('controller_ai_usage_record',[s,mode,outcome,calls,ret,ms,proposal,draft]);
 await set('owner');const empty=await report();assert.deepEqual(empty.rows,[]);assert.equal(empty.first_recorded_at,null);assert.equal(empty.last_recorded_at,null);await assert.rejects(()=>report(1000));
 await assert.rejects(()=>record(secret,'owner','succeeded',1,1,5));
 await assert.rejects(()=>db.query('select * from commerce_lab.controller_ai_usage_day'));
 await set('buyer');await assert.rejects(report);await assert.rejects(()=>record(secret,'owner','succeeded',1,1,5));await set('staff');await assert.rejects(report);await set('unverified');await assert.rejects(report);
 await set();await assert.rejects(report);await assert.rejects(()=>record('b'.repeat(64),'owner','succeeded',1,1,5));
 for(const args of [['invalid','succeeded',1,1,5],['owner','invalid',1,1,5],['owner','succeeded',4,4,5],['owner','succeeded',1,2,5],['owner','succeeded',1,1,600001],['owner','not_saved',1,1,5],['owner','failed',1,0,5,true,false],['customer_scheduled','succeeded',1,1,10,true,false],['owner','succeeded',1,1,10,false,true],['customer_immediate','not_saved',1,1,10,false,true]])await assert.rejects(()=>record(secret,...args));
 await record(secret,'owner','succeeded',3,3,3000,true,false);
 await record(secret,'owner','failed',2,1,1000);
 await record(secret,'customer_immediate','not_saved',1,1,2000);
 await record(secret,'customer_scheduled','succeeded',0,0,10,false,true);
 await set('owner'); const populated=await report(),rows=Object.fromEntries(populated.rows.map(x=>[x.mode,x]));
 assert.equal(rows.owner.requests,2);assert.equal(rows.owner.provider_calls,5);assert.equal(rows.owner.provider_returned,4);assert.equal(rows.owner.failed,1);assert.equal(rows.owner.proposals,1);assert.equal(rows.owner.total_elapsed_ms,4000);assert.equal(rows.customer_immediate.not_saved,1);assert.equal(rows.customer_scheduled.without_model,1);assert.equal(rows.customer_scheduled.drafts,1);
 assert.equal(populated.utc_today.requests,4);assert.equal(populated.utc_today.provider_calls,6);
 // Date buckets near the local/UTC boundary. Seed only synthetic old rows directly as test fixture.
 await db.exec("reset role; insert into commerce_lab.controller_ai_usage_day(workspace,day_dhaka,day_utc,mode,requests,succeeded,not_saved,failed,without_model,provider_calls,provider_returned,proposals,drafts,total_elapsed_ms) select workspace,(now() at time zone 'Asia/Dhaka')::date-8,(now() at time zone 'Asia/Dhaka')::date-9,'owner',1,1,0,0,0,1,1,0,0,15 from commerce_lab.account_store;");
 await set('owner');assert.equal((await report(7)).rows.length,3);assert.equal((await report(30)).rows.length,4);
 assert(!JSON.stringify(populated).includes(secret));assert(!JSON.stringify(populated).includes('@example.invalid'));
 await db.exec('reset role');
 const rls=(await db.query("select relrowsecurity,has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE') anon,has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') auth from pg_class where oid='commerce_lab.controller_ai_usage_day'::regclass")).rows[0];
 assert.deepEqual(rls,{relrowsecurity:true,anon:false,auth:false});
 console.log('PASS AI usage SQL: private aggregate only; secret writer & verified admin read; invalid modes/counters/limits denied; no data before first record; daily mode counts, UTC vs Dhaka and 7/30 range; no PII.');
}finally{await db.close();}
