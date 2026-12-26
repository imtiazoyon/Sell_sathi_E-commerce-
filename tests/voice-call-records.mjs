import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
await db.exec(read('backend/schema.sql'));await db.exec(read('backend/public_catalog.sql'));
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await db.exec(read('backend/account_auth.sql'));await db.exec(read('backend/account_chat.sql'));await db.exec(read('backend/customer_ai_chat.sql'));await db.exec(read('backend/voice_call_records.sql'));
const secret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
const buyer=crypto.randomUUID(),other=crypto.randomUUID(),admin=crypto.randomUUID(),unverified=crypto.randomUUID();
for(const [id,email,verified] of [[buyer,'a@example.invalid',true],[other,'b@example.invalid',true],[admin,'admin@example.invalid',true],[unverified,'u@example.invalid',false]])await db.query("insert into auth.users values($1,$2,case when $3::boolean then now() else null end,'{}')",[id,email,verified]);
await db.query('insert into commerce_lab.account_admins values($1)',[admin]);
async function rpc(name,args,id){
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
 try{return (await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') v',args)).rows[0].v}finally{await db.exec('reset role')}
}
try{
 const call=crypto.randomUUID(),otherCall=crypto.randomUUID(),adminCall=crypto.randomUUID(),failedCall=crypto.randomUUID();
 await assert.rejects(()=>rpc('market_voice_call_issue',[call,'f'.repeat(64)],buyer),/Voice record unavailable/);
 await assert.rejects(()=>rpc('market_voice_call_issue',[call,secret],unverified),/Verify your email/);
 await assert.rejects(()=>rpc('market_voice_call_records',[null],null));
 await rpc('market_voice_call_issue',[call,secret],buyer);
 assert.deepEqual(await rpc('market_voice_call_records',[null],buyer),[]);
 await assert.rejects(()=>rpc('market_voice_call_start',[call],other),/Call unavailable/);
 const start=await rpc('market_voice_call_start',[call],buyer);assert(start.thread_id);assert.equal((await rpc('market_voice_call_start',[call],buyer)).thread_id,start.thread_id);
 await assert.rejects(()=>rpc('market_voice_call_records',[start.thread_id],other),/Conversation unavailable/);
 await assert.rejects(()=>rpc('market_voice_call_end',[call,'ai_ended'],other),/Call unavailable/);
 await assert.rejects(()=>rpc('market_voice_call_end',[call,'faked'],buyer),/Invalid call result/);
 // Simulated clock progression, metadata only; server derives duration.
 await db.query("update commerce_lab.voice_call_records set issued_at=statement_timestamp()-interval '43 seconds', expires_at=statement_timestamp()+interval '257 seconds',connected_at=statement_timestamp()-interval '40 seconds' where id=$1",[call]);
 const end=await rpc('market_voice_call_end',[call,'ai_ended'],buyer);assert(end.duration_seconds>=39&&end.duration_seconds<=42);assert.equal(end.outcome,'ai_ended');
 assert.deepEqual(await rpc('market_voice_call_end',[call,'user_ended'],buyer),end);
 const buyerRows=await rpc('market_voice_call_records',[null],buyer);const adminRows=await rpc('market_voice_call_records',[start.thread_id],admin);assert.deepEqual(buyerRows,adminRows);assert.equal(buyerRows.length,1);
 assert.deepEqual(Object.keys(buyerRows[0]).sort(),['duration_seconds','id','outcome','sent_at']);
 await rpc('market_voice_call_issue',[otherCall,secret],other);await rpc('market_voice_call_start',[otherCall],other);await rpc('market_voice_call_end',[otherCall,'user_ended'],other);
 assert.equal((await rpc('market_voice_call_records',[null],buyer)).length,1);assert.equal((await rpc('market_voice_call_records',[null],other)).length,1);
 await rpc('market_voice_call_issue',[adminCall,secret],admin);const a=await rpc('market_voice_call_start',[adminCall],admin);assert.equal(a.thread_id,null);await rpc('market_voice_call_end',[adminCall,'user_ended'],admin);assert.equal((await rpc('market_voice_call_records',[start.thread_id],admin)).length,1);
 await rpc('market_voice_call_issue',[failedCall,secret],buyer);await assert.rejects(()=>rpc('market_voice_call_end',[failedCall,'disconnected'],buyer),/Call unavailable/);
 const lost=crypto.randomUUID();await rpc('market_voice_call_issue',[lost,secret],buyer);await rpc('market_voice_call_start',[lost],buyer);
 await db.query("update commerce_lab.voice_call_records set issued_at=statement_timestamp()-interval '310 seconds', expires_at=statement_timestamp()-interval '10 seconds',connected_at=statement_timestamp()-interval '305 seconds' where id=$1",[lost]);
 const l=(await rpc('market_voice_call_records',[null],buyer)).find(x=>x.id===lost);assert.equal(l.outcome,'connection_lost');assert.equal(l.duration_seconds,null);
 assert.equal((await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n,0);
 assert.equal((await db.query('select count(*)::int n from commerce_lab.customer_ai_jobs')).rows[0].n,0);
 await db.exec('set role authenticated');await assert.rejects(()=>db.query('select * from commerce_lab.voice_call_records'));await db.exec('reset role');
 console.log('PASS call metadata issuance, verified roles, server duration, idempotent end, account/thread isolation, admin demo not attached, abandoned/unknown duration, no text/AI job and no direct access.');
}finally{await db.close();}
