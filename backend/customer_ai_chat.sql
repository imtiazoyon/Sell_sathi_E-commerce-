-- Shared Inbox: AI author is assigned by server, never by buyer/admin clients.
begin;
alter table commerce_lab.chat_messages drop constraint chat_messages_sender_role_check;
alter table commerce_lab.chat_messages add constraint chat_messages_sender_role_check check(sender_role in ('buyer','admin','ai'));
create table commerce_lab.customer_ai_config(
 singleton boolean primary key default true check(singleton),
 writer_secret text not null check(writer_secret ~ '^[0-9a-f]{64}$'),
 enabled boolean not null default false
);
insert into commerce_lab.customer_ai_config(writer_secret)
 values(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''));
alter table commerce_lab.customer_ai_config enable row level security;
revoke all on commerce_lab.customer_ai_config from public,anon,authenticated;
create table commerce_lab.customer_ai_jobs(
 message_id bigint primary key references commerce_lab.chat_messages(id) on delete cascade,
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 buyer_id uuid not null,
 claimed_at timestamptz not null default now(),
 reply_id bigint unique references commerce_lab.chat_messages(id) on delete set null
);
create index customer_ai_jobs_daily on commerce_lab.customer_ai_jobs(claimed_at);
alter table commerce_lab.customer_ai_jobs enable row level security;
revoke all on commerce_lab.customer_ai_jobs from public,anon,authenticated;

create function commerce_lab.check_ai_writer(p_secret text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_secret is null or length(p_secret)<>64 or not exists(
  select 1 from commerce_lab.customer_ai_config c where c.enabled and commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)
 ) then raise exception 'AI unavailable' using errcode='42501'; end if;
end $$;

create function commerce_lab.market_ai_claim(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;m commerce_lab.chat_messages%rowtype;h jsonb;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select x.* into m from commerce_lab.chat_messages x join commerce_lab.chat_threads t on t.id=x.thread_id
 where t.workspace=w and t.buyer_id=u and t.id=p_thread and x.id=p_message and x.sender_id=u and x.sender_role='buyer';
 if not found then raise exception 'Message unavailable' using errcode='42501';end if;
 if m.sent_at<now()-interval '10 minutes' then raise exception 'Message too old';end if;
 if exists(select 1 from commerce_lab.customer_ai_jobs where message_id=p_message) then return jsonb_build_object('claimed',false);end if;
 -- Human reply or a newer customer message wins over AI.
 if exists(select 1 from commerce_lab.chat_messages where thread_id=p_thread and id>p_message and sender_role in ('admin','buyer')) then return jsonb_build_object('claimed',false);end if;
 if (select count(*) from commerce_lab.customer_ai_jobs where claimed_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=50 then raise exception 'Daily customer AI demo limit reached';end if;
 if (select count(*) from commerce_lab.customer_ai_jobs where buyer_id=u and claimed_at>=now()-interval '1 minute')>=4 then raise exception 'AI rate limit reached';end if;
 insert into commerce_lab.customer_ai_jobs(message_id,thread_id,buyer_id) values(p_message,p_thread,u);
 -- Only previous expressly AI-directed questions and AI replies, not human support texts.
 select coalesce(jsonb_agg(jsonb_build_object('role',q.role,'text',q.body) order by q.id),'[]'::jsonb) into h from (
  select x.id,case when x.sender_role='ai' then 'assistant' else 'user' end role,left(x.body,1200) body
  from commerce_lab.chat_messages x where x.thread_id=p_thread and x.id<p_message
  and exists(select 1 from commerce_lab.customer_ai_jobs j where j.thread_id=p_thread and (j.message_id=x.id or j.reply_id=x.id))
  order by x.id desc limit 6
 )q;
 return jsonb_build_object('claimed',true,'message',left(m.body,1200),'history',h);
end $$;

create function commerce_lab.market_ai_complete(p_thread uuid,p_message bigint,p_reply text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;j commerce_lab.customer_ai_jobs%rowtype;m commerce_lab.chat_messages%rowtype;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select a.* into j from commerce_lab.customer_ai_jobs a join commerce_lab.chat_threads t on t.id=a.thread_id
 where a.message_id=p_message and a.thread_id=p_thread and a.buyer_id=u and t.workspace=w and t.buyer_id=u;
 if not found then raise exception 'AI request unavailable' using errcode='42501';end if;
 if j.reply_id is not null then return jsonb_build_object('saved',true,'id',j.reply_id);end if;
 if j.claimed_at<now()-interval '5 minutes' or exists(select 1 from commerce_lab.chat_messages where thread_id=p_thread and id>p_message and sender_role in ('admin','buyer')) then return jsonb_build_object('saved',false);end if;
 if p_reply is null or length(btrim(p_reply)) not between 1 and 1800 then raise exception 'Invalid reply';end if;
 if (select count(*) from commerce_lab.chat_messages where thread_id=p_thread)>=500 or
 (select count(*) from commerce_lab.chat_messages x join commerce_lab.chat_threads t on t.id=x.thread_id where t.workspace=w)>=5000 then raise exception 'Inbox capacity reached';end if;
 insert into commerce_lab.chat_messages(thread_id,sender_id,sender_role,client_key,body)
 values(p_thread,'00000000-0000-0000-0000-000000000001','ai',gen_random_uuid(),btrim(p_reply)) returning * into m;
 update commerce_lab.customer_ai_jobs set reply_id=m.id where message_id=p_message;
 update commerce_lab.chat_threads set last_message_at=m.sent_at where id=p_thread;
 return jsonb_build_object('saved',true,'id',m.id);
end $$;
create function public.market_ai_claim(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_ai_claim(p_thread,p_message,p_secret)$$;
create function public.market_ai_complete(p_thread uuid,p_message bigint,p_reply text,p_secret text) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_ai_complete(p_thread,p_message,p_reply,p_secret)$$;
revoke all on function commerce_lab.check_ai_writer(text),commerce_lab.market_ai_claim(uuid,bigint,text),commerce_lab.market_ai_complete(uuid,bigint,text,text),public.market_ai_claim(uuid,bigint,text),public.market_ai_complete(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function commerce_lab.market_ai_claim(uuid,bigint,text),commerce_lab.market_ai_complete(uuid,bigint,text,text),public.market_ai_claim(uuid,bigint,text),public.market_ai_complete(uuid,bigint,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
