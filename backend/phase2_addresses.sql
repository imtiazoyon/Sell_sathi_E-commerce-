-- Phase 2: optional private sample address book. Never reads or alters existing orders.
-- No saved addresses are populated automatically, and no payment/delivery is arranged.
begin;
create table if not exists commerce_lab.saved_addresses(
 workspace uuid not null references commerce_lab.workspaces(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 label text not null check(length(label) between 1 and 40),
 address jsonb not null check(jsonb_typeof(address)='object'),
 revision integer not null default 1 check(revision>=1),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(workspace,owner_id,id)
);
create unique index if not exists commerce_lab_saved_address_label_idx
 on commerce_lab.saved_addresses(workspace,owner_id,lower(label));
alter table commerce_lab.saved_addresses enable row level security;
-- No direct reads/writes to this private table, even by an authenticated seller.
revoke all on commerce_lab.saved_addresses from public,anon,authenticated;

-- Match the existing checkout's Bangladeshi address validation and retain only expected fields.
create or replace function commerce_lab.validate_saved_address(p_address jsonb) returns jsonb
language plpgsql immutable security invoker set search_path='' as $$
declare nm text;phone text;district text;area text;street text;postal text;notes text;k text;
begin
 if jsonb_typeof(p_address) is distinct from 'object' or length(p_address::text)>4000 then raise exception 'Invalid sample address';end if;
 for k in select jsonb_object_keys(p_address) loop
  if k not in ('name','phone','district','area','street','postal','notes') or jsonb_typeof(p_address->k) is distinct from 'string' then
   raise exception 'Invalid sample address';
  end if;
 end loop;
 nm:=btrim(p_address->>'name');phone:=btrim(p_address->>'phone');district:=btrim(p_address->>'district');area:=btrim(p_address->>'area');street:=btrim(p_address->>'street');
 postal:=coalesce(btrim(p_address->>'postal'),'');notes:=coalesce(btrim(p_address->>'notes'),'');
 if nm is null or length(nm) not between 2 and 100 or phone is null or phone !~ '^01[3-9][0-9]{8}$'
 or district is null or not(district=any(array['Bagerhat','Bandarban','Barguna','Barishal','Bhola','Bogura','Brahmanbaria','Chandpur','Chattogram','Chuadanga','Cox’s Bazar','Cumilla','Dhaka','Dinajpur','Faridpur','Feni','Gaibandha','Gazipur','Gopalganj','Habiganj','Jamalpur','Jashore','Jhalokati','Jhenaidah','Joypurhat','Khagrachhari','Khulna','Kishoreganj','Kurigram','Kushtia','Lakshmipur','Lalmonirhat','Madaripur','Magura','Manikganj','Meherpur','Moulvibazar','Munshiganj','Mymensingh','Naogaon','Narail','Narayanganj','Narsingdi','Natore','Netrokona','Nilphamari','Noakhali','Pabna','Panchagarh','Patuakhali','Pirojpur','Rajbari','Rajshahi','Rangamati','Rangpur','Satkhira','Shariatpur','Sherpur','Sirajganj','Sunamganj','Sylhet','Tangail','Thakurgaon','Chapainawabganj']))
 or area is null or length(area) not between 2 and 100 or street is null or length(street) not between 5 and 250
 or postal !~ '^([0-9]{4})?$' or length(notes)>200 then
  raise exception 'Invalid recipient, Bangladesh mobile number, or sample delivery address';
 end if;
 return jsonb_build_object('name',nm,'phone',phone,'district',district,'area',area,'street',street,'postal',postal,'notes',notes);
end $$;
revoke all on function commerce_lab.validate_saved_address(jsonb) from public,anon,authenticated;

create or replace function commerce_lab.account_saved_addresses() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare w uuid;r text;u uuid;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if auth.uid() is null or r is distinct from 'buyer' or u is distinct from auth.uid() then raise exception 'Buyer access only' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'label',a.label,'address',a.address,'revision',a.revision) order by a.created_at,a.id)
  from commerce_lab.saved_addresses a where a.workspace=w and a.owner_id=u),'[]'::jsonb);
