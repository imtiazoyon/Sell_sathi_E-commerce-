-- Customer-owned rows; public product reads are still governed by Phase5 RLS.
ALTER TABLE "CartItem" ADD COLUMN "observedPriceMinor" DECIMAL(20,0);
ALTER TABLE "CartItem" ADD COLUMN "observedVariantRevision" INT;
ALTER TABLE "CartItem" ADD CONSTRAINT cart_snapshot_valid CHECK (("observedPriceMinor" IS NULL OR "observedPriceMinor">=0) AND ("observedVariantRevision" IS NULL OR "observedVariantRevision">0));
CREATE UNIQUE INDEX cart_one_active_per_currency ON "Cart"("buyerId","currencyCode") WHERE active;
ALTER TABLE "CartItem" ADD CONSTRAINT cart_quantity_limit CHECK (quantity BETWEEN 1 AND 99);
DO $$ DECLARE t text; col text; BEGIN
 FOREACH t IN ARRAY ARRAY['Cart','Wishlist','Address','RecentlyViewed','SearchHistory'] LOOP
 col := CASE WHEN t IN ('Cart','Wishlist','RecentlyViewed') THEN 'buyerId' ELSE 'userId' END;
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY customer_scope ON public.%I USING (%I=nullif(current_setting(''marketpro.buyer_id'',true),'''')::uuid) WITH CHECK (%I=nullif(current_setting(''marketpro.buyer_id'',true),'''')::uuid)',t,col,col);
 END LOOP;
END $$;
ALTER TABLE "CartItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_cart_item ON "CartItem" USING(EXISTS(SELECT 1 FROM "Cart" c WHERE c.id="CartItem"."cartId")) WITH CHECK(EXISTS(SELECT 1 FROM "Cart" c WHERE c.id="CartItem"."cartId"));
ALTER TABLE "WishlistItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_wishlist_item ON "WishlistItem" USING(EXISTS(SELECT 1 FROM "Wishlist" w WHERE w.id="WishlistItem"."wishlistId")) WITH CHECK(EXISTS(SELECT 1 FROM "Wishlist" w WHERE w.id="WishlistItem"."wishlistId"));
