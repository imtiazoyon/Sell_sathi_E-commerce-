-- Controller in-app notice feed. Read-only, verified Market admins, no customer PII.
-- This uses the authoritative singleton workspace and does not change orders, inventory or chats.
BEGIN;
CREATE FUNCTION commerce_lab.market_notification_feed() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w uuid;r text;u uuid;
BEGIN
 SELECT wid,role,uid INTO w,r,u FROM commerce_lab.account_identity();
 IF r IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Market administrator required' USING errcode='42501'; END IF;
 RETURN jsonb_build_object(
   'scope',commerce_lab.hash_token(w::text||':'||u::text),
   'as_of',now(),
   'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'created_at',x.created_at,'status',x.status,'source',x.source_channel) ORDER BY x.id DESC)
      FROM (SELECT o.id,o.created_at,o.status,o.source_channel FROM commerce_lab.orders o
            WHERE o.workspace=w AND (o.status='pending' OR o.created_at>now()-interval '7 days') ORDER BY o.id DESC LIMIT 50)x),'[]'::jsonb),
   'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'thread_id',x.thread_id,'sent_at',x.sent_at,'seen',x.seen) ORDER BY x.id DESC)
      FROM (SELECT m.id,m.thread_id,m.sent_at,(m.id<=coalesce(rd.last_read_message_id,0)) seen FROM commerce_lab.chat_messages m JOIN commerce_lab.chat_threads t ON t.id=m.thread_id
            LEFT JOIN commerce_lab.chat_admin_reads rd ON rd.thread_id=m.thread_id AND rd.admin_id=u
            WHERE t.workspace=w AND m.sender_role='buyer' AND m.sent_at>now()-interval '7 days' ORDER BY m.id DESC LIMIT 50)x),'[]'::jsonb),
   'low_stock',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'stock',p.stock,'revision',p.revision) ORDER BY p.stock,p.id)
      FROM (SELECT a.id,a.stock,a.revision FROM commerce_lab.products a WHERE a.workspace=w AND a.active=true AND a.deleted_at IS NULL AND a.stock<=5 ORDER BY a.stock,a.id LIMIT 550)p),'[]'::jsonb)
 );
END $$;
CREATE FUNCTION public.market_notification_feed() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT commerce_lab.market_notification_feed() $$;
REVOKE ALL ON FUNCTION commerce_lab.market_notification_feed(),public.market_notification_feed() FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION commerce_lab.market_notification_feed(),public.market_notification_feed() TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
