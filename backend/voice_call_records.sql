-- Additive migration: separate call metadata, never text messages, recordings or transcripts.
begin;
create table commerce_lab.voice_call_records(
 id uuid primary key,
 workspace uuid not null references commerce_lab.workspaces(id),
 actor_id uuid not null references auth.users(id) on delete cascade,
 actor_role text not null check(actor_role in ('buyer','admin')),
 thread_id uuid references commerce_lab.chat_threads(id) on delete cascade,
 issued_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 connected_at timestamptz,
 ended_at timestamptz,
 outcome text check(outcome in ('ai_ended','user_ended','timeout','disconnected')),
 check(expires_at>issued_at and expires_at<=issued_at+interval '5 minutes'),
 check(connected_at is null or (connected_at>=issued_at and connected_at<=expires_at)),
 check(ended_at is null or (connected_at is not null and ended_at>=connected_at and ended_at<=expires_at)),
 check((ended_at is null)=(outcome is null)),
 check(actor_role='buyer' or thread_id is null)
);
create index voice_call_by_thread on commerce_lab.voice_call_records(thread_id,ended_at desc);
create index voice_call_by_actor on commerce_lab.voice_call_records(workspace,actor_id,issued_at desc);
alter table commerce_lab.voice_call_records enable row level security;
revoke all on commerce_lab.voice_call_records from public,anon,authenticated;

-- A voice record may be issued only by the Worker which minted a one-use token.
-- Verify the existing writer secret without depending on the text AI on/off switch.
create function commerce_lab.market_voice_call_issue(p_call uuid,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;ts timestamptz:=clock_timestamp();
begin
 if p_secret is null or length(p_secret)<>64 or not exists(
  select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)
 ) then raise exception 'Voice record unavailable' using errcode='42501';end if;
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_call is null or r not in ('buyer','admin') then raise exception 'Voice record unavailable' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 if (select count(*) from commerce_lab.voice_call_records where workspace=w)>=5000 then raise exception 'Demo call history capacity reached';end if;
 insert into commerce_lab.voice_call_records(id,workspace,actor_id,actor_role,issued_at,expires_at)
 values(p_call,w,u,r,ts,ts+interval '5 minutes');
 return jsonb_build_object('id',p_call);
end $$;

-- The caller reports provider readiness. Server timestamps, not browser duration, are used.
create function commerce_lab.market_voice_call_start(p_call uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;t uuid;v commerce_lab.voice_call_records%rowtype;ts timestamptz:=clock_timestamp();
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select * into v from commerce_lab.voice_call_records where id=p_call and workspace=w and actor_id=u and actor_role=r for update;
 if not found then raise exception 'Call unavailable' using errcode='42501';end if;
 if v.connected_at is not null then return jsonb_build_object('id',v.id,'thread_id',v.thread_id);end if;
 if ts>least(v.expires_at,v.issued_at+interval '60 seconds') then raise exception 'Call expired';end if;
 if r='buyer' then
  select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
  if t is null then
   if (select count(*) from commerce_lab.chat_threads where workspace=w)>=100 then raise exception 'Demo conversation capacity reached';end if;
   insert into commerce_lab.chat_threads(workspace,buyer_id,buyer_name) values(w,u,n) returning id into t;
  end if;
 end if;
 update commerce_lab.voice_call_records set connected_at=ts,thread_id=t where id=v.id;
 return jsonb_build_object('id',v.id,'thread_id',t);
end $$;

create function commerce_lab.market_voice_call_end(p_call uuid,p_outcome text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.voice_call_records%rowtype;ts timestamptz;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_outcome is null or p_outcome not in ('ai_ended','user_ended','timeout','disconnected') then raise exception 'Invalid call result';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select * into v from commerce_lab.voice_call_records where id=p_call and workspace=w and actor_id=u and actor_role=r for update;
 if not found or v.connected_at is null then raise exception 'Call unavailable' using errcode='42501';end if;
 if v.ended_at is null then
  ts:=least(clock_timestamp(),v.expires_at);
  update commerce_lab.voice_call_records set ended_at=greatest(ts,v.connected_at),outcome=case when ts=v.expires_at then 'timeout' else p_outcome end where id=v.id returning * into v;
  if v.thread_id is not null then
   update commerce_lab.chat_threads set last_message_at=greatest(last_message_at,v.ended_at) where id=v.thread_id and workspace=w and buyer_id=u;
  end if;
 end if;
 return jsonb_build_object('id',v.id,'sent_at',v.ended_at,'duration_seconds',least(300,greatest(0,floor(extract(epoch from v.ended_at-v.connected_at))::int)),'outcome',v.outcome);
end $$;

-- Buyer sees only their own thread; verified admin sees the selected Market conversation.
-- If the connection vanished without a reported end, show duration unknown (not five minutes).
create function commerce_lab.market_voice_call_records(p_thread uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;t uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_thread is null then
  if r<>'buyer' then return '[]'::jsonb;end if;
  select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
 else
  select id into t from commerce_lab.chat_threads where id=p_thread and workspace=w and (r='admin' or buyer_id=u);
  if not found then raise exception 'Conversation unavailable' using errcode='42501';end if;
 end if;
 if t is null then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.sent_at,q.id) from (
  select v.id,coalesce(v.ended_at,v.expires_at) sent_at,
   case when v.ended_at is null then null else least(300,greatest(0,floor(extract(epoch from v.ended_at-v.connected_at))::int)) end duration_seconds,
   coalesce(v.outcome,'connection_lost') outcome
  from commerce_lab.voice_call_records v where v.workspace=w and v.thread_id=t and v.connected_at is not null
  and (v.ended_at is not null or v.expires_at<=now())
  order by coalesce(v.ended_at,v.expires_at) desc,v.id limit 100
 )q),'[]'::jsonb);
end $$;

create function public.market_voice_call_issue(p_call uuid,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_voice_call_issue(p_call,p_secret)$$;
create function public.market_voice_call_start(p_call uuid) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_voice_call_start(p_call)$$;
create function public.market_voice_call_end(p_call uuid,p_outcome text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_voice_call_end(p_call,p_outcome)$$;
create function public.market_voice_call_records(p_thread uuid) returns jsonb language sql stable security invoker set search_path='' as $$select commerce_lab.market_voice_call_records(p_thread)$$;
revoke all on function commerce_lab.market_voice_call_issue(uuid,text),commerce_lab.market_voice_call_start(uuid),commerce_lab.market_voice_call_end(uuid,text),commerce_lab.market_voice_call_records(uuid),public.market_voice_call_issue(uuid,text),public.market_voice_call_start(uuid),public.market_voice_call_end(uuid,text),public.market_voice_call_records(uuid) from public,anon,authenticated;
grant execute on function commerce_lab.market_voice_call_issue(uuid,text),commerce_lab.market_voice_call_start(uuid),commerce_lab.market_voice_call_end(uuid,text),commerce_lab.market_voice_call_records(uuid),public.market_voice_call_issue(uuid,text),public.market_voice_call_start(uuid),public.market_voice_call_end(uuid,text),public.market_voice_call_records(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
