-- Phase10 local operator dashboard, support/dispute/review and bounded marketing.
ALTER TABLE "SupportTicket" ADD COLUMN "revision" INT NOT NULL DEFAULT 1 CHECK ("revision">0);
ALTER TABLE "SupportTicket" ADD CONSTRAINT support_state CHECK (status IN ('OPEN','WAITING','RESOLVED','CLOSED'));
ALTER TABLE "SupportMessage" ADD COLUMN "actorRole" TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK ("actorRole" IN ('CUSTOMER','SELLER','ADMIN'));
ALTER TABLE "SupportMessage" ADD CONSTRAINT support_message_visibility CHECK (visibility='PARTICIPANTS');
ALTER TABLE "Dispute" ADD COLUMN "ticketId" UUID UNIQUE REFERENCES "SupportTicket"(id) ON DELETE RESTRICT;
ALTER TABLE "Dispute" ADD COLUMN "resolutionCode" TEXT;
ALTER TABLE "Dispute" ADD CONSTRAINT dispute_state CHECK (status IN ('OPEN','IN_REVIEW','RESOLVED','REJECTED','CLOSED'));
CREATE UNIQUE INDEX dispute_one_per_suborder ON "Dispute"("sellerOrderId");
ALTER TABLE "Review" ADD COLUMN "revision" INT NOT NULL DEFAULT 1 CHECK ("revision">0);
ALTER TABLE "Review" ADD CONSTRAINT review_moderation CHECK ("moderationState" IN ('PENDING','APPROVED','REJECTED','HIDDEN'));
ALTER TABLE "Coupon" ADD COLUMN "enabled" BOOL NOT NULL DEFAULT true;
ALTER TABLE "Coupon" ADD COLUMN "minPurchaseMinor" DECIMAL(20,0) NOT NULL DEFAULT 0 CHECK ("minPurchaseMinor">=0);
ALTER TABLE "Coupon" ADD COLUMN "maxDiscountMinor" DECIMAL(20,0) CHECK ("maxDiscountMinor">0);
ALTER TABLE "Coupon" ADD CONSTRAINT coupon_currency_cap CHECK (("minPurchaseMinor"=0 AND "maxDiscountMinor" IS NULL) OR "currencyCode" IS NOT NULL);
CREATE TRIGGER support_message_immutable BEFORE UPDATE OR DELETE ON "SupportMessage" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
-- Trusted platform service read scope only; explicit resource ownership in API.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['Product','ProductVariant','ProductImage','Inventory','Order','SellerOrder','OrderItem','Payment','PaymentTransaction','Refund','RefundAllocation','Withdrawal','Commission','LedgerAccount','LedgerEntry','ReturnRequest'] LOOP
 EXECUTE format('CREATE POLICY platform_read ON public.%I FOR SELECT USING(current_setting(''marketpro.platform_read'',true)=''yes'')',t);
 END LOOP;
END $$;
ALTER TABLE "SupportTicket" ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_participant ON "SupportTicket" USING ("requesterId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR "sellerId"=nullif(current_setting('marketpro.support_seller',true),'')::uuid OR current_setting('marketpro.support_admin',true)='yes') WITH CHECK ("requesterId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR "sellerId"=nullif(current_setting('marketpro.support_seller',true),'')::uuid OR current_setting('marketpro.support_admin',true)='yes');
ALTER TABLE "SupportMessage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_message_participant ON "SupportMessage" USING (EXISTS(SELECT 1 FROM "SupportTicket" t WHERE t.id="SupportMessage"."ticketId")) WITH CHECK ("actorId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid AND EXISTS(SELECT 1 FROM "SupportTicket" t WHERE t.id="SupportMessage"."ticketId"));
ALTER TABLE "Dispute" ENABLE ROW LEVEL SECURITY;
CREATE POLICY dispute_participant ON "Dispute" USING ("buyerId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR "sellerId"=nullif(current_setting('marketpro.support_seller',true),'')::uuid OR current_setting('marketpro.dispute_admin',true)='yes') WITH CHECK ("buyerId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR current_setting('marketpro.dispute_admin',true)='yes');
ALTER TABLE "Review" ENABLE ROW LEVEL SECURITY;
CREATE POLICY review_buyer_admin ON "Review" USING ("buyerId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR current_setting('marketpro.review_admin',true)='yes') WITH CHECK ("buyerId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid OR current_setting('marketpro.review_admin',true)='yes');
CREATE POLICY review_public ON "Review" FOR SELECT USING(current_setting('marketpro.public_reviews',true)='yes' AND "moderationState"='APPROVED');
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
CREATE POLICY notification_owner ON "Notification" USING ("recipientId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid) WITH CHECK ("recipientId"=nullif(current_setting('marketpro.support_actor',true),'')::uuid);
CREATE POLICY notification_writer ON "Notification" FOR INSERT WITH CHECK(current_setting('marketpro.notification_writer',true)='yes');
ALTER TABLE "StoreSetting" ENABLE ROW LEVEL SECURITY;
CREATE POLICY platform_settings_admin ON "StoreSetting" USING (current_setting('marketpro.platform_settings',true)='yes' AND "scopeKey"='platform') WITH CHECK(current_setting('marketpro.platform_settings',true)='yes' AND "scopeKey"='platform');
CREATE POLICY platform_settings_public ON "StoreSetting" FOR SELECT USING(current_setting('marketpro.public_marketing',true)='yes' AND "scopeKey"='platform' AND key IN ('banner','featured','announcement','marketplaceInfo','maintenanceNotice'));
ALTER TABLE "Coupon" ENABLE ROW LEVEL SECURITY;
CREATE POLICY coupon_checkout ON "Coupon" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY coupon_marketing ON "Coupon" USING(current_setting('marketpro.platform_marketing',true)='yes') WITH CHECK(current_setting('marketpro.platform_marketing',true)='yes');
CREATE POLICY coupon_usage_marketing_read ON "CouponUsage" FOR SELECT USING(current_setting('marketpro.platform_marketing',true)='yes');
