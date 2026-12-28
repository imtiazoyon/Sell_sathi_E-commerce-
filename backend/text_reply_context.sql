-- One bounded, current, store-scoped catalog + optional shared memory read
-- for an existing server-claimed AI job. No pictures, audit fields, private
-- conversations, or client-supplied workspace are read or returned.
begin;
create function commerce_lab.market_text_reply_context(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;products jsonb;context jsonb;
begin
 w:=commerce_lab.shared_text_job(p_thread,p_message,p_secret);
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'category',p.category,'price',p.price,'stock',p.stock,'active',true,'variant_family',p.variant_family,'variant_size',p.variant_size,'variant_color',p.variant_color) order by p.id),'[]'::jsonb)
 into products
 from commerce_lab.products p where p.workspace=w and p.active and p.deleted_at is null;
 -- Memory is optional. A transient memory read failure must not block a valid reply.
 begin
  context:=commerce_lab.shared_context_read(w,p_thread,false);
 exception when others then
  context:=jsonb_build_object('product_ids','[]'::jsonb,'topic',null);
 end;
 return jsonb_build_object('products',products,'context',context);
end $$;
create function public.market_text_reply_context(p_thread uuid,p_message bigint,p_secret text) returns jsonb
language sql security definer set search_path='' as $$select commerce_lab.market_text_reply_context(p_thread,p_message,p_secret)$$;
revoke all on function commerce_lab.market_text_reply_context(uuid,bigint,text),public.market_text_reply_context(uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.market_text_reply_context(uuid,bigint,text) to anon;
notify pgrst,'reload schema';
commit;
