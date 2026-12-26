-- Phase 2: optional owner-defined variants on existing independent SKU rows.
-- No catalog updates or size/color guessing. Existing products and orders get NULL
-- metadata. New order item insertions snapshot option labels at checkout.
begin;
alter table commerce_lab.products
 add column if not exists variant_family text,
 add column if not exists variant_size text,
 add column if not exists variant_color text;
alter table commerce_lab.products add constraint phase2_variant_shape check (
 (variant_family is null and variant_size is null and variant_color is null)
 or (variant_family is not null and length(btrim(variant_family)) between 1 and 80
     and variant_family=btrim(variant_family)
     and (variant_size is not null or variant_color is not null)
     and (variant_size is null or (length(btrim(variant_size)) between 1 and 40 and variant_size=btrim(variant_size)))
     and (variant_color is null or (length(btrim(variant_color)) between 1 and 40 and variant_color=btrim(variant_color))))
);
-- Hidden SKUs still reserve their combination; deleted tombstones do not.
create unique index phase2_unique_variant_combination on commerce_lab.products
 (workspace,lower(variant_family),lower(coalesce(variant_size,'')),lower(coalesce(variant_color,'')))
 where deleted_at is null and variant_family is not null;

alter table commerce_lab.order_items
 add column if not exists variant_family text,
 add column if not exists variant_size text,
 add column if not exists variant_color text;
create function commerce_lab.snapshot_variant() returns trigger
language plpgsql set search_path='' as $$
begin
 select p.variant_family,p.variant_size,p.variant_color
 into new.variant_family,new.variant_size,new.variant_color
 from commerce_lab.products p
 where p.workspace=new.workspace and p.id=new.product_id;
 return new;
end $$;
revoke all on function commerce_lab.snapshot_variant() from public,anon,authenticated;
create trigger phase2_order_item_variant
 before insert on commerce_lab.order_items
 for each row execute function commerce_lab.snapshot_variant();

create function commerce_lab.account_product_variant(
 p_id integer,p_revision integer,p_family text,p_size text,p_color text,p_key uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid; r text; u uuid;
 fr text:=nullif(btrim(coalesce(p_family,'')),'');
 sz text:=nullif(btrim(coalesce(p_size,'')),'');
 cl text:=nullif(btrim(coalesce(p_color,'')),'');
 p commerce_lab.products%rowtype; old commerce_lab.actions%rowtype;
 fp text; result jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market admin access required' using errcode='42501'; end if;
 if p_id is null or p_id<1 or p_revision is null or p_revision<1 or p_key is null then
  raise exception 'Invalid variant request';
 end if;
 if (fr is null and (sz is not null or cl is not null))
 or (fr is not null and sz is null and cl is null)
 or length(fr)>80 or length(sz)>40 or length(cl)>40
 or coalesce(fr,'')~'[[:cntrl:]]' or coalesce(sz,'')~'[[:cntrl:]]' or coalesce(cl,'')~'[[:cntrl:]]' then
  raise exception 'Enter a family with at least one size/color, or clear all fields';
 end if;
 -- Serialize with all existing product edits and checkout stock reservations.
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Market store unavailable'; end if;
 fp:=commerce_lab.hash_token('product_variant:'||jsonb_build_object('id',p_id,'revision',p_revision,'family',fr,'size',sz,'color',cl)::text);
 select * into old from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
  if old.actor_id is distinct from u then raise exception 'Request key unavailable' using errcode='42501';end if;
  if old.fingerprint<>fp then raise exception 'Request key reused with different data';end if;
  return old.result;
 end if;
 select * into p from commerce_lab.products where workspace=w and id=p_id and deleted_at is null;
 if not found or p.revision is distinct from p_revision then
  raise exception 'Product changed; reload and review';
 end if;
 if fr is not null and exists(select 1 from commerce_lab.products x
   where x.workspace=w and x.id<>p_id and x.deleted_at is null
   and lower(x.variant_family)=lower(fr) and lower(coalesce(x.variant_size,''))=lower(coalesce(sz,''))
   and lower(coalesce(x.variant_color,''))=lower(coalesce(cl,''))) then
  raise exception 'This family already has that size/color SKU';
 end if;
 if (select count(*) from commerce_lab.actions where workspace=w)>=1000 then raise exception 'Demo action limit reached'; end if;
 if (p.variant_family,p.variant_size,p.variant_color) is distinct from (fr,sz,cl) then
  update commerce_lab.products set variant_family=fr,variant_size=sz,variant_color=cl,revision=revision+1
  where workspace=w and id=p_id and revision=p_revision and deleted_at is null
  returning * into p;
  if not found then raise exception 'Product changed; reload and review'; end if;
 end if;
 result:=jsonb_build_object('product_id',p.id,'revision',p.revision,'variant_family',p.variant_family,
  'variant_size',p.variant_size,'variant_color',p.variant_color);
 insert into commerce_lab.actions(workspace,request_key,kind,fingerprint,result,actor_id)
 values(w,p_key,'product_variant',fp,result,u);
 return result;
end $$;
create function public.account_product_variant(p_id integer,p_revision integer,p_family text,p_size text,p_color text,p_key uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select commerce_lab.account_product_variant(p_id,p_revision,p_family,p_size,p_color,p_key)
$$;
revoke all on function commerce_lab.account_product_variant(integer,integer,text,text,text,uuid),public.account_product_variant(integer,integer,text,text,text,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.account_product_variant(integer,integer,text,text,text,uuid),public.account_product_variant(integer,integer,text,text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
