-- Bounded, private, structured context. No audio, free text, chat transcript, personal fields or order details.
begin;
create table commerce_lab.ai_shared_context(
 thread_id uuid primary key references commerce_lab.chat_threads(id) on delete cascade,
 product_ids integer[] not null default '{}',
 topic text check(topic in ('product','price','stock','variant','comparison','checkout','delivery','returns','support')),
 enabled boolean not null default true,
 updated_at timestamptz not null default clock_timestamp(),
 check(cardinality(product_ids)<=3)
);
create index ai_shared_context_expiry on commerce_lab.ai_shared_context(updated_at) where enabled;
create table commerce_lab.ai_voice_context_permission(
 call_id uuid primary key references commerce_lab.human_voice_calls(id) on delete cascade,
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 product_ids integer[] not null default '{}',
 expires_at timestamptz not null,
 check(cardinality(product_ids)<=15)
);
create index ai_voice_context_permission_expiry on commerce_lab.ai_voice_context_permission(expires_at);
alter table commerce_lab.ai_shared_context enable row level security;
alter table commerce_lab.ai_voice_context_permission enable row level security;
revoke all on commerce_lab.ai_shared_context,commerce_lab.ai_voice_context_permission from public,anon,authenticated;

-- Every caller validates thread/workspace/identity or an already claimed AI job.
create function commerce_lab.shared_context_ids(w uuid, ids integer[], cap integer) returns integer[]
language sql stable set search_path='' as $$
 select coalesce(array_agg(x.id order by x.ord) ,'{}'::integer[]) from (
 select distinct on (a.id) a.id,a.ord from unnest(coalesce(ids,'{}'::integer[])) with ordinality a(id,ord)
 join commerce_lab.products p on p.workspace=w and p.id=a.id and p.active and p.deleted_at is null
 order by a.id,a.ord
 ) x
 where x.ord<=cap
$$;
create function commerce_lab.shared_context_read(w uuid,t uuid,p_seed boolean default false) returns jsonb
language plpgsql stable set search_path='' as $$
declare c commerce_lab.ai_shared_context%rowtype;ids integer[]:='{}';
begin
 select * into c from commerce_lab.ai_shared_context where thread_id=t;
 if found and not c.enabled then return jsonb_build_object('product_ids','[]'::jsonb,'topic',null);end if;
 if c.updated_at>now()-interval '30 days' then ids:=commerce_lab.shared_context_ids(w,c.product_ids,3);end if;
 -- Previous AI replies contain server-generated public catalog links. Extract only IDs,
 -- never return or send body text. Do not seed when memory has been explicitly disabled.
 if p_seed and c.thread_id is null and cardinality(ids)=0 then
 select coalesce(array_agg(z.id order by z.last_id desc),'{}') into ids from (
  select p.id,max(q.id) last_id from (
   select m.id,m.body from commerce_lab.chat_messages m where m.thread_id=t and m.sender_role='ai'
   and m.sent_at>now()-interval '30 days' and exists(select 1 from commerce_lab.customer_ai_jobs j where j.thread_id=t and j.reply_id=m.id)
   order by m.id desc limit 6
  ) q cross join lateral regexp_matches(q.body,'https://salessathi-commerce-lab[.]imtiazahmedoyon[.]workers[.]dev/[?]product=([1-9][0-9]{0,9})(?![0-9])','g') as mt(v)
  join commerce_lab.products p on p.workspace=w and p.id::text=mt.v[1] and p.active and p.deleted_at is null
  group by p.id order by max(q.id) desc,p.id limit 3
 ) z;
 end if;
 return jsonb_build_object('product_ids',to_jsonb(ids),'topic',case when c.updated_at>now()-interval '30 days' then c.topic else null end);
