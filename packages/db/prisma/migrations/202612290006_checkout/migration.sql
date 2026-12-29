-- Phase7 local quote/reservation/order state. Historical totals immutable by column grants.
ALTER TABLE "Quote" ADD COLUMN "state" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("state" IN ('OPEN','CONFIRMED','RELEASED','EXPIRED'));
ALTER TABLE "Quote" ADD COLUMN "addressId" UUID;
ALTER TABLE "Quote" ADD COLUMN "addressRevision" INT;
ALTER TABLE "Quote" ADD COLUMN "addressSnapshot" JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE "Quote" ADD COLUMN "pricingSnapshot" JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE UNIQUE INDEX quote_one_open_per_cart ON "Quote"("cartId") WHERE "state"='OPEN' AND "cartId" IS NOT NULL;
CREATE INDEX quote_expiry_state_idx ON "Quote" ("state","expiresAt");
ALTER TABLE "Order" ADD CONSTRAINT order_local_state CHECK ("status" IN ('PENDING','IN_PROGRESS','PARTIAL_CANCELLED','CANCELLED','DELIVERED'));
ALTER TABLE "SellerOrder" ADD CONSTRAINT seller_order_local_state CHECK ("fulfillmentStatus" IN ('PENDING','CONFIRMED','PACKED','SHIPPED','DELIVERED','CANCELLED'));
ALTER TABLE "Quote" ENABLE ROW LEVEL SECURITY;
CREATE POLICY quote_buyer ON "Quote" USING ("buyerId"=nullif(current_setting('marketpro.buyer_id',true),'')::uuid) WITH CHECK ("buyerId"=nullif(current_setting('marketpro.buyer_id',true),'')::uuid);
CREATE POLICY quote_engine ON "Quote" USING (current_setting('marketpro.checkout_engine',true)='yes') WITH CHECK (current_setting('marketpro.checkout_engine',true)='yes');
ALTER TABLE "QuoteItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY quote_item_engine ON "QuoteItem" USING (current_setting('marketpro.checkout_engine',true)='yes') WITH CHECK (current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY reservation_buyer_read ON "StockReservation" FOR SELECT USING(EXISTS(SELECT 1 FROM "Quote" q WHERE q.id="StockReservation"."quoteId" AND q."buyerId"=nullif(current_setting('marketpro.buyer_id',true),'')::uuid));
ALTER TABLE "Order" ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_buyer ON "Order" USING ("buyerId"=nullif(current_setting('marketpro.buyer_id',true),'')::uuid) WITH CHECK ("buyerId"=nullif(current_setting('marketpro.buyer_id',true),'')::uuid);
CREATE POLICY order_engine ON "Order" USING (current_setting('marketpro.checkout_engine',true)='yes') WITH CHECK (current_setting('marketpro.checkout_engine',true)='yes');
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['Inventory','InventoryMovement','StockReservation','SellerOrder','OrderItem'] LOOP
 EXECUTE format('CREATE POLICY checkout_engine ON public.%I USING (current_setting(''marketpro.checkout_engine'',true)=''yes'') WITH CHECK (current_setting(''marketpro.checkout_engine'',true)=''yes'')',t);
 END LOOP;
END $$;
ALTER TABLE "OrderStatusEvent" ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_event_engine ON "OrderStatusEvent" USING (current_setting('marketpro.checkout_engine',true)='yes') WITH CHECK (current_setting('marketpro.checkout_engine',true)='yes');
CREATE TRIGGER quote_item_immutable BEFORE UPDATE OR DELETE ON "QuoteItem" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER order_item_immutable BEFORE UPDATE OR DELETE ON "OrderItem" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER order_status_event_immutable BEFORE UPDATE OR DELETE ON "OrderStatusEvent" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
ALTER TABLE "CouponUsage" ENABLE ROW LEVEL SECURITY;
CREATE POLICY coupon_usage_engine ON "CouponUsage" USING (current_setting('marketpro.checkout_engine',true)='yes') WITH CHECK (current_setting('marketpro.checkout_engine',true)='yes');
CREATE TRIGGER coupon_usage_immutable BEFORE UPDATE OR DELETE ON "CouponUsage" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
