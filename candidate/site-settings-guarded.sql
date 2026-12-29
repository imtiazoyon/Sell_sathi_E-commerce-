-- CANDIDATE ONLY. No production changes. Apply after reviewing actual deployed schema.
-- Lock against concurrent settings updates, then delegate existing admin action.
begin;
create function public.account_site_update_guarded(p_expected jsonb,p_data jsonb,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;current_settings jsonb; prior commerce_lab.actions%rowtype;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r is distinct from 'admin' then raise exception 'Seller access required' using errcode='42501';end if;
 if p_key is null or jsonb_typeof(p_expected) is distinct from 'object' or jsonb_typeof(p_data) is distinct from 'object'
 or length(p_expected::text)>5000 or length(p_data::text)>5000
 or not(p_data ?& array['hero_title','hero_subtitle','announcement','maintenance'])
 or exists(select 1 from jsonb_object_keys(p_data) k where k not in ('hero_title','hero_subtitle','announcement','maintenance'))
 then raise exception 'Invalid settings request';end if;
 select settings into current_settings from commerce_lab.workspaces where id=w and expires_at>now() for update;
 if not found then raise exception 'Account store unavailable';end if;
 select * into prior from commerce_lab.actions where workspace=w and request_key=p_key;
 if found then
   if prior.actor_id is distinct from u or prior.kind is distinct from 'site_update' then raise exception 'Request key unavailable' using errcode='42501';end if;
   -- The existing action checks payload fingerprint/actor on replay; never bypass it.
   return commerce_lab.account_action('site_update',p_data,p_key);
 end if;
 if current_settings is distinct from p_expected then raise exception 'Settings changed; reload and review';end if;
 return commerce_lab.account_action('site_update',p_data,p_key);
end $$;
revoke all on function public.account_site_update_guarded(jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.account_site_update_guarded(jsonb,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
