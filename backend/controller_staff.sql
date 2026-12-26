-- Market staff remain verified buyer accounts in existing APIs. Separate,
-- explicitly scoped read-only portal; never insert in account_admins.
begin;
create table commerce_lab.controller_staff_members(
 workspace uuid not null references commerce_lab.workspaces(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 verified_email text not null check(length(verified_email) between 3 and 254),
 inventory_read boolean not null,
 orders_read boolean not null,
 active boolean not null default true,
 revision integer not null default 1 check(revision>0),
 changed_at timestamptz not null default now(),
 primary key(workspace,user_id),
 check(not active or inventory_read or orders_read)
);
create table commerce_lab.controller_staff_events(
 id bigint generated always as identity primary key,
 workspace uuid not null references commerce_lab.workspaces(id),
 actor_id uuid not null,
 target_id uuid not null,
 actor_email text not null,
 target_email text not null,
 kind text not null check(kind in ('grant','update','revoke','portal_read')),
 inventory_read boolean not null,
 orders_read boolean not null,
 created_at timestamptz not null default now()
);
create index controller_staff_events_recent_idx on commerce_lab.controller_staff_events(workspace,id desc);
create index controller_staff_events_actor_idx on commerce_lab.controller_staff_events(workspace,actor_id,kind,created_at desc);
alter table commerce_lab.controller_staff_members enable row level security;
alter table commerce_lab.controller_staff_events enable row level security;
revoke all on commerce_lab.controller_staff_members,commerce_lab.controller_staff_events from public,anon,authenticated;

create function commerce_lab.controller_staff_owner_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;members jsonb;events jsonb;actions jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.active desc,q.email),'[]'::jsonb) into members from (
  select m.user_id,m.verified_email as email,m.active,m.inventory_read,m.orders_read,m.revision,m.changed_at,
   (a.email_confirmed_at is not null and lower(a.email)=m.verified_email and not exists(select 1 from commerce_lab.account_admins x where x.user_id=m.user_id)) as account_eligible
  from commerce_lab.controller_staff_members m join auth.users a on a.id=m.user_id where m.workspace=w
 )q;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]'::jsonb) into events from (
  select e.id,e.kind,e.created_at,e.inventory_read,e.orders_read,
   e.actor_email as actor,e.target_email as target
  from commerce_lab.controller_staff_events e
  where e.workspace=w order by e.id desc limit 100
 )q;
 -- Historical commerce actions, actor if recorded. No customer identity or
 -- action payload (which may contain contacts/addresses) leaves this function.
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into actions from (
  select a.kind,a.created_at,case when exists(select 1 from commerce_lab.account_admins x where x.user_id=a.actor_id)
   then (select z.email from auth.users z where z.id=a.actor_id) else 'Customer / system' end as actor
  from commerce_lab.actions a where a.workspace=w order by a.created_at desc limit 100
 )q;
 return jsonb_build_object('members',members,'staff_events',events,'commerce_actions',actions);
end $$;

