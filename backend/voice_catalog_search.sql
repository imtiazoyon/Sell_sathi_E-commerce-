-- Public product facts for an authenticated, minted AI call. Optional memory
-- consent remains independent: only existing opted-in call permissions track IDs.
begin;
create function commerce_lab.market_voice_catalog_search(p_call uuid,p_device uuid,p_query text,p_mode text,p_max_price integer,p_secret text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;v commerce_lab.human_voice_calls%rowtype;result jsonb;ids integer[];q text;alt text;
begin
 if p_secret is null or length(p_secret)<>64 or not exists(select 1 from commerce_lab.customer_ai_config c where commerce_lab.hash_token(c.writer_secret)=commerce_lab.hash_token(p_secret)) then raise exception 'AI unavailable' using errcode='42501';end if;
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r<>'buyer' then raise exception 'Voice catalog unavailable' using errcode='42501';end if;
 perform 1 from commerce_lab.account_store where workspace=w for update;
 select * into v from commerce_lab.human_voice_calls where id=p_call and workspace=w and buyer_id=u and caller_device=p_device and direction='buyer' and phase='ai' and ai_minted and expires_at>clock_timestamp();
 if not found then raise exception 'Voice catalog unavailable' using errcode='42501';end if;
 q:=lower(btrim(p_query));
 if q is null or length(q) not between 1 and 80 or q ~ '[@/:]' or p_mode is null or p_mode not in ('search','suggest') or (p_max_price is not null and p_max_price not between 1 and 100000000) then raise exception 'Invalid public catalog query';end if;
 alt:=case q when 'পানি' then 'water' when 'জল' then 'water' when 'ফোন' then 'smartphone' when 'মোবাইল' then 'smartphone' when 'স্মার্টফোন' then 'smartphone' when 'জুতা' then 'shoes' when 'জুতো' then 'shoes' when 'খাতা' then 'notebook' when 'কলম' then 'pen' when 'আপেল' then 'apple' when 'চাল' then 'rice' when 'জ্যাকেট' then 'jacket' when 'ল্যাপটপ' then 'laptop' when 'ঘড়ি' then 'watch' when 'ঘড়ি' then 'watch' when 'শার্ট' then 'shirt' when 'জামা' then 'shirt' when 'ব্যাগ' then 'bag' when 'সুগন্ধি' then 'fragrance' when 'ট্যাবলেট' then 'tablet' when 'প্রসাধনী' then 'beauty' when 'মুদি' then 'groceries' else q end;
 with scored as (
 select p.id,p.title,p.category,p.price,p.stock,p.description,p.variant_size,p.variant_color,p.variant_family,
 case when p.id::text=q or lower(p.title)=q then 0 when strpos(lower(p.title),q)>0 then 1 when lower(p.category)=q then 2 when strpos(lower(p.title),alt)>0 or strpos(lower(p.category),alt)>0 then 3 else 4 end score
 from commerce_lab.products p
 where p.workspace=w and p.active and p.deleted_at is null and (p_max_price is null or p.price<=p_max_price)
 and (p_mode='search' or p.stock>0)
 and (case when q ~ '^[0-9]+$' then p.id::text=q 
 when p_mode='suggest' and q='catalog' then true
 else strpos(lower(p.title),q)>0 or strpos(lower(p.category),q)>0 or (alt<>q and (strpos(lower(p.title),alt)>0 or strpos(lower(p.category),alt)>0)) or 
 not exists(select 1 from regexp_split_to_table(q,'[[:space:]]+') term where strpos(lower(concat_ws(' ',p.title,p.category,p.variant_family,p.variant_size,p.variant_color)),term)=0)
 end)
 ), family_ranked as (
 select *,row_number() over(partition by lower(category),lower(coalesce(nullif(variant_family,''),title)) order by score,price,id) family_rank from scored
 ), diversified as (
 select *,row_number() over(partition by lower(category) order by price,id) category_rank from family_ranked where p_mode='search' or family_rank=1
 ), ranked as (
 select *,row_number() over(order by case when p_mode='suggest' and q='catalog' then category_rank else 0 end,score,case when stock>0 then 0 else 1 end,case when p_mode='suggest' or p_max_price is not null then price else 0 end,id) ord from diversified
 ), chosen as (select * from ranked where ord<=5)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',left(title,120),'category',left(category,80),'price_bdt',price,'stock',stock,'description',left(coalesce(description,''),300),'variant_size',left(coalesce(variant_size,''),40),'variant_color',left(coalesce(variant_color,''),40)) order by ord),'[]'::jsonb),
 coalesce(array_agg(id order by ord),'{}'::integer[]) into result,ids from chosen;
 update commerce_lab.ai_voice_context_permission a set product_ids=(
 select coalesce(array_agg(x.id order by x.ord),'{}'::integer[]) from
 (select id,min(ord) ord from unnest(ids||a.product_ids) with ordinality z(id,ord) group by id order by min(ord) limit 15)x
 ) where a.call_id=v.id and a.thread_id=v.thread_id and a.expires_at>clock_timestamp() and exists(select 1 from commerce_lab.ai_shared_context c where c.thread_id=v.thread_id and c.enabled);
 return result;
end $$;
create function public.market_voice_catalog_search(p_call uuid,p_device uuid,p_query text,p_mode text,p_max_price integer,p_secret text) returns jsonb language sql security invoker set search_path='' as $$select commerce_lab.market_voice_catalog_search(p_call,p_device,p_query,p_mode,p_max_price,p_secret)$$;
revoke all on function commerce_lab.market_voice_catalog_search(uuid,uuid,text,text,integer,text),public.market_voice_catalog_search(uuid,uuid,text,text,integer,text) from public,anon,authenticated;
grant execute on function commerce_lab.market_voice_catalog_search(uuid,uuid,text,text,integer,text),public.market_voice_catalog_search(uuid,uuid,text,text,integer,text) to authenticated;
notify pgrst,'reload schema';
commit;
