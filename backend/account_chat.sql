-- SalesSathi Market first-party text support inbox. Separate from Meta and legacy demos.
create table commerce_lab.chat_threads(
 id uuid primary key default gen_random_uuid(),
 workspace uuid not null references commerce_lab.workspaces(id),
 buyer_id uuid not null references auth.users(id) on delete cascade,
 buyer_name text not null check(char_length(buyer_name) between 1 and 100),
 created_at timestamptz not null default now(),
 last_message_at timestamptz not null default now(),
 unique(workspace,buyer_id)
);
create table commerce_lab.chat_messages(
 id bigint generated always as identity primary key,
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 sender_id uuid not null,
 sender_role text not null check(sender_role in ('buyer','admin')),
 client_key uuid not null,
 body text not null check(char_length(body) between 1 and 2000),
 sent_at timestamptz not null default now(),
 unique(sender_id,client_key)
);
create index chat_thread_recent on commerce_lab.chat_threads(workspace,last_message_at desc,id);
create index chat_message_history on commerce_lab.chat_messages(thread_id,id desc);
create index chat_sender_rate on commerce_lab.chat_messages(sender_id,sent_at desc);
alter table commerce_lab.chat_threads enable row level security;
alter table commerce_lab.chat_messages enable row level security;
revoke all on commerce_lab.chat_threads,commerce_lab.chat_messages from public,anon,authenticated;
revoke all on sequence commerce_lab.chat_messages_id_seq from public,anon,authenticated;
-- All three entrypoints independently establish the authenticated role and verified email.
create function commerce_lab.market_chat_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 return coalesce((
  select jsonb_agg(jsonb_build_object('id',t.id,'buyer_name',t.buyer_name,
     'last_message_at',t.last_message_at,'preview',m.preview,'last_role',m.sender_role) order by t.last_message_at desc,t.id)
  from commerce_lab.chat_threads t
  left join lateral(select left(x.body,120) as preview,x.sender_role from commerce_lab.chat_messages x where x.thread_id=t.id order by x.id desc limit 1)m on true
  where t.workspace=w and (r='admin' or t.buyer_id=u)
 ),'[]'::jsonb);
end $$;
create function commerce_lab.market_chat_history(p_thread uuid,p_before bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;t uuid; result jsonb; more boolean;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if p_before is not null and p_before<1 then raise exception 'Invalid cursor' using errcode='22023';end if;
 if p_thread is null then
   if r='admin' then return jsonb_build_object('thread_id',null,'messages','[]'::jsonb,'has_more',false);end if;
   select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
 else
   select id into t from commerce_lab.chat_threads where id=p_thread and workspace=w and (r='admin' or buyer_id=u);
   if not found then raise exception 'Conversation unavailable' using errcode='42501';end if;
 end if;
 if t is null then return jsonb_build_object('thread_id',null,'messages','[]'::jsonb,'has_more',false);end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into result from (
   select id,sender_role,body,sent_at from commerce_lab.chat_messages where thread_id=t and (p_before is null or id<p_before)
   order by id desc limit 50
 )q;
 select exists(select 1 from commerce_lab.chat_messages where thread_id=t and id<coalesce((result->0->>'id')::bigint,0)) into more;
 return jsonb_build_object('thread_id',t,'messages',result,'has_more',more);
end $$;
create function commerce_lab.market_chat_send(p_thread uuid,p_text text,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;t uuid;txt text;m commerce_lab.chat_messages%rowtype;
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 txt:=btrim(p_text,E' \t\n\r');
 if txt is null or char_length(txt) not between 1 and 2000 or p_key is null then raise exception 'Write a message (1–2000 characters)' using errcode='22023';end if;
 -- Bounded single-store pilot; serialize sends while applying quotas and retry deduplication.
 perform 1 from commerce_lab.account_store where workspace=w for update;
 if not found then raise exception 'Inbox unavailable' using errcode='42501';end if;
 if r='buyer' then
  select id into t from commerce_lab.chat_threads where workspace=w and buyer_id=u;
  if p_thread is not null and p_thread is distinct from t then raise exception 'Conversation unavailable' using errcode='42501';end if;
 elsif r='admin' then
  select id into t from commerce_lab.chat_threads where id=p_thread and workspace=w;
  if t is null then raise exception 'Choose a customer conversation' using errcode='42501';end if;
 else raise exception 'Inbox unavailable' using errcode='42501';end if;
 select * into m from commerce_lab.chat_messages where sender_id=u and client_key=p_key;
 if found then
  if m.thread_id is distinct from t or m.body<>txt or m.sender_role<>r then raise exception 'Message retry key unavailable' using errcode='22023';end if;
  return jsonb_build_object('thread_id',t,'id',m.id,'sender_role',m.sender_role,'body',m.body,'sent_at',m.sent_at);
 end if;
 if (select count(*) from commerce_lab.chat_messages where sender_id=u and sent_at>=now()-interval '1 minute')>=20 then
   raise exception 'Too many messages. Please wait a minute.' using errcode='22023';end if;
 if (select count(*) from commerce_lab.chat_messages m2 join commerce_lab.chat_threads t2 on m2.thread_id=t2.id where t2.workspace=w)>=5000 then
   raise exception 'Demo inbox capacity reached' using errcode='22023';end if;
 if t is null then
  if (select count(*) from commerce_lab.chat_threads where workspace=w)>=100 then raise exception 'Demo conversation capacity reached' using errcode='22023';end if;
  insert into commerce_lab.chat_threads(workspace,buyer_id,buyer_name) values(w,u,n) returning id into t;
 end if;
 if (select count(*) from commerce_lab.chat_messages where thread_id=t)>=500 then raise exception 'Demo conversation capacity reached' using errcode='22023';end if;
 insert into commerce_lab.chat_messages(thread_id,sender_id,sender_role,client_key,body) values(t,u,r,p_key,txt) returning * into m;
 update commerce_lab.chat_threads set last_message_at=m.sent_at,buyer_name=case when r='buyer' then n else buyer_name end where id=t;
 return jsonb_build_object('thread_id',t,'id',m.id,'sender_role',m.sender_role,'body',m.body,'sent_at',m.sent_at);
end $$;
-- PostgREST sees only invoker wrappers. No direct row access or visitor RPC grant.
create function public.market_chat_list() returns jsonb language sql stable security invoker set search_path='' as $$
 select commerce_lab.market_chat_list()
$$;
create function public.market_chat_history(p_thread uuid,p_before bigint) returns jsonb language sql stable security invoker set search_path='' as $$
 select commerce_lab.market_chat_history(p_thread,p_before)
$$;
create function public.market_chat_send(p_thread uuid,p_text text,p_key uuid) returns jsonb language sql security invoker set search_path='' as $$
 select commerce_lab.market_chat_send(p_thread,p_text,p_key)
$$;
revoke all on function commerce_lab.market_chat_list(),commerce_lab.market_chat_history(uuid,bigint),commerce_lab.market_chat_send(uuid,text,uuid),
 public.market_chat_list(),public.market_chat_history(uuid,bigint),public.market_chat_send(uuid,text,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.market_chat_list(),commerce_lab.market_chat_history(uuid,bigint),commerce_lab.market_chat_send(uuid,text,uuid),
 public.market_chat_list(),public.market_chat_history(uuid,bigint),public.market_chat_send(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
