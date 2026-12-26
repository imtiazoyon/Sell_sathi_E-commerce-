-- Additive Owner Agent approval guard. Preserves existing admin order transitions,
-- including idempotency, stock/restock, sample courier, and no real money.
begin;
create function commerce_lab.account_agent_order(p_action text,p_data jsonb,p_expected jsonb,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid; r text; u uuid; o commerce_lab.orders%rowtype; oid bigint;
  prior commerce_lab.actions%rowtype; current_state jsonb; delegated jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market admin access required' using errcode='42501';end if;
 if p_action is null or p_action not in ('confirm','cancel','pay','pack','ship','deliver','receive_return','refund_preview')
    or p_key is null or jsonb_typeof(p_data) is distinct from 'object'
    or jsonb_typeof(p_expected) is distinct from 'object'
    or length(p_data::text)>2000 or length(p_expected::text)>10000
    or coalesce(p_data->>'order_id','') !~ '^[1-9][0-9]{0,15}$' then
  raise exception 'Invalid Agent order approval';end if;
 if exists(select 1 from jsonb_object_keys(p_data) q(k)
    where k not in ('order_id','restock')) or
    (p_action='receive_return' and jsonb_typeof(p_data->'restock') is distinct from 'boolean')
    or (p_action<>'receive_return' and p_data ? 'restock') then
  raise exception 'Invalid Agent order approval';end if;
 oid:=(p_data->>'order_id')::bigint;
 -- All Market checkout, order, and product mutations serialize on this row.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Market store unavailable';end if;
 select * into o from commerce_lab.orders where workspace=w and id=oid;
 if not found then raise exception 'Order unavailable' using errcode='42501';end if;
 -- The expected snapshot is included in the existing action fingerprint.
 -- A retry after a response was lost may return its matching prior receipt.
 delegated:=p_data||jsonb_build_object('_agent_expected',p_expected);
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
  if prior.actor_id is distinct from u or prior.kind is distinct from p_action
    then raise exception 'Request key unavailable' using errcode='42501';end if;
  return commerce_lab.account_action(p_action,delegated,p_key);
 end if;
 current_state:=jsonb_build_object(
  'status',o.status,'paid',o.paid,'fulfillment_version',o.fulfillment_version,
  'fulfillment_status',o.fulfillment_status,'refund_status',o.refund_status,
  'fulfillment_events',o.fulfillment_events);
 if p_expected is distinct from current_state then raise exception 'Order changed; reload and review';end if;
 return commerce_lab.account_action(p_action,delegated,p_key);
end $$;
create function public.account_agent_order(p_action text,p_data jsonb,p_expected jsonb,p_key uuid)
returns jsonb language sql security invoker set search_path=''
as $$select commerce_lab.account_agent_order(p_action,p_data,p_expected,p_key)$$;
revoke all on function commerce_lab.account_agent_order(text,jsonb,jsonb,uuid),public.account_agent_order(text,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.account_agent_order(text,jsonb,jsonb,uuid),public.account_agent_order(text,jsonb,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
