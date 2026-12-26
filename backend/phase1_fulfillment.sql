-- Phase 1 demo only. No actual courier, money or delivery; historical orders are preserved.
-- Deploy this additive migration before new frontend. No new table or grants.
begin;
alter table commerce_lab.orders
 add column if not exists fulfillment_version integer not null default 0 check(fulfillment_version in (0,1)),
 add column if not exists fulfillment_status text check(fulfillment_status in ('pending','confirmed','packed','shipped','delivered','cancelled','return_requested','returned')),
 add column if not exists delivery_fee bigint not null default 0 check(delivery_fee between 0 and 100000),
 add column if not exists tracking_number text,
 add column if not exists courier_name text,
 add column if not exists refund_status text not null default 'none' check(refund_status in ('none','pending_preview','refunded_preview')),
 add column if not exists fulfillment_events jsonb not null default '[]'::jsonb check(jsonb_typeof(fulfillment_events)='array');
-- Preserve existing preview checkout validation and legacy clients exactly.
create or replace function commerce_lab.legacy_preview_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;res jsonb;addr jsonb;
nm text;phone text;district text;area text;street text;postal text;notes text;method text;
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 if p_action='checkout' then
  if r<>'buyer' then raise exception 'Action not allowed for role' using errcode='42501'; end if;
  addr:=p_data->'delivery_address'; method:=p_data->>'payment_method';
  if jsonb_typeof(addr) is distinct from 'object' or method is null or method not in ('cod_preview','online_preview') or (method='online_preview' and p_data->>'simulation_result' is distinct from 'approved') or p_data->'preview_ack' is distinct from 'true'::jsonb then
   raise exception 'Complete delivery details and acknowledge preview checkout';
  end if;
  nm:=btrim(addr->>'name');phone:=btrim(addr->>'phone');district:=btrim(addr->>'district');area:=btrim(addr->>'area');street:=btrim(addr->>'street');
  postal:=coalesce(btrim(addr->>'postal'),'');notes:=coalesce(btrim(addr->>'notes'),'');
  if nm is null or length(nm) not between 2 and 100 or phone is null or phone !~ '^01[3-9][0-9]{8}$' or district is null or not(district=any(array['Bagerhat','Bandarban','Barguna','Barishal','Bhola','Bogura','Brahmanbaria','Chandpur','Chattogram','Chuadanga','Cox’s Bazar','Cumilla','Dhaka','Dinajpur','Faridpur','Feni','Gaibandha','Gazipur','Gopalganj','Habiganj','Jamalpur','Jashore','Jhalokati','Jhenaidah','Joypurhat','Khagrachhari','Khulna','Kishoreganj','Kurigram','Kushtia','Lakshmipur','Lalmonirhat','Madaripur','Magura','Manikganj','Meherpur','Moulvibazar','Munshiganj','Mymensingh','Naogaon','Narail','Narayanganj','Narsingdi','Natore','Netrokona','Nilphamari','Noakhali','Pabna','Panchagarh','Patuakhali','Pirojpur','Rajbari','Rajshahi','Rangamati','Rangpur','Satkhira','Shariatpur','Sherpur','Sirajganj','Sunamganj','Sylhet','Tangail','Thakurgaon','Chapainawabganj']))
   or area is null or length(area) not between 2 and 100 or street is null or length(street) not between 5 and 250 or postal !~ '^([0-9]{4})?$' or length(notes)>200 then
   raise exception 'Invalid recipient, Bangladesh mobile number, or delivery address';
  end if;
  addr:=jsonb_build_object('name',nm,'phone',phone,'district',district,'area',area,'street',street,'postal',postal,'notes',notes);
  -- Use the existing atomic, stock-validating, idempotent order procedure.
  -- Keep full checkout payload in its request fingerprint, never in the audit result.
  res:=commerce_lab.perform_action(w,r,u,n,p_action,jsonb_build_object('items',p_data->'items','delivery_address',addr,'payment_method',method,'simulation_result',case when method='online_preview' then 'approved' else null end,'preview_ack',true),p_key);
  update commerce_lab.orders set delivery_address=addr,payment_method=method
    where workspace=w and owner_id=u and id=(res->>'order_id')::bigint and delivery_address is null;
  return res;
 end if;
 return commerce_lab.perform_action(w,r,u,n,p_action,p_data,p_key);
