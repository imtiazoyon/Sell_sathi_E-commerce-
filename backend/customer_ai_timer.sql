-- Two-minute human priority; queued buyer message survives browser closure.
begin;
alter table commerce_lab.chat_threads add column human_until timestamptz;
create table commerce_lab.customer_ai_pending(
 message_id bigint primary key references commerce_lab.chat_messages(id) on delete cascade,
 thread_id uuid not null unique references commerce_lab.chat_threads(id) on delete cascade,
 buyer_id uuid not null,
 ready_at timestamptz not null
);
create index customer_ai_pending_ready_idx on commerce_lab.customer_ai_pending(ready_at,message_id);
alter table commerce_lab.customer_ai_pending enable row level security;
revoke all on commerce_lab.customer_ai_pending from public,anon,authenticated;
create function commerce_lab.customer_ai_queue_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare t commerce_lab.chat_threads%rowtype;
begin
 if new.sender_role='admin' then
  -- Admin sends and AI claims/completions share the existing account-store lock.
  update commerce_lab.chat_threads set human_until=new.sent_at+interval '2 minutes' where id=new.thread_id;
  delete from commerce_lab.customer_ai_pending where thread_id=new.thread_id;
 elsif new.sender_role='buyer' then
  delete from commerce_lab.customer_ai_pending where thread_id=new.thread_id;
  if exists(select 1 from commerce_lab.customer_ai_config where enabled) then
   select * into t from commerce_lab.chat_threads where id=new.thread_id;
   if t.buyer_id=new.sender_id then
    insert into commerce_lab.customer_ai_pending(message_id,thread_id,buyer_id,ready_at)
    values(new.id,new.thread_id,t.buyer_id,case when t.human_until>new.sent_at then new.sent_at+interval '2 minutes' else new.sent_at end);
   end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function commerce_lab.customer_ai_queue_message() from public,anon,authenticated;
create trigger customer_ai_queue_on_message after insert on commerce_lab.chat_messages
 for each row execute function commerce_lab.customer_ai_queue_message();
