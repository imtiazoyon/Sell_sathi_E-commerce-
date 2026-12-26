-- Controller AI instructions: only constrained presentation preferences; no prompt text or new capabilities.
-- All values are private to the verified account store. A model never writes these settings.
begin;
create function commerce_lab.ai_instruction_defaults() returns jsonb
language sql immutable security invoker set search_path='' as $$
 select '{"language":"auto","tone":"natural","detail":"balanced","layout":"spacious","next_step":"as_needed"}'::jsonb
$$;
create function commerce_lab.ai_instruction_profile_valid(p jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_typeof(p)='object'
 and p ?& array['language','tone','detail','layout','next_step']
 and p-array['language','tone','detail','layout','next_step']='{}'::jsonb
 and p->>'language' in ('auto','bn','en')
 and p->>'tone' in ('natural','friendly','professional')
 and p->>'detail' in ('balanced','brief','expanded')
 and p->>'layout' in ('spacious','paragraphs','bullets')
 and p->>'next_step' in ('as_needed','suggest'),false);
$$;
create table commerce_lab.ai_instruction_profiles(
 workspace uuid primary key references commerce_lab.account_store(workspace),
 owner_profile jsonb not null check(commerce_lab.ai_instruction_profile_valid(owner_profile)),
 customer_profile jsonb not null check(commerce_lab.ai_instruction_profile_valid(customer_profile)),
 revision integer not null check(revision>=1),
 updated_at timestamptz not null default now()
);
alter table commerce_lab.ai_instruction_profiles enable row level security;
revoke all on table commerce_lab.ai_instruction_profiles from public,anon,authenticated;
create function commerce_lab.ai_instructions_read(w uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('owner',owner_profile,'customer',customer_profile,'revision',revision)
 from commerce_lab.ai_instruction_profiles where workspace=w),
 jsonb_build_object('owner',commerce_lab.ai_instruction_defaults(),'customer',commerce_lab.ai_instruction_defaults(),'revision',0))
$$;
-- Only a verified Market administrator can save. Revision guards concurrent edits.
create function commerce_lab.market_ai_instructions_save(p_revision integer,p_owner jsonb,p_customer jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;old commerce_lab.ai_instruction_profiles%rowtype;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 if p_revision is null or p_revision<0 or coalesce(length(p_owner::text),0)>500 or coalesce(length(p_customer::text),0)>500
 or not commerce_lab.ai_instruction_profile_valid(p_owner) or not commerce_lab.ai_instruction_profile_valid(p_customer)
 then raise exception 'Invalid AI instructions' using errcode='22023';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select * into old from commerce_lab.ai_instruction_profiles where workspace=w;
 if not found then
  if p_revision<>0 then raise exception 'AI instructions changed; refresh Settings and try again' using errcode='40001';end if;
  insert into commerce_lab.ai_instruction_profiles(workspace,owner_profile,customer_profile,revision)
  values(w,p_owner,p_customer,1);
 else
  -- A replay of the same already-saved settings is harmless; a stale different edit is rejected.
  if old.owner_profile=p_owner and old.customer_profile=p_customer and (p_revision=old.revision or p_revision=old.revision-1) then
   return commerce_lab.ai_instructions_read(w);
  end if;
  if p_revision<>old.revision then raise exception 'AI instructions changed; refresh Settings and try again' using errcode='40001';end if;
  update commerce_lab.ai_instruction_profiles set owner_profile=p_owner,customer_profile=p_customer,revision=old.revision+1,updated_at=now()
  where workspace=w and revision=old.revision;
 end if;
 return commerce_lab.ai_instructions_read(w);
end $$;
create function public.market_ai_instructions_save(p_revision integer,p_owner jsonb,p_customer jsonb) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.market_ai_instructions_save(p_revision,p_owner,p_customer)$$;
revoke all on function commerce_lab.ai_instruction_defaults(),commerce_lab.ai_instruction_profile_valid(jsonb),commerce_lab.ai_instructions_read(uuid),
 commerce_lab.market_ai_instructions_save(integer,jsonb,jsonb),public.market_ai_instructions_save(integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function commerce_lab.market_ai_instructions_save(integer,jsonb,jsonb),public.market_ai_instructions_save(integer,jsonb,jsonb) to authenticated;

-- The existing owner snapshot provides profiles to the authenticated Controller with no extra request.
create or replace function commerce_lab.account_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;e text;
begin
 select wid,role,uid,display_name,email into w,r,u,n,e from commerce_lab.account_identity();
 return jsonb_build_object('role',r,'name',n,'email',e,'expires_at',null,
 'settings',(select settings from commerce_lab.workspaces where id=w),
 'products',coalesce((select jsonb_agg(to_jsonb(p)-'workspace' order by p.id) from commerce_lab.products p where workspace=w and deleted_at is null and (r='admin' or active)),'[]'::jsonb),
 'orders',coalesce((select jsonb_agg(to_jsonb(o)-'workspace'-'owner_id'||jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i)-'workspace'-'order_id' order by i.product_id) from commerce_lab.order_items i where i.workspace=w and i.order_id=o.id),'[]'::jsonb)) order by o.id desc) from commerce_lab.orders o where o.workspace=w and (r='admin' or o.owner_id=u)),'[]'::jsonb),
 'audit',case when r='admin' then coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (select kind,created_at,result from commerce_lab.actions where workspace=w order by created_at desc limit 40) q),'[]'::jsonb) else '[]'::jsonb end)
 ||case when r='admin' then jsonb_build_object('ai_instructions',commerce_lab.ai_instructions_read(w)) else '{}'::jsonb end;
end $$;

-- Immediate buyer response gets only customer presentation settings after a verified AI writer claim.
create or replace function commerce_lab.market_ai_claim(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;res jsonb;
begin
 perform commerce_lab.check_ai_writer(p_secret);
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Buyer required' using errcode='42501';end if;
 res:=commerce_lab.customer_ai_claim_ready(w,u,p_thread,p_message);
 if (res->>'claimed')::boolean is true then
  res:=res||jsonb_build_object('ai_instructions',commerce_lab.ai_instructions_read(w)->'customer');
 end if;
 return res;
end $$;
-- The scheduled claim is already secret-guarded. Add only the same customer profile, never owner settings.
create or replace function public.market_ai_due_claim(p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;res jsonb;
begin
 res:=commerce_lab.market_ai_due_claim(p_secret);
 if (res->>'claimed')::boolean is true then
  select workspace into w from commerce_lab.account_store where singleton;
  res:=res||jsonb_build_object('ai_instructions',commerce_lab.ai_instructions_read(w)->'customer');
 end if;
 return res;
end $$;
-- Preserve existing API grants explicitly. The private read helper remains inaccessible.
revoke all on function commerce_lab.account_snapshot(),commerce_lab.market_ai_claim(uuid,bigint,text),
 public.market_ai_due_claim(text) from public,anon,authenticated;
grant execute on function commerce_lab.account_snapshot(),commerce_lab.market_ai_claim(uuid,bigint,text) to authenticated;
grant execute on function public.market_ai_due_claim(text) to anon;
notify pgrst,'reload schema';
commit;