create function commerce_lab.controller_staff_save(p_email text,p_inventory boolean,p_orders boolean,p_revision integer,p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;target uuid;email_value text;actor_email_value text;m commerce_lab.controller_staff_members%rowtype;kind_value text;
begin
 select wid,role,uid,email into w,r,u,actor_email_value from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 email_value:=lower(btrim(p_email));
 if email_value is null or length(email_value) not between 3 and 254 or email_value !~ '^[^[:space:]@]+@[^[:space:]@]+$'
  or p_inventory is null or p_orders is null or not(p_inventory or p_orders) then raise exception 'Enter an existing verified staff email and at least one permission';end if;
 -- Owner grants only to an existing verified account. No external email,
 -- invitation, password handling or administrator elevation.
 if (select count(*) from auth.users a where lower(a.email)=email_value and a.email_confirmed_at is not null)<>1 then raise exception 'Existing verified staff account not available';end if;
 select a.id into target from auth.users a where lower(a.email)=email_value and a.email_confirmed_at is not null;
 if p_user is not null and target<>p_user then raise exception 'Staff account changed; review the exact account';end if;
 if target=u or exists(select 1 from commerce_lab.account_admins where user_id=target) then raise exception 'Administrators cannot be assigned a staff role';end if;
 -- Ecosystem uses one Market workspace; lock the same workspace for writes.
 perform 1 from commerce_lab.workspaces where id=w for update;
 select * into m from commerce_lab.controller_staff_members where workspace=w and user_id=target for update;
 if found then
  if p_user is distinct from m.user_id or p_revision is distinct from m.revision then raise exception 'Staff permissions changed; reload and review';end if;
  if m.active and m.inventory_read=p_inventory and m.orders_read=p_orders and m.verified_email=email_value then return jsonb_build_object('revision',m.revision,'unchanged',true);end if;
  if not m.active and (select count(*) from commerce_lab.controller_staff_members where workspace=w and active)>=20 then raise exception 'Demo staff limit reached';end if;
  kind_value:=case when m.active then 'update' else 'grant' end;
  update commerce_lab.controller_staff_members set verified_email=email_value,inventory_read=p_inventory,orders_read=p_orders,active=true,revision=revision+1,changed_at=now() where workspace=w and user_id=target returning * into m;
 else
  if p_revision is not null or p_user is not null then raise exception 'Staff permissions changed; reload and review';end if;
  if (select count(*) from commerce_lab.controller_staff_members where workspace=w)>=100 or (select count(*) from commerce_lab.controller_staff_members where workspace=w and active)>=20 then raise exception 'Demo staff limit reached';end if;
  kind_value:='grant';
  insert into commerce_lab.controller_staff_members(workspace,user_id,verified_email,inventory_read,orders_read) values(w,target,email_value,p_inventory,p_orders) returning * into m;
 end if;
 insert into commerce_lab.controller_staff_events(workspace,actor_id,target_id,actor_email,target_email,kind,inventory_read,orders_read) values(w,u,target,actor_email_value,m.verified_email,kind_value,p_inventory,p_orders);
 return jsonb_build_object('revision',m.revision,'active',m.active);
end $$;

create function commerce_lab.controller_staff_revoke(p_user uuid,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;actor_email_value text;m commerce_lab.controller_staff_members%rowtype;
begin
 select wid,role,uid,email into w,r,u,actor_email_value from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market administrator required' using errcode='42501';end if;
 perform 1 from commerce_lab.workspaces where id=w for update;
 select * into m from commerce_lab.controller_staff_members where workspace=w and user_id=p_user for update;
 if not found or p_revision is distinct from m.revision then raise exception 'Staff permissions changed; reload and review';end if;
 if not m.active then return jsonb_build_object('revision',m.revision,'unchanged',true);end if;
 update commerce_lab.controller_staff_members set active=false,revision=revision+1,changed_at=now() where workspace=w and user_id=p_user returning * into m;
 insert into commerce_lab.controller_staff_events(workspace,actor_id,target_id,actor_email,target_email,kind,inventory_read,orders_read) values(w,u,p_user,actor_email_value,m.verified_email,'revoke',m.inventory_read,m.orders_read);
 return jsonb_build_object('revision',m.revision,'active',false);
end $$;

create function commerce_lab.controller_staff_portal() returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;email_value text;m commerce_lab.controller_staff_members%rowtype;products jsonb:='[]';orders jsonb:='[]';
begin
 select wid,role,uid,email into w,r,u,email_value from commerce_lab.account_identity();
 -- Lock the membership to serialize concurrent revoke/update with a read.
 select * into m from commerce_lab.controller_staff_members where workspace=w and user_id=u and active and verified_email=lower(email_value) for update;
 if r<>'buyer' or not found then raise exception 'Active Market staff access required' using errcode='42501';end if;
 if m.inventory_read then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into products from (
   select p.id,p.title,p.category,p.stock,p.active from commerce_lab.products p
   where p.workspace=w and p.deleted_at is null order by p.id limit 550
  )q;
 end if;
 if m.orders_read then
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]'::jsonb) into orders from (
   select o.id,o.created_at,o.status,o.fulfillment_status,
    coalesce((select sum(i.quantity) from commerce_lab.order_items i where i.workspace=w and i.order_id=o.id),0) as item_quantity
   from commerce_lab.orders o where o.workspace=w order by o.id desc limit 100
  )q;
 end if;
 -- Audit a successful scoped read at most once per user per hour. Grant /
 -- revoke / update events are logged separately on every actual change.
 if not exists(select 1 from commerce_lab.controller_staff_events e where e.workspace=w and e.actor_id=u and e.kind='portal_read'
   and e.created_at>now()-interval '1 hour' and e.inventory_read=m.inventory_read and e.orders_read=m.orders_read) then
  insert into commerce_lab.controller_staff_events(workspace,actor_id,target_id,actor_email,target_email,kind,inventory_read,orders_read) values(w,u,u,m.verified_email,m.verified_email,'portal_read',m.inventory_read,m.orders_read);
 end if;
 return jsonb_build_object('inventory_read',m.inventory_read,'orders_read',m.orders_read,'products',products,'orders',orders);
end $$;

create function public.controller_staff_owner_list() returns jsonb language sql stable security invoker set search_path='' as $$select commerce_lab.controller_staff_owner_list()$$;
create function public.controller_staff_save(p_email text,p_inventory boolean,p_orders boolean,p_revision integer,p_user uuid) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.controller_staff_save(p_email,p_inventory,p_orders,p_revision,p_user)$$;
create function public.controller_staff_revoke(p_user uuid,p_revision integer) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.controller_staff_revoke(p_user,p_revision)$$;
create function public.controller_staff_portal() returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.controller_staff_portal()$$;
revoke all on function commerce_lab.controller_staff_owner_list(),commerce_lab.controller_staff_save(text,boolean,boolean,integer,uuid),commerce_lab.controller_staff_revoke(uuid,integer),commerce_lab.controller_staff_portal(),
 public.controller_staff_owner_list(),public.controller_staff_save(text,boolean,boolean,integer,uuid),public.controller_staff_revoke(uuid,integer),public.controller_staff_portal() from public,anon,authenticated;
grant execute on function commerce_lab.controller_staff_owner_list(),commerce_lab.controller_staff_save(text,boolean,boolean,integer,uuid),commerce_lab.controller_staff_revoke(uuid,integer),commerce_lab.controller_staff_portal(),
 public.controller_staff_owner_list(),public.controller_staff_save(text,boolean,boolean,integer,uuid),public.controller_staff_revoke(uuid,integer),public.controller_staff_portal() to authenticated;
notify pgrst,'reload schema';
commit;