create function commerce_lab.customer_ai_claim_ready(w uuid,u uuid,p_thread uuid,p_message bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m commerce_lab.chat_messages%rowtype;h jsonb;
begin
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select x.* into m from commerce_lab.chat_messages x join commerce_lab.chat_threads t on t.id=x.thread_id
 where t.workspace=w and t.buyer_id=u and t.id=p_thread and x.id=p_message and x.sender_id=u and x.sender_role='buyer';
 if not found then raise exception 'Message unavailable' using errcode='42501';end if;
 if m.sent_at<now()-interval '10 minutes' then delete from commerce_lab.customer_ai_pending where message_id=p_message;return jsonb_build_object('claimed',false);end if;
 if not exists(select 1 from commerce_lab.customer_ai_pending where message_id=p_message and thread_id=p_thread and buyer_id=u) then return jsonb_build_object('claimed',false);end if;
 if exists(select 1 from commerce_lab.customer_ai_pending where message_id=p_message and ready_at>now()) then return jsonb_build_object('claimed',false,'deferred',true);end if;
 if exists(select 1 from commerce_lab.customer_ai_jobs where message_id=p_message) then return jsonb_build_object('claimed',false);end if;
 -- Human reply or a newer customer message wins over AI.
 if exists(select 1 from commerce_lab.chat_messages where thread_id=p_thread and id>p_message and sender_role in ('admin','buyer')) then delete from commerce_lab.customer_ai_pending where message_id=p_message;return jsonb_build_object('claimed',false);end if;
 if (select count(*) from commerce_lab.customer_ai_jobs where claimed_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=50 then raise exception 'Daily customer AI demo limit reached';end if;
 if (select count(*) from commerce_lab.customer_ai_jobs where buyer_id=u and claimed_at>=now()-interval '1 minute')>=4 then raise exception 'AI rate limit reached';end if;
 insert into commerce_lab.customer_ai_jobs(message_id,thread_id,buyer_id) values(p_message,p_thread,u);
 delete from commerce_lab.customer_ai_pending where message_id=p_message;
 -- Only previous expressly AI-directed questions and AI replies, not human support texts.
 select coalesce(jsonb_agg(jsonb_build_object('role',q.role,'text',q.body) order by q.id),'[]'::jsonb) into h from (
  select x.id,case when x.sender_role='ai' then 'assistant' else 'user' end role,left(x.body,1200) body
  from commerce_lab.chat_messages x where x.thread_id=p_thread and x.id<p_message
  and exists(select 1 from commerce_lab.customer_ai_jobs j where j.thread_id=p_thread and (j.message_id=x.id or j.reply_id=x.id))
  order by x.id desc limit 6
 )q;
 return jsonb_build_object('claimed',true,'message',left(m.body,1200),'history',h);
end $$;

create function commerce_lab.customer_ai_complete_ready(w uuid,u uuid,p_thread uuid,p_message bigint,p_reply text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare j commerce_lab.customer_ai_jobs%rowtype;m commerce_lab.chat_messages%rowtype;
begin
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

create or replace function commerce_lab.market_ai_claim(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 return commerce_lab.customer_ai_claim_ready(w,u,p_thread,p_message);
end $$;
create or replace function commerce_lab.market_ai_complete(p_thread uuid,p_message bigint,p_reply text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 return commerce_lab.customer_ai_complete_ready(w,u,p_thread,p_message,p_reply);
end $$;
-- Scheduled worker uses ONLY the independent writer secret, not any customer token.
-- Restrict to one due pending question in this single verified-account store.
create function commerce_lab.market_ai_due_claim(p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;p commerce_lab.customer_ai_pending%rowtype;res jsonb;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select workspace into w from commerce_lab.account_store where singleton for update;
 delete from commerce_lab.customer_ai_pending q using commerce_lab.chat_messages m
 where m.id=q.message_id and m.sent_at<now()-interval '10 minutes';
 if (select count(*) from commerce_lab.customer_ai_jobs where claimed_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=50 then return jsonb_build_object('claimed',false);end if;
 select q.* into p from commerce_lab.customer_ai_pending q join commerce_lab.chat_threads t on t.id=q.thread_id
 join auth.users u on u.id=q.buyer_id
 where t.workspace=w and t.buyer_id=q.buyer_id and q.ready_at<=now()
 and u.email is not null and u.email_confirmed_at is not null
 and not exists(select 1 from commerce_lab.account_admins a where a.user_id=q.buyer_id)
 and (select count(*) from commerce_lab.customer_ai_jobs j where j.buyer_id=q.buyer_id and j.claimed_at>=now()-interval '1 minute')<4
 order by q.ready_at,q.message_id limit 1;
 if not found then return jsonb_build_object('claimed',false);end if;
 res:=commerce_lab.customer_ai_claim_ready(w,p.buyer_id,p.thread_id,p.message_id);
 return res||jsonb_build_object('thread_id',p.thread_id,'message_id',p.message_id);
end $$;
create function commerce_lab.market_ai_due_complete(p_thread uuid,p_message bigint,p_reply text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;u uuid;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select workspace into w from commerce_lab.account_store where singleton for update;
 select j.buyer_id into u from commerce_lab.customer_ai_jobs j join commerce_lab.chat_threads t on t.id=j.thread_id
 join auth.users a on a.id=j.buyer_id
 where j.message_id=p_message and j.thread_id=p_thread and t.workspace=w and t.buyer_id=j.buyer_id
 and a.email is not null and a.email_confirmed_at is not null
 and not exists(select 1 from commerce_lab.account_admins ad where ad.user_id=j.buyer_id);
 if not found then raise exception 'AI request unavailable' using errcode='42501';end if;
 return commerce_lab.customer_ai_complete_ready(w,u,p_thread,p_message,p_reply);
end $$;
create function public.market_ai_due_claim(p_secret text) returns jsonb language sql security definer set search_path='' as $$select commerce_lab.market_ai_due_claim(p_secret)$$;
create function public.market_ai_due_complete(p_thread uuid,p_message bigint,p_reply text,p_secret text) returns jsonb language sql security definer set search_path='' as $$select commerce_lab.market_ai_due_complete(p_thread,p_message,p_reply,p_secret)$$;
revoke all on function commerce_lab.customer_ai_claim_ready(uuid,uuid,uuid,bigint),commerce_lab.customer_ai_complete_ready(uuid,uuid,uuid,bigint,text),commerce_lab.market_ai_due_claim(text),commerce_lab.market_ai_due_complete(uuid,bigint,text,text),public.market_ai_due_claim(text),public.market_ai_due_complete(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.market_ai_due_claim(text),public.market_ai_due_complete(uuid,bigint,text,text) to anon;
create or replace function commerce_lab.market_chat_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 return coalesce((
  select jsonb_agg(jsonb_build_object('id',t.id,'buyer_name',t.buyer_name,
     'last_message_at',t.last_message_at,'preview',m.preview,'last_role',m.sender_role,'human_until',t.human_until,'ai_wait_until',(select q.ready_at from commerce_lab.customer_ai_pending q where q.thread_id=t.id)) order by t.last_message_at desc,t.id)
  from commerce_lab.chat_threads t
  left join lateral(select left(x.body,120) as preview,x.sender_role from commerce_lab.chat_messages x where x.thread_id=t.id order by x.id desc limit 1)m on true
  where t.workspace=w and (r='admin' or t.buyer_id=u)
 ),'[]'::jsonb);
end $$;

notify pgrst,'reload schema';
commit;