end $$;
create function commerce_lab.shared_context_write(w uuid,t uuid,ids integer[],p_topic text, p_enable boolean default false) returns jsonb
language plpgsql set search_path='' as $$
declare c commerce_lab.ai_shared_context%rowtype;new_ids integer[];
begin
 if cardinality(coalesce(ids,'{}'))>3 or
 (p_topic is not null and p_topic not in ('product','price','stock','variant','comparison','checkout','delivery','returns','support')) then
 raise exception 'Invalid structured context';end if;
 select * into c from commerce_lab.ai_shared_context where thread_id=t for update;
 -- Persistent context exists only after the buyer opts into the shared voice path.
 if not p_enable and (not found or not c.enabled) then return jsonb_build_object('saved',false);end if;
 new_ids:=commerce_lab.shared_context_ids(w,ids,3);
 if cardinality(new_ids)=0 and p_topic is null and not p_enable then return jsonb_build_object('saved',false);end if;
 insert into commerce_lab.ai_shared_context(thread_id,product_ids,topic,enabled,updated_at)
 values(t,case when cardinality(new_ids)>0 then new_ids when c.updated_at>now()-interval '30 days' then commerce_lab.shared_context_ids(w,c.product_ids,3) else '{}' end,
 coalesce(p_topic,case when c.updated_at>now()-interval '30 days' then c.topic else null end),true,clock_timestamp())
 on conflict(thread_id) do update set product_ids=excluded.product_ids,topic=excluded.topic,enabled=excluded.enabled,updated_at=excluded.updated_at;
 return jsonb_build_object('saved',true);
