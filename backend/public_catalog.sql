create function public.lab_public_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)||pg_catalog.jsonb_build_object('active',true,'revision',1) order by t.id),'[]'::jsonb) from commerce_lab.templates t
$$;
revoke all on function public.lab_public_catalog() from public,anon,authenticated;
grant execute on function public.lab_public_catalog() to anon,authenticated;
notify pgrst,'reload schema';