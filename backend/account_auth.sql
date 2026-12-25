-- Dedicated verified-account store. Existing isolated demo workspaces remain untouched.
alter table commerce_lab.orders add column owner_id uuid, add column buyer_name text;
alter table commerce_lab.actions add column actor_id uuid;
create index commerce_lab_order_owner_idx on commerce_lab.orders(workspace,owner_id,id desc);
create table commerce_lab.account_store(singleton boolean primary key default true check(singleton),
 workspace uuid not null unique references commerce_lab.workspaces(id));
create table commerce_lab.account_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table commerce_lab.account_store enable row level security;
alter table commerce_lab.account_admins enable row level security;
revoke all on commerce_lab.account_store,commerce_lab.account_admins from public,anon,authenticated;
do $$declare w uuid; begin
 if (select count(*) from commerce_lab.templates)<>500 then raise exception 'Catalog not ready'; end if;
 insert into commerce_lab.workspaces(admin_hash,buyer_hash,expires_at)
 values(commerce_lab.hash_token(gen_random_uuid()::text||gen_random_uuid()::text),
 commerce_lab.hash_token(gen_random_uuid()::text||gen_random_uuid()::text),'infinity') returning id into w;
 insert into commerce_lab.account_store(singleton,workspace) values(true,w);
 insert into commerce_lab.products(workspace,id,title,category,price,stock,rating,discount,image,description)
 select w,id,title,category,price,stock,rating,discount,image,description from commerce_lab.templates;
end $$;
-- An account's identity comes only from Supabase Auth; user metadata is display-only.
create function commerce_lab.account_identity() returns table(wid uuid,role text,uid uuid,display_name text,email text)
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null then raise exception 'Please log in' using errcode='42501';end if;
 return query select s.workspace,
 case when exists(select 1 from commerce_lab.account_admins a where a.user_id=u) then 'admin'::text else 'buyer'::text end,
 u, left(coalesce(nullif(btrim(a.raw_user_meta_data->>'name'),''),'Verified user'),100),a.email::text
 from auth.users a cross join commerce_lab.account_store s
 where a.id=u and a.email is not null and a.email_confirmed_at is not null;
 if not found then raise exception 'Verify your email before logging in' using errcode='42501';end if;
end $$;
-- Do not allow a legacy demo capability to access the authenticated store.
create or replace function commerce_lab.identity(p_token text) returns table(wid uuid,role text) language plpgsql stable set search_path='' as $$
declare h text;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid demo session' using errcode='42501'; end if;
 h:=commerce_lab.hash_token(p_token);
 return query select w.id,case when w.admin_hash=h then 'admin'::text else 'buyer'::text end
 from commerce_lab.workspaces w where (w.admin_hash=h or w.buyer_hash=h) and w.expires_at>now()
 and not exists(select 1 from commerce_lab.account_store s where s.workspace=w.id);
 if not found then raise exception 'Demo session expired or invalid' using errcode='42501'; end if;