end $$;
revoke all on function commerce_lab.legacy_preview_action(text,jsonb,uuid) from public,anon,authenticated;

create or replace function commerce_lab.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;o commerce_lab.orders%rowtype;
 prior commerce_lab.actions%rowtype; fp text; res jsonb; oid bigint;
 fee bigint; next_state text; next_legacy text; event_name text;
 v2_checkout boolean; phase_action boolean; v_paid boolean; v_refund text;
 v_tracking text; v_courier text; restock boolean:=false;
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 if p_action is null or p_key is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>150000 then raise exception 'Invalid request';end if;

 v2_checkout:=p_action='checkout' and coalesce(p_data->'fulfillment_version'='1'::jsonb,false);
 phase_action:=p_action in ('confirm','cancel','pay','pack','ship','deliver','buyer_cancel','request_return','receive_return','refund_preview');
 if not v2_checkout and not phase_action then
  if p_action='checkout' and p_data ? 'fulfillment_version' then raise exception 'Unsupported checkout version';end if;
  return commerce_lab.legacy_preview_action(p_action,p_data,p_key);
 end if;

 -- Serialize order transitions with legacy checkout/product edits, and check replay
 -- before any validation depending on mutable stock or status.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 if phase_action then
  oid:=(p_data->>'order_id')::bigint;
  select * into o from commerce_lab.orders where workspace=w and id=oid and (r='admin' or owner_id=u);
  if not found then raise exception 'Order unavailable' using errcode='42501';end if;
  if o.fulfillment_version=0 then
   if p_action not in ('confirm','cancel','pay') then raise exception 'Legacy preview order: fulfillment not available';end if;
   return commerce_lab.legacy_preview_action(p_action,p_data,p_key);
  end if;
 end if;
 fp:=commerce_lab.hash_token('phase1:'||p_action||':'||p_data::text);
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
  if prior.actor_id is distinct from u then raise exception 'Request key unavailable' using errcode='42501';end if;
  if prior.fingerprint<>fp then raise exception 'Request key reused with different data';end if;
  return prior.result;
 end if;
 if (select count(*) from commerce_lab.actions where workspace=w)>=1000 then raise exception 'Demo action limit reached';end if;

 if v2_checkout then
  if r<>'buyer' or p_data->>'payment_method' is distinct from 'cod_preview' then raise exception 'Phase 1 supports sample COD only' using errcode='42501';end if;
  fee:=case when btrim(p_data->'delivery_address'->>'district')='Dhaka' then 60 else 120 end;
  if p_data->'delivery_fee_quote' is distinct from to_jsonb(fee) then raise exception 'Delivery quote changed; review checkout';end if;
  -- Legacy validation + atomic price/stock checks create the single order and idempotency receipt.
  res:=commerce_lab.legacy_preview_action(p_action,p_data,p_key);
  oid:=(res->>'order_id')::bigint;
  update commerce_lab.orders set fulfillment_version=1,fulfillment_status='pending',delivery_fee=fee,
   fulfillment_events=jsonb_build_array(jsonb_build_object('event','pending','at',now()))
   where workspace=w and id=oid and owner_id=u and fulfillment_version=0;
  if not found then raise exception 'Order initialization failed';end if;
  res:=res||jsonb_build_object('delivery_fee',fee,'total_due',(res->>'total')::bigint+fee,'fulfillment_status','pending');
  update commerce_lab.actions set fingerprint=fp,result=res where workspace=w and request_key=p_key and actor_id=u;
  return res;
 end if;

 if r='buyer' and p_action not in ('buyer_cancel','request_return') or r='admin' and p_action in ('buyer_cancel','request_return') then
  raise exception 'Action not allowed for role' using errcode='42501';
 end if;
 next_state:=o.fulfillment_status;next_legacy:=o.status;v_paid:=o.paid;v_refund:=o.refund_status;
 v_tracking:=o.tracking_number;v_courier:=o.courier_name;
 if p_action='confirm' and o.fulfillment_status='pending' then next_state:='confirmed';next_legacy:='confirmed';
 elsif p_action='pack' and o.fulfillment_status='confirmed' then next_state:='packed';
 elsif p_action='ship' and o.fulfillment_status='packed' then
  next_state:='shipped';v_courier:='SalesSathi demo courier';v_tracking:='DEMO-'||oid::text;
 elsif p_action='deliver' and o.fulfillment_status='shipped' then next_state:='delivered';
 elsif p_action='pay' and o.fulfillment_status='delivered' and not o.paid then v_paid:=true;event_name:='cod_recorded_preview';
 elsif (p_action='cancel' and o.fulfillment_status in ('pending','confirmed','packed')) or
       (p_action='buyer_cancel' and o.fulfillment_status in ('pending','confirmed')) then
  next_state:='cancelled';next_legacy:='cancelled';restock:=true;
 elsif p_action='request_return' and o.fulfillment_status='delivered' then next_state:='return_requested';
 elsif p_action='receive_return' and o.fulfillment_status in ('return_requested','shipped') then
  if jsonb_typeof(p_data->'restock') is distinct from 'boolean' then raise exception 'Specify whether returned items are saleable';end if;
  next_state:='returned';next_legacy:='cancelled';restock:=(p_data->>'restock')::boolean;
  v_refund:=case when o.paid then 'pending_preview' else 'none' end;v_paid:=false;
 elsif p_action='refund_preview' and o.fulfillment_status='returned' and o.refund_status='pending_preview' then
  v_refund:='refunded_preview';event_name:='refund_recorded_preview';
 else raise exception 'Order state does not allow this action';
 end if;

 if restock then
  update commerce_lab.products prod set stock=prod.stock+i.quantity,revision=prod.revision+1
  from commerce_lab.order_items i where prod.workspace=w and i.workspace=w and i.order_id=oid and prod.id=i.product_id;
 end if;
 if event_name is null then event_name:=next_state;end if;
 update commerce_lab.orders set status=next_legacy,fulfillment_status=next_state,paid=v_paid,refund_status=v_refund,
  tracking_number=v_tracking,courier_name=v_courier,fulfillment_events=fulfillment_events||
   jsonb_build_array(jsonb_build_object('event',event_name,'at',now()))
  where workspace=w and id=oid;
 res:=jsonb_build_object('order_id',oid,'action',p_action,'fulfillment_status',next_state);
 insert into commerce_lab.actions(workspace,request_key,kind,fingerprint,result,actor_id)
  values(w,p_key,p_action,fp,res,u);
 return res;
end $$;
-- Existing authenticated wrapper and private function privileges remain unchanged.
revoke all on function commerce_lab.account_action(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.account_action(text,jsonb,uuid) to authenticated;
create or replace function commerce_lab.account_orders() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 return coalesce((select jsonb_agg(to_jsonb(o)-'workspace'-'owner_id'||jsonb_build_object('items',
  coalesce((select jsonb_agg(to_jsonb(i)-'workspace'-'order_id' order by i.product_id)
   from commerce_lab.order_items i where i.workspace=w and i.order_id=o.id),'[]'::jsonb)) order by o.id desc)
  from commerce_lab.orders o where o.workspace=w and (r='admin' or o.owner_id=u)),'[]'::jsonb);
end $$;
create or replace function public.account_orders() returns jsonb
language sql stable security invoker set search_path='' as $$ select commerce_lab.account_orders() $$;
revoke all on function commerce_lab.account_orders(),public.account_orders() from public,anon,authenticated;
grant execute on function commerce_lab.account_orders(),public.account_orders() to authenticated;
notify pgrst,'reload schema';
commit;
