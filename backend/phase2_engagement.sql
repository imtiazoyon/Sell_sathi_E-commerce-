-- Phase 2 sample engagement only. No fabricated reviews, payments or real delivery.
-- Apply after account_auth and phase1_fulfillment; preserves every existing order/product.
begin;
create table commerce_lab.market_wishlist(
 workspace uuid not null,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 product_id integer not null,
 saved_at timestamptz not null default now(),
 primary key(workspace,buyer_id,product_id),
 foreign key(workspace,product_id) references commerce_lab.products(workspace,id) on delete cascade
);
create table commerce_lab.market_demo_reviews(
 workspace uuid not null,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 order_id bigint not null,
 product_id integer not null,
 rating integer not null check(rating between 1 and 5),
 -- Fixed feedback options deliberately avoid publishing customer names or free-text PII.
 feedback text not null check(feedback in ('overall','as_expected','quality','value','packaging','needs_improvement')),
 created_at timestamptz not null default now(),
 primary key(workspace,buyer_id,order_id,product_id),
 foreign key(workspace,order_id,product_id) references commerce_lab.order_items(workspace,order_id,product_id) on delete cascade
);
create index market_demo_reviews_product_idx on commerce_lab.market_demo_reviews(workspace,product_id);
alter table commerce_lab.market_wishlist enable row level security;
alter table commerce_lab.market_demo_reviews enable row level security;
revoke all on commerce_lab.market_wishlist,commerce_lab.market_demo_reviews from public,anon,authenticated;

-- Only signed-in, verified buyer owns a wishlist or can submit a review.
-- Existing commerce_lab.account_identity obtains identity/role from auth.uid and server records.
create function commerce_lab.market_wishlist_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer account required' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'price',p.price,'stock',p.stock)
  order by s.saved_at desc,p.id) from commerce_lab.market_wishlist s
  join commerce_lab.products p on p.workspace=s.workspace and p.id=s.product_id
  where s.workspace=w and s.buyer_id=u and p.active and p.deleted_at is null),'[]'::jsonb);
end $$;