end $$;
-- Text Worker RPCs use the existing private writer secret and an actual same-thread claimed job.
-- No generic context oracle; no reads from customer snapshots and no caller-supplied customer ID.
create function commerce_lab.shared_text_job(t uuid,m bigint,p_secret text,p_saved bigint default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select th.workspace into w from commerce_lab.customer_ai_jobs j
 join commerce_lab.chat_threads th on th.id=j.thread_id and th.buyer_id=j.buyer_id
 join commerce_lab.account_store s on s.workspace=th.workspace
 join auth.users u on u.id=j.buyer_id and u.email is not null and u.email_confirmed_at is not null
 where j.thread_id=t and j.message_id=m and j.claimed_at>now()-interval '5 minutes'
 and (p_saved is null and j.reply_id is null or p_saved is not null and j.reply_id=p_saved)
 and not exists(select 1 from commerce_lab.account_admins a where a.user_id=j.buyer_id);
 if w is null then raise exception 'AI context unavailable' using errcode='42501';end if;
 return w;
end $$;
create function commerce_lab.market_shared_text_read(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 w:=commerce_lab.shared_text_job(p_thread,p_message,p_secret);
 -- Normal text chat may use the existing opted-in memory, never seed a fresh buyer.
 return commerce_lab.shared_context_read(w,p_thread,false);
end $$;
create function commerce_lab.market_shared_text_save(p_thread uuid,p_message bigint,p_reply bigint,p_ids integer[],p_topic text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if p_reply is null then raise exception 'Saved reply required' using errcode='42501';end if;
 w:=commerce_lab.shared_text_job(p_thread,p_message,p_secret,p_reply);
 perform 1 from commerce_lab.account_store where workspace=w for update;
 return commerce_lab.shared_context_write(w,p_thread,p_ids,p_topic);
end $$;
-- Opt-in is accepted only for the exact buyer-owned, routed AI fallback. Atomic claim
-- delegates to the established human-call RPC so no human call can be consumed.
create function commerce_lab.market_shared_voice_claim(p_call uuid,p_device uuid,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls%rowtype;claim jsonb;c jsonb;ids integer[];
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'AI context unavailable' using errcode='42501';end if;
 claim:=commerce_lab.market_human_call_ai(p_call,p_device,p_secret);
 if not coalesce((claim->>'claimed')::boolean,false) then raise exception 'AI context unavailable' using errcode='42501';end if;
 select * into v from commerce_lab.human_voice_calls where id=p_call and workspace=w and buyer_id=u and caller_device=p_device and phase='ai' and ai_minted and expires_at>clock_timestamp();
 if not found then raise exception 'AI context unavailable' using errcode='42501';end if;
 -- Read before re-enabling: if forgotten, old links must not reappear.
 c:=commerce_lab.shared_context_read(w,v.thread_id,true);
 select coalesce(array_agg(x::integer),'{}') into ids from jsonb_array_elements_text(c->'product_ids') x;
 perform commerce_lab.shared_context_write(w,v.thread_id,ids,c->>'topic',true);
 insert into commerce_lab.ai_voice_context_permission(call_id,thread_id,product_ids,expires_at)
 values(v.id,v.thread_id,ids,v.expires_at);
 return claim||jsonb_build_object('context',c);
end $$;
-- Read-only tool lookup is scoped to the active opted-in call and same buyer/device.
create function commerce_lab.shared_voice_guard(p_call uuid,p_device uuid,p_secret text) returns commerce_lab.human_voice_calls
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls%rowtype;
begin
 -- Voice existing enablement is independent from text AI enabled flag; use same
 -- server-only secret verification as market_human_call_ai.
 if p_secret is null or length(p_secret)<>64 or not exists(select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)) then raise exception 'AI unavailable' using errcode='42501';end if;
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Voice context unavailable' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select calls.* into v from commerce_lab.human_voice_calls calls
 join commerce_lab.ai_voice_context_permission a on a.call_id=calls.id and a.thread_id=calls.thread_id
 where calls.workspace=w and calls.id=p_call and calls.buyer_id=u and calls.caller_device=p_device
 and calls.direction='buyer' and calls.phase='ai' and calls.ai_minted and calls.expires_at>clock_timestamp() and a.expires_at>clock_timestamp()
 and exists(select 1 from commerce_lab.ai_shared_context c where c.thread_id=calls.thread_id and c.enabled);
 if not found then raise exception 'Voice context unavailable' using errcode='42501';end if;
 return v;
end $$;
create function commerce_lab.market_shared_voice_search(p_call uuid,p_device uuid,p_query text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v commerce_lab.human_voice_calls;result jsonb;ids integer[];q text;
begin
 v:=commerce_lab.shared_voice_guard(p_call,p_device,p_secret);
 q:=btrim(p_query);
 if q is null or length(q) not between 1 and 80 or q ~ '[@/:]' then raise exception 'Invalid public product query';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',left(p.title,120),'category',left(p.category,80),'price_bdt',p.price,'stock',p.stock) order by p.id),'[]'::jsonb),
 coalesce(array_agg(p.id order by p.id),'{}') into result,ids from (
 select id,title,category,price,stock from commerce_lab.products
 where workspace=v.workspace and active and deleted_at is null and
 (case when q ~ '^[0-9]+$' then id::text=q else strpos(lower(title),lower(q))>0 or strpos(lower(category),lower(q))>0 end)
 order by id limit 5) p;
 update commerce_lab.ai_voice_context_permission a set product_ids=(
 select coalesce(array_agg(x.id order by x.ord),'{}'::integer[]) from
 (select id,min(ord) ord from unnest(ids||a.product_ids) with ordinality z(id,ord) group by id order by min(ord) limit 15)x
 ) where a.call_id=v.id;
 return result;
end $$;
create function commerce_lab.market_shared_voice_remember(p_call uuid,p_device uuid,p_ids integer[],p_topic text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v commerce_lab.human_voice_calls;allowed integer[];
begin
 v:=commerce_lab.shared_voice_guard(p_call,p_device,p_secret);
 select product_ids into allowed from commerce_lab.ai_voice_context_permission where call_id=v.id;
 if p_ids is null or cardinality(p_ids)>3 or not p_ids <@ allowed then raise exception 'Unverified product';end if;
 return commerce_lab.shared_context_write(v.workspace,v.thread_id,p_ids,p_topic);
end $$;
create function commerce_lab.market_shared_forget() returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;t uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
 if t is not null then
 insert into commerce_lab.ai_shared_context(thread_id,product_ids,topic,enabled)
 values(t,'{}',null,false) on conflict(thread_id) do update set product_ids='{}',topic=null,enabled=false,updated_at=clock_timestamp();
 delete from commerce_lab.ai_voice_context_permission where thread_id=t;
 end if;
 return jsonb_build_object('forgotten',true);
end $$;
create function commerce_lab.market_shared_expire(p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if p_secret is null or length(p_secret)<>64 or not exists(select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)) then raise exception 'AI unavailable' using errcode='42501';end if;
 -- Keep a disabled tombstone so historical messages cannot reseed a forgotten context.
 delete from commerce_lab.ai_shared_context where enabled and updated_at<now()-interval '30 days';
 delete from commerce_lab.ai_voice_context_permission where expires_at<=clock_timestamp();
 return jsonb_build_object('ok',true);
end $$;

create function public.market_shared_text_read(p_thread uuid,p_message bigint,p_secret text) returns jsonb language sql security definer set search_path='' as $$select commerce_lab.market_shared_text_read(p_thread,p_message,p_secret)$$;
create function public.market_shared_text_save(p_thread uuid,p_message bigint,p_reply bigint,p_ids integer[],p_topic text,p_secret text) returns jsonb language sql security definer set search_path='' as $$select commerce_lab.market_shared_text_save(p_thread,p_message,p_reply,p_ids,p_topic,p_secret)$$;
create function public.market_shared_voice_claim(p_call uuid,p_device uuid,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_shared_voice_claim(p_call,p_device,p_secret)$$;
create function public.market_shared_voice_search(p_call uuid,p_device uuid,p_query text,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_shared_voice_search(p_call,p_device,p_query,p_secret)$$;
create function public.market_shared_voice_remember(p_call uuid,p_device uuid,p_ids integer[],p_topic text,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_shared_voice_remember(p_call,p_device,p_ids,p_topic,p_secret)$$;
create function public.market_shared_forget() returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_shared_forget()$$;
create function public.market_shared_expire(p_secret text) returns jsonb language sql security definer set search_path='' as $$select commerce_lab.market_shared_expire(p_secret)$$;
revoke all on function commerce_lab.shared_context_ids(uuid,integer[],integer),commerce_lab.shared_context_read(uuid,uuid,boolean),commerce_lab.shared_context_write(uuid,uuid,integer[],text,boolean),commerce_lab.shared_text_job(uuid,bigint,text,bigint),commerce_lab.shared_voice_guard(uuid,uuid,text) from public,anon,authenticated;
revoke all on function commerce_lab.market_shared_text_read(uuid,bigint,text),commerce_lab.market_shared_text_save(uuid,bigint,bigint,integer[],text,text),commerce_lab.market_shared_voice_claim(uuid,uuid,text),commerce_lab.market_shared_voice_search(uuid,uuid,text,text),commerce_lab.market_shared_voice_remember(uuid,uuid,integer[],text,text),commerce_lab.market_shared_forget(),commerce_lab.market_shared_expire(text) from public,anon,authenticated;
revoke all on function public.market_shared_text_read(uuid,bigint,text),public.market_shared_text_save(uuid,bigint,bigint,integer[],text,text),public.market_shared_voice_claim(uuid,uuid,text),public.market_shared_voice_search(uuid,uuid,text,text),public.market_shared_voice_remember(uuid,uuid,integer[],text,text),public.market_shared_forget(),public.market_shared_expire(text) from public,anon,authenticated;
grant execute on function public.market_shared_text_read(uuid,bigint,text),public.market_shared_text_save(uuid,bigint,bigint,integer[],text,text),public.market_shared_expire(text) to anon;
grant execute on function public.market_shared_voice_claim(uuid,uuid,text),public.market_shared_voice_search(uuid,uuid,text,text),public.market_shared_voice_remember(uuid,uuid,integer[],text,text),public.market_shared_forget(),commerce_lab.market_shared_voice_claim(uuid,uuid,text),commerce_lab.market_shared_voice_search(uuid,uuid,text,text),commerce_lab.market_shared_voice_remember(uuid,uuid,integer[],text,text),commerce_lab.market_shared_forget() to authenticated;
notify pgrst,'reload schema';
commit;
