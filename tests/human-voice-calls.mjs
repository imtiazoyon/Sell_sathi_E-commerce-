import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
const load=async p=>db.exec(fs.readFileSync(new URL('../backend/'+p+'.sql',import.meta.url),'utf8'));
await load('schema');await load('public_catalog');
await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
for(const p of ['account_auth','account_chat','customer_ai_chat','controller_ai_instructions','voice_call_records','human_voice_calls'])await load(p);
const buyer=crypto.randomUUID(),other=crypto.randomUUID(),admin=crypto.randomUUID(),admin2=crypto.randomUUID(),bdev=crypto.randomUUID(),adev=crypto.randomUUID(),adev2=crypto.randomUUID(),id=crypto.randomUUID(),id2=crypto.randomUUID();
for(const [i,u] of [buyer,other,admin,admin2].entries())await db.query("insert into auth.users values($1,$2,now(),'{}')",[u,'test'+i+'@example.invalid']);
for(const u of [admin,admin2])await db.query('insert into commerce_lab.account_admins values($1)',[u]);
const secret=(await db.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
async function rpc(name,args,u){
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u||'']);await db.exec('set role '+(u?'authenticated':'anon'));
 try{return (await db.query('select public.market_human_call_'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') v',args)).rows[0].v}finally{await db.exec('reset role')}
}
const act=(id,d,a,u,desc=null)=>rpc('action',[id,d,a,desc],u);
const poll=(id,d,u)=>rpc('poll',[id,d],u);
try{
 let v=await rpc('create',[id,null,bdev],buyer);const thread=v.thread_id;assert.equal(v.phase,'ringing');
 assert.equal((Date.parse(v.ring_until)-Date.parse(v.server_now))<=10000,true);
 assert.equal(await poll(id,bdev,other),null);assert.equal(await poll(null,bdev,other),null);
 assert.equal((await poll(null,adev,admin)).incoming,true);
 await assert.rejects(()=>act(id,bdev,'fallback',buyer),/AI cannot claim/);
 await assert.rejects(()=>rpc('ai',[id,bdev,secret],buyer),/AI unavailable/);
 v=await act(id,adev,'accept',admin);assert.equal(v.phase,'human');
 await assert.rejects(()=>act(id,adev2,'accept',admin2),/Call unavailable/);
 await assert.rejects(()=>act(id,bdev,'fallback',buyer),/AI cannot claim/);
 await assert.rejects(()=>rpc('ai',[id,bdev,secret],buyer),/AI unavailable/);
 let offer={type:'offer',sdp:'synthetic sdp'},answer={type:'answer',sdp:'synthetic answer'};
 await act(id,bdev,'offer',buyer,offer);
 assert.deepEqual((await poll(id,adev,admin)).offer,offer);assert.equal((await poll(id,adev2,admin)).offer,null);
 await assert.rejects(()=>act(id,adev2,'answer',admin,answer),/Call unavailable/);
 await act(id,adev,'answer',admin,answer);
 assert.deepEqual((await poll(id,bdev,buyer)).answer,answer);
 await act(id,bdev,'connected',buyer);
 await act(id,adev,'end',admin);
 let history=await rpc('history',[thread],buyer);assert.equal(history.length,1);assert.equal(history[0].kind,'human');assert.equal((await rpc('history',[thread],other)).length,0);
 assert.deepEqual(await rpc('history',[thread],admin),history);
 assert.equal((await db.query('select offer,answer from commerce_lab.human_voice_calls where id=$1',[id])).rows[0].offer,null);
 // Expire ringing without sleeping; verify single AI claim and settings.
 await rpc('create',[id2,null,bdev],buyer);
 await db.query("update commerce_lab.human_voice_calls set created_at=clock_timestamp()-interval '11 seconds',ring_until=clock_timestamp()-interval '1 second' where id=$1",[id2]);
 await assert.rejects(()=>act(id2,adev,'accept',admin),/Call no longer ringing/);
 await act(id2,bdev,'fallback',buyer);
 assert.equal((await rpc('ai',[id2,bdev,secret],buyer)).claimed,true);
 await assert.rejects(()=>rpc('ai',[id2,bdev,secret],buyer),/AI unavailable/);
 await act(id2,bdev,'end',buyer);
 // Admin initiates the reverse call; only target buyer can pick up.
 const id3=crypto.randomUUID();
 await rpc('create',[id3,thread,adev],admin);
 assert.equal((await poll(null,bdev,buyer)).id,id3);assert.equal(await poll(null,bdev,other),null);
 await assert.rejects(()=>act(id3,bdev,'accept',other),/Call unavailable/);
 await act(id3,bdev,'decline',buyer);
 assert.equal((await poll(id3,adev,admin)).outcome,'declined');
 assert.equal((await db.query('select count(*)::int n from commerce_lab.chat_messages')).rows[0].n,0);
 // An abandoned human call clears its transient SDP via the scheduled secret-only expiry.
 const abandoned=crypto.randomUUID();const newBuyer=crypto.randomUUID(),newDevice=crypto.randomUUID();
 await db.query("insert into auth.users values($1,'new@example.invalid',now(),'{}')",[newBuyer]);
 await rpc('create',[abandoned,null,newDevice],newBuyer);await act(abandoned,adev,'accept',admin);
 await act(abandoned,newDevice,'offer',newBuyer,{type:'offer',sdp:'synthetic ephemeral'});
 await db.query("update commerce_lab.human_voice_calls set created_at=clock_timestamp()-interval '400 seconds',ring_until=clock_timestamp()-interval '390 seconds',expires_at=clock_timestamp()-interval '1 second' where id=$1",[abandoned]);
 await assert.rejects(()=>rpc('expire',['a'.repeat(64)],null),/Call expiry unavailable/);
 assert.equal((await rpc('expire',[secret],null)).ok,true);
 const cleaned=(await db.query("select phase,offer,answer from commerce_lab.human_voice_calls where id=$1",[abandoned])).rows[0];assert.deepEqual(cleaned,{phase:'ended',offer:null,answer:null});
 await db.exec('set role authenticated');await assert.rejects(()=>db.query('select * from commerce_lab.human_voice_calls'));await db.exec('reset role');
 console.log('PASS human first, exclusive pickup, 10-second AI claim, reverse calling, privacy, metadata and no AI text messages.');
} finally{await db.close();}
