-- Human-first voice routing. Additive; no recording or transcript.
begin;
create table commerce_lab.human_voice_calls(
 id uuid primary key,
 workspace uuid not null references commerce_lab.workspaces(id),
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 admin_id uuid references auth.users(id) on delete cascade,
 direction text not null check(direction in ('buyer','admin')),
 caller_device uuid not null,
 answer_device uuid,
 phase text not null check(phase in ('ringing','human','ai','ended')),
 created_at timestamptz not null,
 ring_until timestamptz not null,
 expires_at timestamptz not null,
 connected_at timestamptz,
 ended_at timestamptz,
 outcome text check(outcome in ('declined','missed','cancelled','ended','disconnected','timeout','ai_unavailable')),
 offer jsonb, answer jsonb,
 ai_minted boolean not null default false,
 check(ring_until>created_at and expires_at>ring_until),
 check(phase<>'human' or (admin_id is not null and answer_device is not null)),
 check((phase='ended')=(ended_at is not null)),
 check((phase='ended')=(outcome is not null))
);
create index human_voice_workspace_active on commerce_lab.human_voice_calls(workspace,phase,expires_at);
create index human_voice_thread_history on commerce_lab.human_voice_calls(thread_id,ended_at desc);
alter table commerce_lab.human_voice_calls enable row level security;
revoke all on commerce_lab.human_voice_calls from public,anon,authenticated;

-- One locked row (workspace) serializes creation, accept, decline and AI claim.
-- No client-time or client-supplied user identity determines the winner.
create function commerce_lab.human_voice_expire(w uuid) returns void
language sql security invoker set search_path='' as $$
 update commerce_lab.human_voice_calls set phase='ended',ended_at=case when phase='ringing' then ring_until else expires_at end,
 outcome=case when phase='ringing' then 'missed' else 'timeout' end,offer=null,answer=null
 where workspace=w and phase<>'ended' and (expires_at<=clock_timestamp() or (phase='ringing' and direction='admin' and ring_until<=clock_timestamp()));
$$;
create function commerce_lab.human_voice_public(v commerce_lab.human_voice_calls, u uuid, r text, d uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',v.id,'thread_id',v.thread_id,'direction',v.direction,'phase',v.phase,
 'ring_until',v.ring_until,'expires_at',v.expires_at,'server_now',clock_timestamp(),'outcome',v.outcome,
 'mine',case when v.direction=r then v.caller_device=d else v.answer_device=d end,
 'incoming',v.phase='ringing' and v.direction<>r and v.ring_until>clock_timestamp(),
 'offer',case when v.phase='human' and v.direction<>r and v.answer_device=d then v.offer else null end,
 'answer',case when v.phase='human' and v.direction=r and v.caller_device=d then v.answer else null end)
