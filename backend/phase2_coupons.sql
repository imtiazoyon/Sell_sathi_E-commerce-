-- Sample COD item-subtotal discounts only. No payment integration or money movement.
-- Apply after phase1_fulfillment.sql and phase2_variants.sql. Existing orders and checkout without coupons are unchanged.
begin;
create table commerce_lab.coupons(
 workspace uuid not null references commerce_lab.workspaces(id) on delete cascade,
 code text not null check(code ~ '^[A-Z0-9][A-Z0-9_-]{2,19}$'),
 kind text not null check(kind in ('fixed','percent')),
 value integer not null check(value between 1 and 100000000),
 min_subtotal bigint not null check(min_subtotal between 0 and 100000000000),
 max_discount bigint check(max_discount between 1 and 100000000000),
 starts_on date not null,
 ends_on date not null,
 max_uses integer not null check(max_uses between 1 and 100),
 per_buyer_limit integer not null check(per_buyer_limit between 1 and 100),
 active boolean not null default true,
 revision bigint not null default 1 check(revision>=1),
 created_at timestamptz not null default now(),
 primary key(workspace,code),
 check(kind<>'percent' or value<=100),
 check(starts_on<=ends_on and ends_on-starts_on<=366),
 check(per_buyer_limit<=max_uses)
);
alter table commerce_lab.coupons enable row level security;
revoke all on table commerce_lab.coupons from public,anon,authenticated;

alter table commerce_lab.orders
 add column coupon_code text,
 add column discount_amount bigint not null default 0,
 add constraint order_coupon_valid check((coupon_code is null and discount_amount=0) or
  (coupon_code is not null and fulfillment_version=1 and payment_method='cod_preview' and coupon_code ~ '^[A-Z0-9][A-Z0-9_-]{2,19}$' and discount_amount>0 and discount_amount<=total));
create index orders_coupon_usage on commerce_lab.orders(workspace,coupon_code,owner_id) where coupon_code is not null;

-- All coupon administration is scoped to the verified Market admin's workspace.
create function commerce_lab.account_coupons() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;
begin
 select wid,role into w,r from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Seller access required' using errcode='42501';end if;
 if not exists(select 1 from commerce_lab.workspaces where id=w and expires_at>now()) then raise exception 'Account store unavailable';end if;
 return coalesce((select jsonb_agg((to_jsonb(c)-'workspace')||
  jsonb_build_object('uses',(select count(*) from commerce_lab.orders o where o.workspace=w and o.coupon_code=c.code)) order by c.code)
  from commerce_lab.coupons c where c.workspace=w),'[]'::jsonb);
end $$;

