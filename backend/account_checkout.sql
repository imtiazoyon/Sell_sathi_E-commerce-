-- Preview-only checkout, no real payment/courier provider. Existing orders remain unchanged.
begin;
alter table commerce_lab.orders add column if not exists delivery_address jsonb,
 add column if not exists payment_method text check(payment_method in ('cod_preview','online_preview'));
create or replace function commerce_lab.account_action(p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;n text;res jsonb;addr jsonb;
nm text;phone text;district text;area text;street text;postal text;notes text;method text;
begin
 select wid,role,uid,display_name into w,r,u,n from commerce_lab.account_identity();
 if p_action='checkout' then
  if r<>'buyer' then raise exception 'Action not allowed for role' using errcode='42501'; end if;
  addr:=p_data->'delivery_address'; method:=p_data->>'payment_method';
  if jsonb_typeof(addr) is distinct from 'object' or method is null or method not in ('cod_preview','online_preview') or (method='online_preview' and p_data->>'simulation_result' is distinct from 'approved') or p_data->'preview_ack' is distinct from 'true'::jsonb then
   raise exception 'Complete delivery details and acknowledge preview checkout';
  end if;
  nm:=btrim(addr->>'name');phone:=btrim(addr->>'phone');district:=btrim(addr->>'district');area:=btrim(addr->>'area');street:=btrim(addr->>'street');
  postal:=coalesce(btrim(addr->>'postal'),'');notes:=coalesce(btrim(addr->>'notes'),'');
  if nm is null or length(nm) not between 2 and 100 or phone is null or phone !~ '^01[3-9][0-9]{8}$' or district is null or not(district=any(array['Bagerhat','Bandarban','Barguna','Barishal','Bhola','Bogura','Brahmanbaria','Chandpur','Chattogram','Chuadanga','Cox’s Bazar','Cumilla','Dhaka','Dinajpur','Faridpur','Feni','Gaibandha','Gazipur','Gopalganj','Habiganj','Jamalpur','Jashore','Jhalokati','Jhenaidah','Joypurhat','Khagrachhari','Khulna','Kishoreganj','Kurigram','Kushtia','Lakshmipur','Lalmonirhat','Madaripur','Magura','Manikganj','Meherpur','Moulvibazar','Munshiganj','Mymensingh','Naogaon','Narail','Narayanganj','Narsingdi','Natore','Netrokona','Nilphamari','Noakhali','Pabna','Panchagarh','Patuakhali','Pirojpur','Rajbari','Rajshahi','Rangamati','Rangpur','Satkhira','Shariatpur','Sherpur','Sirajganj','Sunamganj','Sylhet','Tangail','Thakurgaon','Chapainawabganj']))
   or area is null or length(area) not between 2 and 100 or street is null or length(street) not between 5 and 250 or postal !~ '^([0-9]{4})?$' or length(notes)>200 then
   raise exception 'Invalid recipient, Bangladesh mobile number, or delivery address';
  end if;
  addr:=jsonb_build_object('name',nm,'phone',phone,'district',district,'area',area,'street',street,'postal',postal,'notes',notes);
  -- Use the existing atomic, stock-validating, idempotent order procedure.
  -- Keep full checkout payload in its request fingerprint, never in the audit result.
  res:=commerce_lab.perform_action(w,r,u,n,p_action,jsonb_build_object('items',p_data->'items','delivery_address',addr,'payment_method',method,'simulation_result',case when method='online_preview' then 'approved' else null end,'preview_ack',true),p_key);
  update commerce_lab.orders set delivery_address=addr,payment_method=method
    where workspace=w and owner_id=u and id=(res->>'order_id')::bigint and delivery_address is null;
  return res;
 end if;
 return commerce_lab.perform_action(w,r,u,n,p_action,p_data,p_key);
end $$;
notify pgrst,'reload schema';
commit;
