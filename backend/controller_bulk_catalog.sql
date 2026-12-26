-- Owner-only atomic catalog batches. Market is authoritative; no SKU data is copied.
begin;
create function commerce_lab.account_bulk_catalog(p_rows jsonb,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;x jsonb;p commerce_lab.products%rowtype;prior commerce_lab.actions%rowtype;fp text;result jsonb;
 ids integer[]:='{}'; idv integer; rev integer; new_count integer:=0; update_count integer:=0; next_id integer;
 titlev text; categoryv text; descriptionv text; pricev integer; stockv integer; activev boolean;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'admin' then raise exception 'Market admin access required' using errcode='42501';end if;
 if p_key is null or jsonb_typeof(p_rows) is distinct from 'array' or length(p_rows::text)>1000000 then raise exception 'Invalid catalog batch';end if;
 if jsonb_array_length(p_rows) not between 1 and 550 then raise exception 'Catalog batch must contain 1 to 550 rows';end if;
 perform 1 from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Market store unavailable';end if;
 fp:=commerce_lab.hash_token('bulk_catalog:'||p_rows::text);
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
  if prior.actor_id is distinct from u then raise exception 'Request key unavailable' using errcode='42501';end if;
  if prior.kind<>'bulk_catalog' or prior.fingerprint<>fp then raise exception 'Request key reused with different data';end if;
  return prior.result;
 end if;
 if (select count(*) from commerce_lab.actions where workspace=w)>=1000 then raise exception 'Demo action limit reached';end if;
 -- Verify every row before any mutation, preserving the exact optimistic revision.
 for x in select value from jsonb_array_elements(p_rows) loop
  if jsonb_typeof(x) is distinct from 'object' or not(x ?& array['id','revision','title','category','description','price','stock','active','expected_stock']) then raise exception 'Invalid catalog row';end if;
  if exists(select 1 from jsonb_object_keys(x) q(k) where k not in ('id','revision','title','category','description','price','stock','active','expected_stock')) then raise exception 'Unexpected catalog column';end if;
  if jsonb_typeof(x->'title') is distinct from 'string' or length(btrim(x->>'title')) not between 1 and 120
   or jsonb_typeof(x->'category') is distinct from 'string' or length(btrim(x->>'category')) not between 1 and 60
   or jsonb_typeof(x->'description') is distinct from 'string' or length(x->>'description')>500
   or jsonb_typeof(x->'price') is distinct from 'number' or coalesce(x->>'price','') !~ '^[0-9]{1,9}$'
   or jsonb_typeof(x->'stock') is distinct from 'number' or coalesce(x->>'stock','') !~ '^[0-9]{1,6}$'
   or jsonb_typeof(x->'active') is distinct from 'boolean' then raise exception 'Invalid product details';end if;
  if (x->>'price')::integer not between 1 and 100000000 or (x->>'stock')::integer not between 0 and 100000 then raise exception 'Invalid price or stock';end if;
  if x->'id'='null'::jsonb then
   if x->'revision' is distinct from 'null'::jsonb or x->'expected_stock' is distinct from 'null'::jsonb then raise exception 'New products must leave ID and revision blank';end if;
   new_count:=new_count+1;
  else
   if jsonb_typeof(x->'id') is distinct from 'number' or coalesce(x->>'id','') !~ '^[1-9][0-9]{0,8}$'
    or jsonb_typeof(x->'expected_stock') is distinct from 'number' or coalesce(x->>'expected_stock','') !~ '^[0-9]{1,6}$'
    or jsonb_typeof(x->'revision') is distinct from 'number' or coalesce(x->>'revision','') !~ '^[1-9][0-9]{0,8}$' then raise exception 'Product ID and revision are required';end if;
   idv:=(x->>'id')::integer;rev:=(x->>'revision')::integer;
   if idv=any(ids) then raise exception 'Duplicate product ID';end if;
   ids:=array_append(ids,idv);
   select * into p from commerce_lab.products where workspace=w and id=idv and deleted_at is null;
   if not found or p.revision is distinct from rev or p.stock is distinct from (x->>'expected_stock')::integer then raise exception 'Product % changed; reload and review',idv;end if;
  end if;
 end loop;
 if (select count(*) from commerce_lab.products where workspace=w and deleted_at is null)+new_count>550 then raise exception 'Demo product limit reached';end if;
 select coalesce(max(id),0)+1 into next_id from commerce_lab.products where workspace=w;
 for x in select value from jsonb_array_elements(p_rows) loop
  titlev:=btrim(x->>'title');categoryv:=btrim(x->>'category');descriptionv:=x->>'description';pricev:=(x->>'price')::integer;stockv:=(x->>'stock')::integer;activev:=(x->>'active')::boolean;
  if x->'id'='null'::jsonb then
   insert into commerce_lab.products(workspace,id,title,category,description,price,stock,active) values(w,next_id,titlev,categoryv,descriptionv,pricev,stockv,activev);
   next_id:=next_id+1;
  else
   idv:=(x->>'id')::integer;rev:=(x->>'revision')::integer;
   update commerce_lab.products set title=titlev,category=categoryv,description=descriptionv,price=pricev,stock=stockv,active=activev,revision=revision+1
   where workspace=w and id=idv and revision=rev and stock=(x->>'expected_stock')::integer and deleted_at is null and (title,category,description,price,stock,active) is distinct from (titlev,categoryv,descriptionv,pricev,stockv,activev);
   if found then update_count:=update_count+1;end if;
  end if;
 end loop;
 result:=jsonb_build_object('updated',update_count,'created',new_count,'skipped',jsonb_array_length(p_rows)-update_count-new_count);
 insert into commerce_lab.actions(workspace,request_key,kind,fingerprint,result,actor_id) values(w,p_key,'bulk_catalog',fp,result,u);
 return result;
end $$;
create function public.account_bulk_catalog(p_rows jsonb,p_key uuid) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.account_bulk_catalog(p_rows,p_key)$$;
revoke all on function commerce_lab.account_bulk_catalog(jsonb,uuid),public.account_bulk_catalog(jsonb,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.account_bulk_catalog(jsonb,uuid),public.account_bulk_catalog(jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
