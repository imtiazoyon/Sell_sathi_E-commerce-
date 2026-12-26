-- Read-only identity/compatibility preflight for a reviewed independent Market.
-- Apply after Controller phase 2. No storefront, user roles or data are changed.
begin;
create function commerce_lab.controller_connector_identity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid; r text; u uuid; f text; t text; oidv oid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r is distinct from 'admin' then raise exception 'Verified Market administrator required' using errcode='42501';end if;
 -- Exact public RPC contracts for the supported independent Controller surface.
 -- A missing RPC or overly broad public privilege fails the preflight.
 foreach f in array array[
  'public.account_snapshot()','public.account_action(text,jsonb,uuid)',
  'public.account_product_variant(integer,integer,text,text,text,uuid)',
  'public.account_coupons()','public.account_coupon_save(jsonb,uuid)',
  'public.market_chat_list()','public.market_chat_history(uuid,bigint)','public.market_chat_send(uuid,text,uuid)',
  'public.market_chat_mark_read(uuid,bigint)','public.market_chat_customer_history(uuid)','public.market_notification_feed()',
  'public.account_bulk_catalog(jsonb,uuid)','public.controller_cost_save(integer,integer,numeric)',
  'public.controller_expense_add(uuid,date,text,text,numeric)','public.controller_expense_void(uuid)','public.controller_finance_report(integer)','public.controller_backup_snapshot()'
 ] loop
  oidv:=pg_catalog.to_regprocedure(f)::oid;
  if oidv is null or not exists(select 1 from pg_catalog.pg_proc p where p.oid=oidv and not p.prosecdef and p.prorettype='jsonb'::pg_catalog.regtype)
   or not pg_catalog.has_function_privilege('authenticated',oidv,'EXECUTE')
   or pg_catalog.has_function_privilege('anon',oidv,'EXECUTE') then
    raise exception 'Independent Market API is incomplete or unsafe' using errcode='55000';
  end if;
 end loop;
 -- Verify key backing tables remain private and RLS-enabled. This check is
 -- not a complete security audit; provisioning review and regression are required.
 foreach t in array array['account_store','account_admins','products','orders','order_items','actions','chat_messages','chat_threads',
 'coupons','product_costs','order_cost_snapshots','business_expenses','chat_admin_reads'] loop
  oidv:=pg_catalog.to_regclass('commerce_lab.'||t)::oid;
  if oidv is null or not exists(select 1 from pg_catalog.pg_class c where c.oid=oidv and c.relrowsecurity)
   or pg_catalog.has_table_privilege('anon',oidv,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   or pg_catalog.has_table_privilege('authenticated',oidv,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'Independent Market private storage check failed' using errcode='55000';
  end if;
 end loop;
 return jsonb_build_object('protocol','salessathi-market-controller','version',1,'workspace_id',w);
end;
$$;
create function public.controller_connector_identity() returns jsonb
language sql stable security invoker set search_path='' as $$
 select commerce_lab.controller_connector_identity();
$$;
revoke all on function commerce_lab.controller_connector_identity(),public.controller_connector_identity() from public,anon,authenticated;
grant execute on function commerce_lab.controller_connector_identity(),public.controller_connector_identity() to authenticated;
notify pgrst,'reload schema';
commit;
