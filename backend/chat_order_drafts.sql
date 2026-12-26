-- Buyer-authorized AI-assisted sample COD. AI only authors expiring proposals.
-- Existing checkout is the sole route to a real database order (still preview-only).
begin;
alter table commerce_lab.orders add column if not exists source_channel text not null default 'website' check(source_channel in ('website','chat_ai'));
create table commerce_lab.chat_order_drafts(
 ai_message_id bigint primary key references commerce_lab.chat_messages(id) on delete cascade,
 source_message_id bigint not null unique references commerce_lab.chat_messages(id) on delete cascade,
 workspace uuid not null references commerce_lab.workspaces(id),
 thread_id uuid not null references commerce_lab.chat_threads(id) on delete cascade,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 3),
 subtotal bigint not null check(subtotal>0),
 status text not null default 'pending' check(status in ('pending','superseded','ordered')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes',
 order_id bigint,
 result jsonb,
 foreign key(workspace,order_id) references commerce_lab.orders(workspace,id),
 check((status='ordered')=(order_id is not null)),
 check((status='ordered')=(result is not null))
);
create index chat_order_drafts_buyer on commerce_lab.chat_order_drafts(workspace,buyer_id,status);
alter table commerce_lab.chat_order_drafts enable row level security;
revoke all on table commerce_lab.chat_order_drafts from public,anon,authenticated;