end $$;
create function commerce_lab.perform_action(w uuid,r text,p_actor uuid,p_name text,p_action text,p_data jsonb,p_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare old commerce_lab.actions%rowtype;fp text;out jsonb;
pid integer;rev integer;pr integer;qty integer;nm text;ct text;desc_text text;photo text;oid bigint;order_total bigint:=0;
p commerce_lab.products%rowtype;o commerce_lab.orders%rowtype;line jsonb;seen integer[]:='{}';
begin
 if w is null or r is null or r not in ('admin','buyer') then raise exception 'Invalid access' using errcode='42501'; end if;
 if p_key is null or p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>150000 then raise exception 'Invalid request';end if;
 if (r='buyer' and p_action not in ('checkout')) or (r='admin' and p_action not in ('product_add','product_edit','product_hide','product_delete','confirm','cancel','pay','site_update')) then raise exception 'Action not allowed for role' using errcode='42501';end if;
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Demo session expired';end if;
 fp:=commerce_lab.hash_token(p_action||':'||p_data::text);
 select * into old from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then if old.actor_id is distinct from p_actor then raise exception 'Request key unavailable' using errcode='42501';end if; if old.fingerprint<>fp then raise exception 'Request key reused with different data';end if; return old.result;end if;
 if (select count(*) from commerce_lab.actions where workspace=w)>=1000 then raise exception 'Demo action limit reached';end if;
 if p_action in ('product_add','product_edit') then
  nm:=btrim(p_data->>'title');ct:=btrim(p_data->>'category');desc_text:=coalesce(p_data->>'description','');
  pr:=(p_data->>'price')::integer;qty:=(p_data->>'stock')::integer;
  photo:=p_data->>'image';
  if photo is not null then
   if length(photo)>110000 or photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'Invalid image: JPEG only, max 80 KB';end if;
   if (select count(*) from commerce_lab.products where workspace=w and image like 'data:image/jpeg;base64,%' and (p_action='product_add' or id<>(p_data->>'id')::integer))>=10 then raise exception 'Demo photo limit reached';end if;
  end if;
  if nm is null or length(nm) not between 1 and 120 or ct is null or length(ct) not between 1 and 60 or length(desc_text)>500 or pr is null or pr not between 1 and 100000000 or qty is null or qty not between 0 and 100000 then raise exception 'Invalid product details';end if;
  if p_action='product_add' then
   if (select count(*) from commerce_lab.products where workspace=w and deleted_at is null)>=550 then raise exception 'Demo product limit reached';end if;
   select coalesce(max(id),0)+1 into pid from commerce_lab.products where workspace=w;
   insert into commerce_lab.products(workspace,id,title,category,description,price,stock,image) values(w,pid,nm,ct,desc_text,pr,qty,coalesce(photo,''));
  else
   pid:=(p_data->>'id')::integer;rev:=(p_data->>'revision')::integer;
   update commerce_lab.products set title=nm,category=ct,description=desc_text,price=pr,stock=qty,image=coalesce(photo,image),revision=revision+1
   where workspace=w and id=pid and revision=rev and deleted_at is null;
   if not found then raise exception 'Product changed; reload and review';end if;
  end if;
  out:=jsonb_build_object('product_id',pid);
 elsif p_action='product_hide' then
  pid:=(p_data->>'id')::integer;rev:=(p_data->>'revision')::integer;
  if jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise exception 'Invalid visibility';end if;
  update commerce_lab.products set active=(p_data->>'active')::boolean,revision=revision+1 where workspace=w and id=pid and revision=rev and deleted_at is null;
  if not found then raise exception 'Product changed; reload and review';end if;
  out:=jsonb_build_object('product_id',pid);
 elsif p_action='product_delete' then
  pid:=(p_data->>'id')::integer;rev:=(p_data->>'revision')::integer;
  -- Delete from both buyer and admin catalogs; keep a minimal tombstone to preserve past order links.
  update commerce_lab.products set active=false,deleted_at=now(),image='',description='',revision=revision+1
  where workspace=w and id=pid and revision=rev and deleted_at is null;
  if not found then raise exception 'Product changed or deleted; reload and review';end if;
  out:=jsonb_build_object('product_id',pid,'deleted',true);
 elsif p_action='site_update' then
  nm:=btrim(p_data->>'hero_title');ct:=btrim(p_data->>'hero_subtitle');desc_text:=btrim(p_data->>'announcement');
  if nm is null or length(nm) not between 1 and 80 or ct is null or length(ct) not between 1 and 160 or desc_text is null or length(desc_text) not between 1 and 100 or jsonb_typeof(p_data->'maintenance') is distinct from 'boolean' then raise exception 'Invalid website settings';end if;
  update commerce_lab.workspaces set settings=jsonb_build_object('hero_title',nm,'hero_subtitle',ct,'announcement',desc_text,'maintenance',(p_data->>'maintenance')::boolean) where id=w;
  out:=jsonb_build_object('site_updated',true);
 elsif p_action='checkout' then
  if (select (settings->>'maintenance')::boolean from commerce_lab.workspaces where id=w) then raise exception 'Store is in maintenance mode';end if;
  if jsonb_typeof(p_data->'items') is distinct from 'array' or jsonb_array_length(p_data->'items') not between 1 and 20 then raise exception 'Invalid cart';end if;
  if (select count(*) from commerce_lab.orders where workspace=w)>=100 then raise exception 'Demo order limit reached';end if;
  insert into commerce_lab.orders(workspace,total,owner_id,buyer_name) values(w,0,p_actor,case when p_actor is null then null else p_name end) returning id into oid;
  for line in select value from jsonb_array_elements(p_data->'items') loop
   pid:=(line->>'id')::integer;qty:=(line->>'quantity')::integer;pr:=(line->>'price')::integer;
   if pid is null or qty is null or qty not between 1 and 99 or pr is null or pid=any(seen) then raise exception 'Invalid or duplicate cart item';end if;
   seen:=array_append(seen,pid);
   select * into p from commerce_lab.products where workspace=w and id=pid and active and deleted_at is null;
   if not found or p.stock<qty or p.price<>pr then raise exception 'Price or stock changed; review cart';end if;
   update commerce_lab.products set stock=stock-qty,revision=revision+1 where workspace=w and id=pid;
   insert into commerce_lab.order_items values(w,oid,pid,p.title,qty,p.price);
   order_total:=order_total+p.price::bigint*qty;
  end loop;
  update commerce_lab.orders set total=order_total where workspace=w and id=oid;
  out:=jsonb_build_object('order_id',oid,'total',order_total,'status','pending');
 else
  oid:=(p_data->>'order_id')::bigint;
  select * into o from commerce_lab.orders where workspace=w and id=oid;
  if not found then raise exception 'Order not found';end if;
  if p_action='confirm' then
   if o.status<>'pending' then raise exception 'Order is not pending';end if;
   update commerce_lab.orders set status='confirmed' where workspace=w and id=oid;
  elsif p_action='pay' then
   if o.status<>'confirmed' or o.paid then raise exception 'Order cannot be marked paid';end if;
   update commerce_lab.orders set paid=true where workspace=w and id=oid;
  elsif p_action='cancel' then
   if o.status='cancelled' then raise exception 'Order already cancelled';end if;
   update commerce_lab.products prod set stock=prod.stock+i.quantity,revision=prod.revision+1 from commerce_lab.order_items i
   where prod.workspace=w and i.workspace=w and i.order_id=oid and prod.id=i.product_id;
   update commerce_lab.orders set status='cancelled', paid=false where workspace=w and id=oid;
  end if;
  out:=jsonb_build_object('order_id',oid,'action',p_action);
 end if;
 insert into commerce_lab.actions(workspace,request_key,kind,fingerprint,result,actor_id) values(w,p_key,p_action,fp,out,p_actor);
 return out;
end $$;

create or replace function public.lab_action(p_token text,p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;begin
 select wid,role into w,r from commerce_lab.identity(p_token);
 return commerce_lab.perform_action(w,r,null,null,p_action,p_data,p_key);
end $$;
create function commerce_lab.account_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;e text;
begin
 select wid,role,uid,display_name,email into w,r,u,n,e from commerce_lab.account_identity();
 return jsonb_build_object('role',r,'name',n,'email',e,'expires_at',null,
 'settings',(select settings from commerce_lab.workspaces where id=w),
 'products',coalesce((select jsonb_agg(to_jsonb(p)-'workspace' order by p.id) from commerce_lab.products p where workspace=w and deleted_at is null and (r='admin' or active)),'[]'::jsonb),
 'orders',coalesce((select jsonb_agg(to_jsonb(o)-'workspace'-'owner_id'||jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i)-'workspace'-'order_id' order by i.product_id) from commerce_lab.order_items i where i.workspace=w and i.order_id=o.id),'[]'::jsonb)) order by o.id desc) from commerce_lab.orders o where o.workspace=w and (r='admin' or o.owner_id=u)),'[]'::jsonb),
 'audit',case when r='admin' then coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (select kind,created_at,result from commerce_lab.actions where workspace=w order by created_at desc limit 40) q),'[]'::jsonb) else '[]'::jsonb end);