create function commerce_lab.market_wishlist_set(p_product_id integer,p_saved boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer account required' using errcode='42501';end if;
 if p_product_id is null or p_product_id<1 or p_saved is null then raise exception 'Invalid wishlist request';end if;
 -- Serialize with existing inventory/product actions; the cap and idempotent saved state stay atomic.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 if p_saved then
  if not exists(select 1 from commerce_lab.products where workspace=w and id=p_product_id and active and deleted_at is null)
   then raise exception 'Product unavailable';end if;
  if not exists(select 1 from commerce_lab.market_wishlist where workspace=w and buyer_id=u and product_id=p_product_id) then
   if (select count(*) from commerce_lab.market_wishlist where workspace=w and buyer_id=u)>=100 then raise exception 'Wishlist limit reached (100 items)';end if;
   insert into commerce_lab.market_wishlist(workspace,buyer_id,product_id) values(w,u,p_product_id);
  end if;
 else
  delete from commerce_lab.market_wishlist where workspace=w and buyer_id=u and product_id=p_product_id;
 end if;
 return jsonb_build_object('saved',p_saved,'product_id',p_product_id);
end $$;

create function commerce_lab.market_engagement_state(p_product_id integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer account required' using errcode='42501';end if;
 if p_product_id is null or not exists(select 1 from commerce_lab.products where workspace=w and id=p_product_id and active and deleted_at is null)
  then raise exception 'Product unavailable';end if;
 return jsonb_build_object('saved',exists(select 1 from commerce_lab.market_wishlist where workspace=w and buyer_id=u and product_id=p_product_id),
  'eligible_orders',coalesce((select jsonb_agg(o.id order by o.id desc)
   from commerce_lab.orders o join commerce_lab.order_items i on i.workspace=o.workspace and i.order_id=o.id
   where o.workspace=w and o.owner_id=u and o.fulfillment_version=1 and o.fulfillment_status='delivered' and i.product_id=p_product_id
    and not exists(select 1 from commerce_lab.market_demo_reviews d where d.workspace=w and d.buyer_id=u and d.order_id=o.id and d.product_id=p_product_id)),'[]'::jsonb),
  'reviewed_count',(select count(*) from commerce_lab.market_demo_reviews d where d.workspace=w and d.buyer_id=u and d.product_id=p_product_id));
end $$;

create function commerce_lab.market_demo_review_submit(p_order_id bigint,p_product_id integer,p_rating integer,p_feedback text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;old commerce_lab.market_demo_reviews%rowtype;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer account required' using errcode='42501';end if;
 if p_order_id is null or p_order_id<1 or p_product_id is null or p_product_id<1 or p_rating is null or p_rating not between 1 and 5
  or p_feedback is null or p_feedback not in ('overall','as_expected','quality','value','packaging','needs_improvement') then
  raise exception 'Invalid review: choose a 1–5 rating and an allowed feedback option';
 end if;
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 if not exists(select 1 from commerce_lab.orders o join commerce_lab.order_items i on i.workspace=o.workspace and i.order_id=o.id
  where o.workspace=w and o.id=p_order_id and o.owner_id=u and o.fulfillment_version=1 and o.fulfillment_status='delivered' and i.product_id=p_product_id)
  then raise exception 'Only your delivered sample order can be reviewed' using errcode='42501';end if;
 if not exists(select 1 from commerce_lab.products where workspace=w and id=p_product_id and active and deleted_at is null)
  then raise exception 'Product unavailable';end if;
 select * into old from commerce_lab.market_demo_reviews where workspace=w and buyer_id=u and order_id=p_order_id and product_id=p_product_id;
 if found then
  if old.rating is distinct from p_rating or old.feedback is distinct from p_feedback then raise exception 'This product was already reviewed for that order';end if;
 else
  insert into commerce_lab.market_demo_reviews(workspace,buyer_id,order_id,product_id,rating,feedback)
   values(w,u,p_order_id,p_product_id,p_rating,p_feedback);
 end if;
 return jsonb_build_object('saved',true,'product_id',p_product_id);
end $$;

-- Public read is intentionally anonymous and aggregate-only. This narrowly scoped definer
-- returns no user, order IDs, address, timestamps or free text; no private-schema anon grant.
-- Returned/cancelled orders and unavailable SKUs are never in the aggregate.
create function public.market_demo_reviews(p_product_id integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid; result jsonb;
begin
 select s.workspace into w from commerce_lab.account_store s join commerce_lab.products p on p.workspace=s.workspace
 where p.id=p_product_id and p.active and p.deleted_at is null;
 if not found then return jsonb_build_object('count',0,'average',null,'feedback',jsonb_build_object());end if;
 with eligible as (
  select d.rating,d.feedback from commerce_lab.market_demo_reviews d
  join commerce_lab.orders o on o.workspace=d.workspace and o.id=d.order_id and o.owner_id=d.buyer_id
  where d.workspace=w and d.product_id=p_product_id and o.fulfillment_version=1 and o.fulfillment_status='delivered'
 )
 select jsonb_build_object('count',(select count(*) from eligible),
  'average',(select round(avg(rating),1) from eligible),
  'feedback',coalesce((select jsonb_object_agg(f.feedback,f.n) from (select feedback,count(*) n from eligible group by feedback) f),'{}'::jsonb))
 into result;
 return result;
end $$;

create function public.market_wishlist_list() returns jsonb
language sql stable security invoker set search_path='' as $$select commerce_lab.market_wishlist_list()$$;
create function public.market_wishlist_set(p_product_id integer,p_saved boolean) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_wishlist_set(p_product_id,p_saved)$$;
create function public.market_engagement_state(p_product_id integer) returns jsonb
language sql stable security invoker set search_path='' as $$select commerce_lab.market_engagement_state(p_product_id)$$;
create function public.market_demo_review_submit(p_order_id bigint,p_product_id integer,p_rating integer,p_feedback text) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_demo_review_submit(p_order_id,p_product_id,p_rating,p_feedback)$$;

revoke all on function commerce_lab.market_wishlist_list(),commerce_lab.market_wishlist_set(integer,boolean),
 commerce_lab.market_engagement_state(integer),commerce_lab.market_demo_review_submit(bigint,integer,integer,text),
 public.market_wishlist_list(),public.market_wishlist_set(integer,boolean),public.market_engagement_state(integer),
 public.market_demo_review_submit(bigint,integer,integer,text),public.market_demo_reviews(integer) from public,anon,authenticated;
grant execute on function commerce_lab.market_wishlist_list(),commerce_lab.market_wishlist_set(integer,boolean),
 commerce_lab.market_engagement_state(integer),commerce_lab.market_demo_review_submit(bigint,integer,integer,text),
 public.market_wishlist_list(),public.market_wishlist_set(integer,boolean),public.market_engagement_state(integer),
 public.market_demo_review_submit(bigint,integer,integer,text) to authenticated;
grant execute on function public.market_demo_reviews(integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