-- Validate all AI-selected SKUs and quantities against the live public catalog
-- under the same workspace lock as checkout, preserving exact variant metadata.
create function commerce_lab.validate_chat_order_items(w uuid,p_items jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare line jsonb;p commerce_lab.products%rowtype;pid integer;qty integer;pr bigint;
 seen integer[]:='{}';items jsonb:='[]'::jsonb;subtotal bigint:=0;
begin
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 3 then raise exception 'Invalid draft';end if;
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Store unavailable';end if;
 if (select (settings->>'maintenance')::boolean from commerce_lab.workspaces where id=w) then raise exception 'Store in maintenance';end if;
 for line in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(line) is distinct from 'object' or jsonb_typeof(line->'id') is distinct from 'number'
   or jsonb_typeof(line->'quantity') is distinct from 'number' or jsonb_typeof(line->'price') is distinct from 'number'
   or exists(select 1 from jsonb_object_keys(line) k where k not in ('id','quantity','price','variant_family','variant_size','variant_color')) then raise exception 'Invalid draft line';end if;
  pid:=(line->>'id')::integer;qty:=(line->>'quantity')::integer;pr:=(line->>'price')::bigint;
  if pid<1 or qty not between 1 and 99 or pid=any(seen) or pr<1 then raise exception 'Invalid draft line';end if;
  seen:=array_append(seen,pid);
  select * into p from commerce_lab.products where workspace=w and id=pid and active and deleted_at is null;
  if not found or p.stock<qty or p.price<>pr or
   (p.variant_family,p.variant_size,p.variant_color) is distinct from
   (line->>'variant_family',line->>'variant_size',line->>'variant_color') then raise exception 'Product changed';end if;
  subtotal:=subtotal+p.price::bigint*qty;
  items:=items||jsonb_build_array(jsonb_build_object('id',p.id,'title',p.title,'quantity',qty,'price',p.price,
    'variant_family',p.variant_family,'variant_size',p.variant_size,'variant_color',p.variant_color));
 end loop;
 return jsonb_build_object('items',items,'subtotal',subtotal);
end $$;
revoke all on function commerce_lab.validate_chat_order_items(uuid,jsonb) from public,anon,authenticated;

-- Atomic completion: maintain the existing Human priority and AI claim checks,
-- then attach a proposal ONLY to a newly saved AI message. No order or stock write.
create function commerce_lab.complete_with_chat_order(w uuid,u uuid,p_thread uuid,p_message bigint,p_reply text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j commerce_lab.customer_ai_jobs%rowtype;v jsonb;done jsonb;aid bigint;
begin
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select a.* into j from commerce_lab.customer_ai_jobs a join commerce_lab.chat_threads t on t.id=a.thread_id
 where a.message_id=p_message and a.thread_id=p_thread and a.buyer_id=u and t.workspace=w and t.buyer_id=u;
 if not found then raise exception 'AI request unavailable' using errcode='42501';end if;
 -- Replay never changes a previously saved response or creates a second draft.
 if j.reply_id is not null then
  return jsonb_build_object('saved',true,'id',j.reply_id,'draft',exists(select 1 from commerce_lab.chat_order_drafts where ai_message_id=j.reply_id));
 end if;
 -- Don't lock inventory or construct a draft for a reply that lost Human priority.
 if j.claimed_at<now()-interval '5 minutes' or exists(select 1 from commerce_lab.chat_messages where thread_id=p_thread and id>p_message and sender_role in ('admin','buyer')) then return jsonb_build_object('saved',false);end if;
 begin
  v:=commerce_lab.validate_chat_order_items(w,p_items);
 exception when others then
  -- A stale product quote is never presented as a valid order summary.
  return commerce_lab.customer_ai_complete_ready(w,u,p_thread,p_message,'দুঃখিত, পণ্যের দাম, স্টক বা ভ্যারিয়েন্ট বদলে গেছে। আবার পণ্য ও পরিমাণ জানাও। কোনো অর্ডার তৈরি হয়নি।');
 end;
 done:=commerce_lab.customer_ai_complete_ready(w,u,p_thread,p_message,p_reply);
 if done->'saved' is distinct from 'true'::jsonb then return done;end if;
 aid:=(done->>'id')::bigint;
 -- Only one outstanding proposal per buyer. Older confirmed orders are untouched.
 update commerce_lab.chat_order_drafts set status='superseded'
 where workspace=w and buyer_id=u and status='pending';
 insert into commerce_lab.chat_order_drafts(ai_message_id,source_message_id,workspace,thread_id,buyer_id,items,subtotal)
 values(aid,p_message,w,p_thread,u,v->'items',(v->>'subtotal')::bigint);
 return done||jsonb_build_object('draft',true);
end $$;
revoke all on function commerce_lab.complete_with_chat_order(uuid,uuid,uuid,bigint,text,jsonb) from public,anon,authenticated;

create function commerce_lab.market_ai_complete_order(p_thread uuid,p_message bigint,p_reply text,p_secret text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 return commerce_lab.complete_with_chat_order(w,u,p_thread,p_message,p_reply,p_items);
end $$;
create function commerce_lab.market_ai_due_complete_order(p_thread uuid,p_message bigint,p_reply text,p_secret text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 return commerce_lab.complete_with_chat_order(w,u,p_thread,p_message,p_reply,p_items);
end $$;
create function public.market_ai_complete_order(p_thread uuid,p_message bigint,p_reply text,p_secret text,p_items jsonb) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_ai_complete_order(p_thread,p_message,p_reply,p_secret,p_items)$$;
create function public.market_ai_due_complete_order(p_thread uuid,p_message bigint,p_reply text,p_secret text,p_items jsonb) returns jsonb
language sql security definer set search_path='' as $$select commerce_lab.market_ai_due_complete_order(p_thread,p_message,p_reply,p_secret,p_items)$$;
revoke all on function commerce_lab.market_ai_complete_order(uuid,bigint,text,text,jsonb),commerce_lab.market_ai_due_complete_order(uuid,bigint,text,text,jsonb),public.market_ai_complete_order(uuid,bigint,text,text,jsonb),public.market_ai_due_complete_order(uuid,bigint,text,text,jsonb) from public,anon,authenticated;
grant execute on function commerce_lab.market_ai_complete_order(uuid,bigint,text,text,jsonb),public.market_ai_complete_order(uuid,bigint,text,text,jsonb) to authenticated;
grant execute on function public.market_ai_due_complete_order(uuid,bigint,text,text,jsonb) to anon;

-- The buyer explicitly confirms one server-recorded proposal at Checkout.
-- The model never calls this RPC. Form data may contain only address/fee/consent
-- and an optional validated coupon. Product/quantity/price originate from draft.
create function commerce_lab.market_chat_order_confirm(p_draft bigint,p_form jsonb,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;d commerce_lab.chat_order_drafts%rowtype;items jsonb;payload jsonb;res jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' or p_draft is null or p_draft<1 or p_key is null then raise exception 'Buyer confirmation required' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select x.* into d from commerce_lab.chat_order_drafts x join commerce_lab.chat_threads t on t.id=x.thread_id
 where x.ai_message_id=p_draft and x.workspace=w and x.buyer_id=u and t.workspace=w and t.buyer_id=u for update of x;
 if not found then raise exception 'Order draft unavailable' using errcode='42501';end if;
 if d.status='ordered' then return d.result;end if;
 if d.status<>'pending' or d.expires_at<=now() then raise exception 'Order draft expired or replaced. Ask AI for a new quote.';end if;
 if jsonb_typeof(p_form) is distinct from 'object' or length(p_form::text)>10000 or p_form->'preview_ack' is distinct from 'true'::jsonb
 or exists(select 1 from jsonb_object_keys(p_form) k where k not in ('delivery_address','delivery_fee_quote','preview_ack','coupon_code','coupon_revision','discount_quote')) then raise exception 'Review the sample order and confirm';end if;
 select jsonb_agg(value-'title') into items from jsonb_array_elements(d.items);
 -- Workspace lock is acquired by the normal checkout, which revalidates cart, stock,
 -- price, variant metadata, recipient, fee and coupon; any failure rolls back.
 payload:=p_form||jsonb_build_object('items',items,'payment_method','cod_preview','fulfillment_version',1,'simulation_result',null);
 res:=commerce_lab.account_action('checkout',payload,p_key);
 update commerce_lab.orders set source_channel='chat_ai' where workspace=w and owner_id=u and id=(res->>'order_id')::bigint;
 if not found then raise exception 'Order unavailable';end if;
 update commerce_lab.chat_order_drafts set status='ordered',order_id=(res->>'order_id')::bigint,result=res
 where ai_message_id=p_draft and workspace=w and buyer_id=u and status='pending';
 if not found then raise exception 'Order draft no longer available';end if;
 return res;
end $$;
create function public.market_chat_order_confirm(p_draft bigint,p_form jsonb,p_key uuid) returns jsonb
language sql security invoker set search_path='' as $$ select commerce_lab.market_chat_order_confirm(p_draft,p_form,p_key) $$;
revoke all on function commerce_lab.market_chat_order_confirm(bigint,jsonb,uuid),public.market_chat_order_confirm(bigint,jsonb,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.market_chat_order_confirm(bigint,jsonb,uuid),public.market_chat_order_confirm(bigint,jsonb,uuid) to authenticated;

-- Preserve authorized chat history shape and attach proposal only to AI messages.
-- No buyer address, identity, token or secret is included.
create or replace function commerce_lab.market_chat_history(p_thread uuid,p_before bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;t uuid;result jsonb;more boolean;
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
 select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(q)) order by q.id),'[]'::jsonb) into result from (
  select m.id,m.sender_role,m.body,m.sent_at,
   case when x.ai_message_id is not null then jsonb_build_object('id',x.ai_message_id,'items',x.items,'subtotal',x.subtotal,'expires_at',x.expires_at,
    'status',case when x.status='pending' and x.expires_at<=now() then 'expired' else x.status end,'order_id',x.order_id) else null end order_draft
  from commerce_lab.chat_messages m left join commerce_lab.chat_order_drafts x on x.ai_message_id=m.id and x.workspace=w and x.thread_id=t and m.sender_role='ai'
  where m.thread_id=t and (p_before is null or m.id<p_before) order by m.id desc limit 50
 )q;
 select exists(select 1 from commerce_lab.chat_messages where thread_id=t and id<coalesce((result->0->>'id')::bigint,0)) into more;
 return jsonb_build_object('thread_id',t,'messages',result,'has_more',more);
end $$;
notify pgrst,'reload schema';
commit;
