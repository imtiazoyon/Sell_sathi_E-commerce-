-- Controller website Inbox: authenticated per-admin read watermark and bounded
-- selected buyer's order summaries. Existing chat and AI priority remain unchanged.
begin;
create table commerce_lab.chat_admin_reads(
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 admin_id uuid not null references auth.users(id) on delete cascade,
 last_read_message_id bigint not null check(last_read_message_id>0),
 read_at timestamptz not null default now(),
 primary key(thread_id,admin_id)
);
alter table commerce_lab.chat_admin_reads enable row level security;
revoke all on table commerce_lab.chat_admin_reads from public,anon,authenticated;
-- Partial index for per-thread inbound counts/latest message, bounded by existing chat quotas.
create index chat_buyer_message_read_idx on commerce_lab.chat_messages(thread_id,id desc) where sender_role='buyer';

-- Preserve buyer's existing fields exactly; only verified admin sees unread fields.
create or replace function commerce_lab.market_chat_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 return coalesce((
  select jsonb_agg(jsonb_build_object('id',t.id,'buyer_name',t.buyer_name,
     'last_message_at',t.last_message_at,'preview',m.preview,'last_role',m.sender_role,
     'human_until',t.human_until,'ai_wait_until',(select q.ready_at from commerce_lab.customer_ai_pending q where q.thread_id=t.id))
   || case when r='admin' then jsonb_build_object(
       'unread_count',(select count(*) from commerce_lab.chat_messages x where x.thread_id=t.id and x.sender_role='buyer' and x.id>coalesce(wm.last_read_message_id,0)),
       'last_buyer_message_id',(select max(x.id) from commerce_lab.chat_messages x where x.thread_id=t.id and x.sender_role='buyer'),
       'last_read_message_id',wm.last_read_message_id)
      else '{}'::jsonb end
   order by t.last_message_at desc,t.id)
  from commerce_lab.chat_threads t
  left join lateral(select left(x.body,120) as preview,x.sender_role from commerce_lab.chat_messages x where x.thread_id=t.id order by x.id desc limit 1)m on true
  left join commerce_lab.chat_admin_reads wm on r='admin' and wm.thread_id=t.id and wm.admin_id=u
  where t.workspace=w and (r='admin' or t.buyer_id=u)
 ),'[]'::jsonb);
end $$;

create function commerce_lab.market_chat_mark_read(p_thread uuid,p_through bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;watermark bigint;latest bigint;unread bigint;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Inbox administrator required' using errcode='42501';end if;
 -- Validate the exact inbound message in the scoped thread. A future, AI,
 -- admin, or other thread's ID cannot advance the watermark.
 if p_thread is null or p_through is null or p_through<=0 or not exists(
  select 1 from commerce_lab.chat_messages m
  join commerce_lab.chat_threads t on t.id=m.thread_id
  where t.id=p_thread and t.workspace=w and m.id=p_through and m.sender_role='buyer'
 ) then raise exception 'Conversation message unavailable' using errcode='42501';end if;
 insert into commerce_lab.chat_admin_reads as rd(thread_id,admin_id,last_read_message_id)
 values(p_thread,u,p_through)
 on conflict(thread_id,admin_id) do update set
  last_read_message_id=greatest(rd.last_read_message_id,excluded.last_read_message_id),
  read_at=case when excluded.last_read_message_id>rd.last_read_message_id then now() else rd.read_at end
 returning last_read_message_id into watermark;
 select max(m.id),count(*) filter(where m.id>watermark) into latest,unread
  from commerce_lab.chat_messages m where m.thread_id=p_thread and m.sender_role='buyer';
 return jsonb_build_object('last_read_message_id',watermark,'last_buyer_message_id',latest,'unread_count',unread);
end $$;

create function commerce_lab.market_chat_customer_history(p_thread uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;b uuid;total bigint;pending bigint;recent jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Inbox administrator required' using errcode='42501';end if;
 select t.buyer_id into b from commerce_lab.chat_threads t where t.id=p_thread and t.workspace=w;
 if not found then raise exception 'Conversation unavailable' using errcode='42501';end if;
 select count(*),count(*) filter(where o.status='pending') into total,pending
 from commerce_lab.orders o where o.workspace=w and o.owner_id=b;
 -- Recent sample order identifiers, dates, status and amounts only; never
 -- return full order JSON, customer identifiers, addresses, tracking or contacts.
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]'::jsonb) into recent from (
  select o.id,o.created_at,o.status,o.paid,o.fulfillment_status,o.refund_status,o.source_channel,
    greatest(0,o.total-o.discount_amount)+o.delivery_fee as amount_due_bdt,
    coalesce((select sum(i.quantity) from commerce_lab.order_items i where i.workspace=w and i.order_id=o.id),0) as item_quantity
  from commerce_lab.orders o where o.workspace=w and o.owner_id=b
  order by o.id desc limit 10
 )q;
 return jsonb_build_object('total_orders',total,'pending_orders',pending,'orders',recent);
end $$;

create function public.market_chat_mark_read(p_thread uuid,p_through bigint) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_chat_mark_read(p_thread,p_through)$$;
create function public.market_chat_customer_history(p_thread uuid) returns jsonb language sql stable security invoker set search_path='' as $$select commerce_lab.market_chat_customer_history(p_thread)$$;
revoke all on function commerce_lab.market_chat_mark_read(uuid,bigint),commerce_lab.market_chat_customer_history(uuid),
 public.market_chat_mark_read(uuid,bigint),public.market_chat_customer_history(uuid) from public,anon,authenticated;
grant execute on function commerce_lab.market_chat_mark_read(uuid,bigint),commerce_lab.market_chat_customer_history(uuid),
 public.market_chat_mark_read(uuid,bigint),public.market_chat_customer_history(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
