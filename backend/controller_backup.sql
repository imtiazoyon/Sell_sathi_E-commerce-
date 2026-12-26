-- Read-only, privacy-minimized operational recovery snapshot. Never a live restore API.
-- Market account store remains authoritative. Actor IDs, credentials, buyer PII,
-- image bytes/URLs, expense descriptions, message bodies and audit payloads are excluded.
begin;
create function commerce_lab.controller_backup_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid; r text; u uuid; result jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if u is null or w is null or r is distinct from 'admin' then
  raise exception 'Market administrator required' using errcode='42501';
 end if;
 -- All selected relations use the same statement snapshot and verified workspace.
 -- Never silently truncate a backup. A store exceeding these pilot bounds requires
 -- a project-level backup rather than a deceptively incomplete operational export.
 if (select count(*) from commerce_lab.products where workspace=w)>2000
  or (select count(*) from commerce_lab.orders where workspace=w)>10000
  or (select count(*) from commerce_lab.order_items where workspace=w)>50000
  or (select count(*) from commerce_lab.business_expenses where workspace=w)>5000
  or (select count(*) from commerce_lab.coupons where workspace=w)>1000 then
  raise exception 'Recovery export limit exceeded; use project backup' using errcode='22023';
 end if;
 result:=jsonb_build_object(
  'format','salessathi.market.recovery','version',1,'exported_at',now(),'workspace',w,
  'products',coalesce((select jsonb_agg(jsonb_build_object(
   'id',p.id,'title',p.title,'category',p.category,'price',p.price,'stock',p.stock,
   'rating',p.rating,'discount',p.discount,'description',p.description,'active',p.active,
   'deleted_at',p.deleted_at,'revision',p.revision,'variant_family',p.variant_family,
   'variant_size',p.variant_size,'variant_color',p.variant_color
  ) order by p.id) from commerce_lab.products p where p.workspace=w),'[]'::jsonb),
  'orders',coalesce((select jsonb_agg(jsonb_build_object(
   'id',o.id::text,'status',o.status,'paid',o.paid,'total',o.total,'created_at',o.created_at,
   'payment_method',o.payment_method,'fulfillment_version',o.fulfillment_version,
   'fulfillment_status',o.fulfillment_status,'delivery_fee',o.delivery_fee,'refund_status',o.refund_status,
   'coupon_code',o.coupon_code,'discount_amount',o.discount_amount,'source_channel',o.source_channel
  ) order by o.id) from commerce_lab.orders o where o.workspace=w),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object(
   'order_id',i.order_id::text,'product_id',i.product_id,'title',i.title,'quantity',i.quantity,
   'price',i.price,'variant_family',i.variant_family,'variant_size',i.variant_size,'variant_color',i.variant_color
  ) order by i.order_id,i.product_id) from commerce_lab.order_items i where i.workspace=w),'[]'::jsonb),
  'costs',coalesce((select jsonb_agg(jsonb_build_object(
   'product_id',c.product_id,'unit_cost',c.unit_cost,'revision',c.revision,'updated_at',c.updated_at
  ) order by c.product_id) from commerce_lab.product_costs c where c.workspace=w),'[]'::jsonb),
  'order_costs',coalesce((select jsonb_agg(jsonb_build_object(
   'order_id',c.order_id::text,'product_id',c.product_id,'unit_cost',c.unit_cost,'captured_at',c.captured_at
  ) order by c.order_id,c.product_id) from commerce_lab.order_cost_snapshots c where c.workspace=w),'[]'::jsonb),
  'expenses',coalesce((select jsonb_agg(jsonb_build_object(
   'expense_date',e.expense_date,'category',e.category,'amount',e.amount,'created_at',e.created_at,'voided_at',e.voided_at
  ) order by e.expense_date,e.created_at,e.id) from commerce_lab.business_expenses e where e.workspace=w),'[]'::jsonb),
  'coupons',coalesce((select jsonb_agg(jsonb_build_object(
   'code',c.code,'kind',c.kind,'value',c.value,'min_subtotal',c.min_subtotal,'max_discount',c.max_discount,
   'starts_on',c.starts_on,'ends_on',c.ends_on,'max_uses',c.max_uses,'per_buyer_limit',c.per_buyer_limit,
   'active',c.active,'revision',c.revision,'created_at',c.created_at
  ) order by c.code) from commerce_lab.coupons c where c.workspace=w),'[]'::jsonb),
  'ai_instructions',commerce_lab.ai_instructions_read(w)
 );
 if pg_catalog.octet_length(result::text)>8388608 then
  raise exception 'Recovery export size exceeded; use project backup' using errcode='22023';
 end if;
 return result;
end $$;

create function public.controller_backup_snapshot() returns jsonb
language sql stable security invoker set search_path='' as $$
 select commerce_lab.controller_backup_snapshot()
$$;
revoke all on function commerce_lab.controller_backup_snapshot(),public.controller_backup_snapshot() from public,anon,authenticated;
grant execute on function commerce_lab.controller_backup_snapshot(),public.controller_backup_snapshot() to authenticated;
commit;