end $$;

create or replace function commerce_lab.account_saved_address_change(p_action text,p_id uuid,p_revision integer,p_label text,p_address jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;old commerce_lab.saved_addresses%rowtype;ln text;addr jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if auth.uid() is null or r is distinct from 'buyer' or u is distinct from auth.uid() then raise exception 'Buyer access only' using errcode='42501';end if;
 if p_action is null or p_action not in ('create','update','delete') or p_id is null or p_revision is null or p_revision<0 then raise exception 'Invalid address request';end if;
 -- Serialize changes using the same workspace lock as existing store actions.
 -- The limit and label uniqueness hold even with simultaneous create requests.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 select * into old from commerce_lab.saved_addresses where workspace=w and owner_id=u and id=p_id;
 if p_action='delete' then
  if old.id is null or old.revision<>p_revision then raise exception 'Saved address unavailable or changed. Refresh and try again';end if;
  delete from commerce_lab.saved_addresses where workspace=w and owner_id=u and id=p_id and revision=p_revision;
  return jsonb_build_object('id',p_id,'deleted',true);
 end if;
 ln:=btrim(p_label);
 if ln is null or length(ln) not between 1 and 40 or ln ~ '[[:cntrl:]]' then raise exception 'Enter a label of 1–40 characters';end if;
 addr:=commerce_lab.validate_saved_address(p_address);
 if p_action='create' then
  if p_revision<>0 then raise exception 'Invalid address revision';end if;
  if old.id is not null then
   -- Reusing the same client-generated UUID for an exact create retry cannot add a duplicate.
   if old.revision=1 and old.label=ln and old.address=addr then return jsonb_build_object('id',p_id,'revision',old.revision);end if;
   raise exception 'Saved address unavailable or changed. Refresh and try again';
  end if;
  if (select count(*) from commerce_lab.saved_addresses where workspace=w and owner_id=u)>=5 then raise exception 'You can keep up to five sample addresses';end if;
 else
  if old.id is null or old.revision<>p_revision then
   if old.id is not null and old.revision=p_revision+1 and old.label=ln and old.address=addr then
    return jsonb_build_object('id',p_id,'revision',old.revision);
   end if;
   raise exception 'Saved address unavailable or changed. Refresh and try again';
  end if;
 end if;
 if exists(select 1 from commerce_lab.saved_addresses where workspace=w and owner_id=u and lower(label)=lower(ln) and id<>p_id) then
  raise exception 'Choose a different label for this sample address';
 end if;
 if p_action='create' then
  insert into commerce_lab.saved_addresses(workspace,owner_id,id,label,address)
   values(w,u,p_id,ln,addr);
  return jsonb_build_object('id',p_id,'revision',1);
 else
  update commerce_lab.saved_addresses set label=ln,address=addr,revision=revision+1,updated_at=now()
   where workspace=w and owner_id=u and id=p_id and revision=p_revision;
  return jsonb_build_object('id',p_id,'revision',p_revision+1);
 end if;
end $$;

-- Use only the same narrow public invocation pattern as existing account orders.
create or replace function public.account_saved_addresses() returns jsonb
language sql stable security invoker set search_path='' as $$ select commerce_lab.account_saved_addresses() $$;
create or replace function public.account_saved_address_change(p_action text,p_id uuid,p_revision integer,p_label text,p_address jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select commerce_lab.account_saved_address_change(p_action,p_id,p_revision,p_label,p_address) $$;
revoke all on function commerce_lab.account_saved_addresses(),public.account_saved_addresses(),
 commerce_lab.account_saved_address_change(text,uuid,integer,text,jsonb),public.account_saved_address_change(text,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function commerce_lab.account_saved_addresses(),public.account_saved_addresses(),
 commerce_lab.account_saved_address_change(text,uuid,integer,text,jsonb),public.account_saved_address_change(text,uuid,integer,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