create function commerce_lab.account_coupon_save(p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid; c text;k text; v integer;minval bigint;maxval bigint;startday date;endday date;
 uses integer; buyeruses integer; enabled boolean; expected_revision bigint; new_revision bigint;
 prior commerce_lab.actions%rowtype;fp text;res jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Seller access required' using errcode='42501';end if;
 if p_key is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>5000 then raise exception 'Invalid coupon request';end if;
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 fp:=commerce_lab.hash_token('phase2:coupon-save:'||p_data::text);
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
  if prior.actor_id is distinct from u then raise exception 'Request key unavailable' using errcode='42501';end if;
  if prior.fingerprint<>fp then raise exception 'Request key reused with different data';end if;
  return prior.result;
 end if;
 if (select count(*) from commerce_lab.actions where workspace=w)>=1000 then raise exception 'Demo action limit reached';end if;
 if exists(select 1 from jsonb_object_keys(p_data) x(key) where key not in ('code','kind','value','min_subtotal','max_discount','starts_on','ends_on','max_uses','per_buyer_limit','active','revision')) then raise exception 'Unexpected coupon field';end if;
 c:=upper(btrim(p_data->>'code'));k:=p_data->>'kind';
 if c is null or c !~ '^[A-Z0-9][A-Z0-9_-]{2,19}$' or k is null or k not in ('fixed','percent') or
  coalesce(p_data->>'value','') !~ '^[0-9]{1,9}$' or coalesce(p_data->>'min_subtotal','') !~ '^[0-9]{1,12}$' or
  (p_data->>'max_discount' is not null and p_data->>'max_discount' !~ '^[0-9]{1,12}$') or
  coalesce(p_data->>'starts_on','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(p_data->>'ends_on','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or
  coalesce(p_data->>'max_uses','') !~ '^[0-9]{1,3}$' or coalesce(p_data->>'per_buyer_limit','') !~ '^[0-9]{1,3}$' or
  coalesce(p_data->>'revision','') !~ '^[0-9]{1,15}$' or jsonb_typeof(p_data->'active') is distinct from 'boolean' then
  raise exception 'Invalid coupon fields';end if;
 v:=(p_data->>'value')::integer;minval:=(p_data->>'min_subtotal')::bigint;maxval:=(p_data->>'max_discount')::bigint;
 startday:=(p_data->>'starts_on')::date;endday:=(p_data->>'ends_on')::date;
 uses:=(p_data->>'max_uses')::integer;buyeruses:=(p_data->>'per_buyer_limit')::integer;
 enabled:=(p_data->>'active')::boolean;expected_revision:=(p_data->>'revision')::bigint;
 if v<1 or v>100000000 or (k='percent' and v>100) or minval>100000000000 or
  (maxval is not null and (maxval<1 or maxval>100000000000)) or startday>endday or endday-startday>366 or
  uses not between 1 and 100 or buyeruses not between 1 and uses then raise exception 'Coupon values or dates are outside allowed limits';end if;
 if expected_revision=0 then
  if (select count(*) from commerce_lab.coupons where workspace=w)>=50 then raise exception 'Sample coupon limit reached';end if;
  insert into commerce_lab.coupons(workspace,code,kind,value,min_subtotal,max_discount,starts_on,ends_on,max_uses,per_buyer_limit,active)
  values(w,c,k,v,minval,maxval,startday,endday,uses,buyeruses,enabled)
  on conflict(workspace,code) do nothing returning revision into new_revision;
  if not found then raise exception 'Coupon already exists; reload and edit';end if;
 else
  update commerce_lab.coupons set kind=k,value=v,min_subtotal=minval,max_discount=maxval,starts_on=startday,ends_on=endday,max_uses=uses,per_buyer_limit=buyeruses,
   active=enabled,revision=revision+1 where workspace=w and code=c and revision=expected_revision returning revision into new_revision;
  if not found then raise exception 'Coupon changed; reload and review';end if;
 end if;
 res:=jsonb_build_object('code',c,'revision',new_revision);
 insert into commerce_lab.actions(workspace,request_key,kind,fingerprint,result,actor_id) values(w,p_key,'coupon_save',fp,res,u);
 return res;
end $$;

-- Checkout must not silently replace an option if the seller changes variant metadata.
-- Grouped SKU metadata must match the displayed cart/checkout fields exactly.
-- Missing fields remain compatible for legacy ungrouped SKUs.
create function commerce_lab.assert_checkout_variants(w uuid,p_items jsonb) returns void
language plpgsql stable set search_path='' as $$
declare line jsonb;p commerce_lab.products%rowtype;
begin
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Invalid cart';end if;
 if jsonb_array_length(p_items) not between 1 and 20 or length(p_items::text)>20000 then raise exception 'Invalid cart';end if;
 for line in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(line) is distinct from 'object' or coalesce(line->>'id','') !~ '^[0-9]{1,9}$' then raise exception 'Invalid cart item';end if;
  select * into p from commerce_lab.products where workspace=w and id=(line->>'id')::integer and active and deleted_at is null;
  if not found then raise exception 'Price or stock changed; review cart';end if;
  if exists(select 1 from jsonb_each(line) e(k,v) where k in ('variant_family','variant_size','variant_color') and jsonb_typeof(v) not in ('string','null')) then raise exception 'Invalid variant selection';end if;
  if (p.variant_family,p.variant_size,p.variant_color) is distinct from
    (line->>'variant_family',line->>'variant_size',line->>'variant_color') then
   raise exception 'Product variant changed; review the selected size/color before checkout';
  end if;
 end loop;
end $$;
revoke all on function commerce_lab.assert_checkout_variants(uuid,jsonb) from public,anon,authenticated;

-- Quote only for current verified buyer and active in-stock catalog SKUs.
-- Both quote and coupon checkout use the same server-authoritative calculation.
create function commerce_lab.account_coupon_quote(p_code text,p_items jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;c commerce_lab.coupons%rowtype;item jsonb;pid integer;qty integer;pr integer;
 dbprice integer;dbstock integer;seen integer[]:='{}';subtotal bigint:=0;discount bigint;today date:=timezone('Asia/Dhaka',now())::date;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Customer access required' using errcode='42501';end if;
 if p_code is null or length(p_code)>40 or upper(btrim(p_code)) !~ '^[A-Z0-9][A-Z0-9_-]{2,19}$' then raise exception 'Enter a valid coupon code';end if;
 if not exists(select 1 from commerce_lab.workspaces where id=w and expires_at>now()) then raise exception 'Account store unavailable';end if;
 select * into c from commerce_lab.coupons where workspace=w and code=upper(btrim(p_code)) and active and starts_on<=today and ends_on>=today;
 if not found then raise exception 'Coupon unavailable or expired';end if;
 if (select count(*) from commerce_lab.orders where workspace=w and coupon_code=c.code)>=c.max_uses or
    (select count(*) from commerce_lab.orders where workspace=w and coupon_code=c.code and owner_id=u)>=c.per_buyer_limit then raise exception 'Coupon usage limit reached';end if;
 perform commerce_lab.assert_checkout_variants(w,p_items);
 for item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'id','') !~ '^[0-9]{1,9}$' or
    coalesce(item->>'quantity','') !~ '^[0-9]{1,2}$' or coalesce(item->>'price','') !~ '^[0-9]{1,9}$' then raise exception 'Invalid cart item';end if;
  pid:=(item->>'id')::integer;qty:=(item->>'quantity')::integer;pr:=(item->>'price')::integer;
  if qty not between 1 and 99 or pid=any(seen) then raise exception 'Invalid or duplicate cart item';end if;
  seen:=array_append(seen,pid);
  select price,stock into dbprice,dbstock from commerce_lab.products where workspace=w and id=pid and active and deleted_at is null;
  if not found or dbstock<qty or dbprice<>pr then raise exception 'Price or stock changed; review cart';end if;
  subtotal:=subtotal+dbprice::bigint*qty;
 end loop;
 if subtotal<c.min_subtotal then raise exception 'Cart subtotal is below coupon minimum';end if;
 discount:=case when c.kind='percent' then (subtotal*c.value)/100 else c.value end;
 discount:=least(discount,subtotal,coalesce(c.max_discount,subtotal));
 if discount<=0 then raise exception 'Coupon does not discount this cart';end if;
 return jsonb_build_object('coupon_code',c.code,'coupon_revision',c.revision,'subtotal',subtotal,'discount_amount',discount,
   'item_total',subtotal-discount);
end $$;

-- Rename the exact Phase 1 implementation instead of modifying it. Only the
-- private wrapper below can invoke it; existing public RPC is rebound to the wrapper.
alter function commerce_lab.account_action(text,jsonb,uuid) rename to phase1_account_action;
revoke all on function commerce_lab.phase1_account_action(text,jsonb,uuid) from public,anon,authenticated;

create function commerce_lab.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;prior commerce_lab.actions%rowtype;fp text; quote jsonb;res jsonb;oid bigint;discount bigint;
 has_coupon boolean;
begin
 if p_action is distinct from 'checkout' then
  return commerce_lab.phase1_account_action(p_action,p_data,p_key);
 end if;
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Customer access required' using errcode='42501';end if;
 if p_key is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>150000 then raise exception 'Invalid request';end if;
 has_coupon:=p_data ?| array['coupon_code','coupon_revision','discount_quote'];
 if has_coupon and (p_data->'fulfillment_version' is distinct from '1'::jsonb or p_data->>'payment_method' is distinct from 'cod_preview') then raise exception 'Coupons are for sample COD only';end if;
 -- Lock before checking variants or calculating coupon quote. The same lock
 -- serializes SKU changes, stock checks, coupon admin and usage/redemption.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if not has_coupon then
  -- Original successful requests replay through the Phase 1 implementation,
  -- which validates request ownership/fingerprint and returns the captured order.
  -- Do not compare its historical variant against the current catalog.
  if not found then perform commerce_lab.assert_checkout_variants(w,p_data->'items');end if;
  return commerce_lab.phase1_account_action(p_action,p_data,p_key);
 end if;
 fp:=commerce_lab.hash_token('phase2:coupon-checkout:'||p_data::text);
 if prior.request_key is not null then
  if prior.actor_id is distinct from u then raise exception 'Request key unavailable' using errcode='42501';end if;
  if prior.fingerprint<>fp then raise exception 'Request key reused with different data';end if;
  return prior.result;
 end if;
 quote:=commerce_lab.account_coupon_quote(p_data->>'coupon_code',p_data->'items');
 if p_data->'coupon_revision' is distinct from quote->'coupon_revision' or p_data->'discount_quote' is distinct from quote->'discount_amount' then raise exception 'Coupon changed; apply the coupon again before checkout';end if;
 -- Phase 1 verifies address, fee, price, stock, order limits and the preview acknowledgement.
 res:=commerce_lab.phase1_account_action(p_action,p_data-'coupon_code'-'coupon_revision'-'discount_quote',p_key);
 oid:=(res->>'order_id')::bigint;discount:=(quote->>'discount_amount')::bigint;
 if (res->>'total')::bigint is distinct from (quote->>'subtotal')::bigint then raise exception 'Cart changed; review coupon';end if;
 update commerce_lab.orders set coupon_code=quote->>'coupon_code',discount_amount=discount
 where workspace=w and id=oid and owner_id=u and fulfillment_version=1 and coupon_code is null;
 if not found then raise exception 'Coupon order initialization failed';end if;
 res:=res||jsonb_build_object('coupon_code',quote->>'coupon_code','discount_amount',discount,'total_due',(res->>'total_due')::bigint-discount);
 update commerce_lab.actions set fingerprint=fp,result=res where workspace=w and request_key=p_key and actor_id=u;
 if not found then raise exception 'Coupon receipt initialization failed';end if;
 return res;
end $$;
-- Every successfully created order consumes one use. Cancel/return/refund keep the
-- captured discount & usage; no new redemption can be reserved by repeatedly cancelling.

create or replace function public.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language sql security invoker set search_path='' as $$ select commerce_lab.account_action(p_action,p_data,p_key) $$;
create function public.account_coupons() returns jsonb
language sql stable security invoker set search_path='' as $$ select commerce_lab.account_coupons() $$;
create function public.account_coupon_save(p_data jsonb,p_key uuid) returns jsonb
language sql security invoker set search_path='' as $$ select commerce_lab.account_coupon_save(p_data,p_key) $$;
create function public.account_coupon_quote(p_code text,p_items jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$ select commerce_lab.account_coupon_quote(p_code,p_items) $$;
revoke all on function commerce_lab.account_action(text,jsonb,uuid),public.account_action(text,jsonb,uuid),
 commerce_lab.account_coupons(),public.account_coupons(),
 commerce_lab.account_coupon_save(jsonb,uuid),public.account_coupon_save(jsonb,uuid),
 commerce_lab.account_coupon_quote(text,jsonb),public.account_coupon_quote(text,jsonb) from public,anon,authenticated;
grant execute on function commerce_lab.account_action(text,jsonb,uuid),public.account_action(text,jsonb,uuid),
 commerce_lab.account_coupons(),public.account_coupons(),
 commerce_lab.account_coupon_save(jsonb,uuid),public.account_coupon_save(jsonb,uuid),
 commerce_lab.account_coupon_quote(text,jsonb),public.account_coupon_quote(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