end $$;
create function commerce_lab.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 return commerce_lab.perform_action(w,r,u,n,p_action,p_data,p_key);
end $$;
-- Public wrappers are security invoker. Privileged routines stay in a non-exposed schema.
create function public.account_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select commerce_lab.account_snapshot()
$$;
create function public.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb language sql security invoker set search_path='' as $$
 select commerce_lab.account_action(p_action,p_data,p_key)
$$;
create or replace function public.lab_public_catalog() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 return coalesce((select jsonb_agg(to_jsonb(p)-'workspace' order by p.id)
 from commerce_lab.products p join commerce_lab.account_store s on p.workspace=s.workspace
 where p.active and p.deleted_at is null),'[]'::jsonb);
end $$;
revoke all on function commerce_lab.account_identity(),commerce_lab.perform_action(uuid,text,uuid,text,text,jsonb,uuid),
 commerce_lab.account_snapshot(),commerce_lab.account_action(text,jsonb,uuid) from public,anon,authenticated;
revoke all on function public.account_snapshot(),public.account_action(text,jsonb,uuid) from public,anon,authenticated;
grant usage on schema commerce_lab to authenticated;
grant execute on function commerce_lab.account_snapshot(),commerce_lab.account_action(text,jsonb,uuid),public.account_snapshot(),public.account_action(text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