$$;
create function commerce_lab.market_human_call_create(p_id uuid,p_thread uuid,p_device uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;t uuid;b uuid;v commerce_lab.human_voice_calls;ts timestamptz;
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 if p_id is null or p_device is null or r not in ('buyer','admin') then raise exception 'Call unavailable' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 perform commerce_lab.human_voice_expire(w);
 if r='buyer' then
  b:=u;select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
  if t is null then
   if (select count(*) from commerce_lab.chat_threads where workspace=w)>=100 then raise exception 'Conversation capacity reached';end if;
   insert into commerce_lab.chat_threads(workspace,buyer_id,buyer_name) values(w,u,n) returning id into t;
  end if;
  if p_thread is not null and p_thread<>t then raise exception 'Call unavailable' using errcode='42501';end if;
 else
  select id,buyer_id into t,b from commerce_lab.chat_threads where workspace=w and id=p_thread;
  if t is null then raise exception 'Call unavailable' using errcode='42501';end if;
 end if;
 select * into v from commerce_lab.human_voice_calls where id=p_id and workspace=w and thread_id=t and direction=r and caller_device=p_device and (r='buyer' or admin_id=u);
 if found then return commerce_lab.human_voice_public(v,u,r,p_device);end if;
 if exists(select 1 from commerce_lab.human_voice_calls where workspace=w and phase<>'ended' and (buyer_id=b or (r='admin' and admin_id=u))) then raise exception 'Call already active';end if;
 if (select count(*) from commerce_lab.human_voice_calls where workspace=w and created_at>clock_timestamp()-interval '1 minute' and (buyer_id=b or (r='admin' and admin_id=u)))>=3 then raise exception 'Call rate limit reached';end if;
 if (select count(*) from commerce_lab.human_voice_calls where workspace=w)>=5000 then raise exception 'Demo call capacity reached';end if;
 ts:=clock_timestamp();
 insert into commerce_lab.human_voice_calls(id,workspace,thread_id,buyer_id,admin_id,direction,caller_device,phase,created_at,ring_until,expires_at)
 values(p_id,w,t,b,case when r='admin' then u end,r,p_device,'ringing',ts,ts+case when r='buyer' then interval '10 seconds' else interval '30 seconds' end,ts+case when r='buyer' then interval '45 seconds' else interval '35 seconds' end) returning * into v;
 return commerce_lab.human_voice_public(v,u,r,p_device);
end $$;
create function commerce_lab.market_human_call_poll(p_id uuid,p_device uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_device is null then raise exception 'Call unavailable' using errcode='42501';end if;
 -- Do not lock the workspace on every idle poll; expiry is computed in active requests.
 if p_id is null then
  select * into v from commerce_lab.human_voice_calls where workspace=w and phase='ringing' and ring_until>clock_timestamp() and direction<>r
  and ((r='buyer' and buyer_id=u) or (r='admin' and direction='buyer')) order by created_at limit 1;
 else
  select * into v from commerce_lab.human_voice_calls where workspace=w and id=p_id and
  ((r='buyer' and buyer_id=u) or (r='admin' and (admin_id=u or (admin_id is null and direction='buyer' and phase='ringing'))));
 end if;
 if not found then return null;end if;
 if v.phase<>'ended' and (v.expires_at<=clock_timestamp() or (v.phase='ringing' and v.direction='admin' and v.ring_until<=clock_timestamp())) then
  perform 1 from commerce_lab.account_store where workspace=w for update;
  perform commerce_lab.human_voice_expire(w);select * into v from commerce_lab.human_voice_calls where id=v.id;
 end if;
 return commerce_lab.human_voice_public(v,u,r,p_device);
end $$;
create function commerce_lab.market_human_call_action(p_id uuid,p_device uuid,p_action text,p_description jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls;ts timestamptz;mine boolean;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_device is null then raise exception 'Call unavailable' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 perform commerce_lab.human_voice_expire(w);
 select * into v from commerce_lab.human_voice_calls where id=p_id and workspace=w and
 ((r='buyer' and buyer_id=u) or (r='admin' and (admin_id=u or (admin_id is null and direction='buyer' and phase='ringing')))) for update;
 if not found then raise exception 'Call unavailable' using errcode='42501';end if;
 ts:=clock_timestamp();
 mine:=case when v.direction=r then v.caller_device=p_device else coalesce(v.answer_device=p_device,false) end;
 if p_action='accept' then
  if v.phase='human' and mine then return commerce_lab.human_voice_public(v,u,r,p_device);end if;
  if v.phase<>'ringing' or v.direction=r or ts>=v.ring_until then raise exception 'Call no longer ringing';end if;
  if r='admin' and exists(select 1 from commerce_lab.human_voice_calls where workspace=w and admin_id=u and id<>v.id and phase='human') then raise exception 'Agent already in call';end if;
  update commerce_lab.human_voice_calls set phase='human',answer_device=p_device,admin_id=case when r='admin' then u else admin_id end,expires_at=ts+interval '5 minutes' where id=v.id returning * into v;
 elsif p_action='fallback' then
  if r<>'buyer' or v.direction<>'buyer' or not mine then raise exception 'Call unavailable' using errcode='42501';end if;
  if v.phase='ringing' and ts>=v.ring_until then
   update commerce_lab.human_voice_calls set phase='ai',expires_at=ts+interval '5 minutes' where id=v.id returning * into v;
  elsif v.phase<>'ai' then raise exception 'AI cannot claim this call';end if;
 elsif p_action='decline' then
  if v.phase<>'ringing' or v.direction=r or ts>=v.ring_until then raise exception 'Call no longer ringing';end if;
  -- A seller declining leaves the remaining wait to AI; a buyer declining ends the call.
  if r='buyer' then update commerce_lab.human_voice_calls set phase='ended',ended_at=ts,outcome='declined' where id=v.id returning * into v;end if;
 elsif p_action in ('offer','answer') then
  if v.phase<>'human' or not mine or (p_action='offer')<>(v.direction=r) then raise exception 'Call unavailable' using errcode='42501';end if;
  if p_description is null or jsonb_typeof(p_description)<>'object' or p_description->>'type' is distinct from p_action or coalesce(length(p_description->>'sdp'),0) not between 1 and 32000 or p_description-array['type','sdp']<>'{}'::jsonb then raise exception 'Invalid session description';end if;
  if p_action='offer' then
   if v.offer is not null and v.offer<>p_description then raise exception 'Offer already set';end if;
   update commerce_lab.human_voice_calls set offer=p_description where id=v.id returning * into v;
  else
   if v.offer is null or (v.answer is not null and v.answer<>p_description) then raise exception 'Invalid answer';end if;
   update commerce_lab.human_voice_calls set answer=p_description where id=v.id returning * into v;
  end if;
 elsif p_action='connected' then
  if v.phase<>'human' or not mine or v.answer is null then raise exception 'Call unavailable' using errcode='42501';end if;
  update commerce_lab.human_voice_calls set connected_at=coalesce(connected_at,ts) where id=v.id returning * into v;
 elsif p_action in ('end','disconnect','ai_unavailable') then
  if not mine then raise exception 'Call unavailable' using errcode='42501';end if;
  if v.phase<>'ended' then
   update commerce_lab.human_voice_calls set phase='ended',ended_at=ts,outcome=case when p_action='ai_unavailable' then 'ai_unavailable' when phase='ringing' then 'cancelled' when p_action='disconnect' then 'disconnected' else 'ended' end,offer=null,answer=null where id=v.id returning * into v;
  end if;
 else raise exception 'Unknown call action';end if;
 return commerce_lab.human_voice_public(v,u,r,p_device);
end $$;
-- Only the Worker may consume a claimed AI route; no human-accepted route can mint.
create function commerce_lab.market_human_call_ai(p_id uuid,p_device uuid,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls;
begin
 if p_secret is null or length(p_secret)<>64 or not exists(select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)) then raise exception 'AI unavailable' using errcode='42501';end if;
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select * into v from commerce_lab.human_voice_calls where id=p_id and workspace=w and buyer_id=u and caller_device=p_device and direction='buyer' and phase='ai' and not ai_minted and expires_at>clock_timestamp() for update;
 if not found or r<>'buyer' then raise exception 'AI unavailable' using errcode='42501';end if;
 update commerce_lab.human_voice_calls set ai_minted=true where id=v.id;
 return jsonb_build_object('claimed',true,'instructions',commerce_lab.ai_instructions_read(w)->'customer');
end $$;
create function commerce_lab.market_human_call_history(p_thread uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;t uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 select id into t from commerce_lab.chat_threads where workspace=w and (id=p_thread or (p_thread is null and r='buyer' and buyer_id=u)) and (r='admin' or buyer_id=u);
 if t is null then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by sent_at,id) from (
 select id,coalesce(ended_at,case when phase='ringing' and direction='admin' then ring_until else expires_at end) sent_at,
 case when connected_at is null or ended_at is null or outcome='timeout' then null else least(300,greatest(0,floor(extract(epoch from ended_at-connected_at))::int)) end duration_seconds,
 coalesce(outcome,case when phase='ringing' then 'missed' else 'timeout' end) outcome,direction,case when ai_minted then 'ai' else 'human' end kind
 from commerce_lab.human_voice_calls where thread_id=t and workspace=w and not exists(select 1 from commerce_lab.voice_call_records ar where ar.id=human_voice_calls.id and ar.connected_at is not null) and
 (phase='ended' or expires_at<=now() or (phase='ringing' and direction='admin' and ring_until<=now()))
 order by sent_at desc limit 100)q),'[]'::jsonb);
end $$;
create function public.market_human_call_create(p_id uuid, p_thread uuid, p_device uuid) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_human_call_create(p_id,p_thread,p_device)$$;
revoke all on function public.market_human_call_create(uuid,uuid,uuid), commerce_lab.market_human_call_create(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.market_human_call_create(uuid,uuid,uuid), commerce_lab.market_human_call_create(uuid,uuid,uuid) to authenticated;
create function public.market_human_call_poll(p_id uuid, p_device uuid) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_human_call_poll(p_id,p_device)$$;
revoke all on function public.market_human_call_poll(uuid,uuid), commerce_lab.market_human_call_poll(uuid,uuid) from public,anon,authenticated;
grant execute on function public.market_human_call_poll(uuid,uuid), commerce_lab.market_human_call_poll(uuid,uuid) to authenticated;
create function public.market_human_call_action(p_id uuid, p_device uuid, p_action text, p_description jsonb) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_human_call_action(p_id,p_device,p_action,p_description)$$;
revoke all on function public.market_human_call_action(uuid,uuid,text,jsonb), commerce_lab.market_human_call_action(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.market_human_call_action(uuid,uuid,text,jsonb), commerce_lab.market_human_call_action(uuid,uuid,text,jsonb) to authenticated;
create function public.market_human_call_ai(p_id uuid, p_device uuid, p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_human_call_ai(p_id,p_device,p_secret)$$;
revoke all on function public.market_human_call_ai(uuid,uuid,text), commerce_lab.market_human_call_ai(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.market_human_call_ai(uuid,uuid,text), commerce_lab.market_human_call_ai(uuid,uuid,text) to authenticated;
create function public.market_human_call_history(p_thread uuid) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_human_call_history(p_thread)$$;
revoke all on function public.market_human_call_history(uuid), commerce_lab.market_human_call_history(uuid) from public,anon,authenticated;
grant execute on function public.market_human_call_history(uuid), commerce_lab.market_human_call_history(uuid) to authenticated;
revoke all on function commerce_lab.human_voice_expire(uuid),commerce_lab.human_voice_public(commerce_lab.human_voice_calls,uuid,text,uuid) from public,anon,authenticated;
-- Existing Worker minute schedule purges transient WebRTC descriptions at expiry
-- even when both browsers have disappeared. Authorization uses the existing writer secret.
create function commerce_lab.market_human_call_expire(p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if p_secret is null or length(p_secret)<>64 or not exists(
  select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)
 ) then raise exception 'Call expiry unavailable' using errcode='42501';end if;
 for w in select distinct workspace from commerce_lab.human_voice_calls where phase<>'ended' and
  (expires_at<=clock_timestamp() or (phase='ringing' and direction='admin' and ring_until<=clock_timestamp()))
 loop
  perform 1 from commerce_lab.account_store where workspace=w for update;
  perform commerce_lab.human_voice_expire(w);
 end loop;
 return jsonb_build_object('ok',true);
end $$;
create function public.market_human_call_expire(p_secret text) returns jsonb
-- Scheduled service has no verified user session. Fixed operation, guarded by the
-- existing server-only writer secret; no schema access or table permissions to anon.
language sql security definer set search_path='' as $$select commerce_lab.market_human_call_expire(p_secret)$$;
revoke all on function commerce_lab.market_human_call_expire(text),public.market_human_call_expire(text) from public,anon,authenticated;
grant execute on function public.market_human_call_expire(text) to anon;
notify pgrst,'reload schema';
commit;
