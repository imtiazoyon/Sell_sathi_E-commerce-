-- Additive local catalogue phase. Public read is a separate transaction context only.
ALTER TABLE "Category" ADD COLUMN "revision" INT NOT NULL DEFAULT 1 CHECK ("revision">0);
ALTER TABLE "ProductVariant" ADD COLUMN "attributes" JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof("attributes")='object');
ALTER TABLE "Product" ADD CONSTRAINT catalog_active_moderation CHECK ("status"<>'ACTIVE' OR "moderationState"='APPROVED');
ALTER TABLE "ProductVariant" ADD CONSTRAINT catalog_sku_format CHECK ("sku" ~ '^[A-Z0-9][A-Z0-9._-]{0,63}$');
ALTER TABLE "Inventory" ADD CONSTRAINT catalog_stock_limit CHECK ("onHand"<=1000000);
CREATE INDEX catalog_public_idx ON "Product" ("status","moderationState","id");
CREATE INDEX catalog_product_image_seller ON "ProductImage" ("sellerId","productId");
CREATE POLICY catalog_public_product ON "Product" FOR SELECT USING (current_setting('marketpro.catalog_public',true)='yes' AND "status"='ACTIVE' AND "moderationState"='APPROVED' AND EXISTS(SELECT 1 FROM "Seller" s WHERE s.id="Product"."sellerId" AND s.status='APPROVED' AND s."storefrontPublished") AND EXISTS(SELECT 1 FROM "Category" c WHERE c.id="Product"."categoryId" AND c.active) AND ("brandId" IS NULL OR EXISTS(SELECT 1 FROM "Brand" b WHERE b.id="Product"."brandId" AND b.active)));
CREATE POLICY catalog_admin_product ON "Product" USING (current_setting('marketpro.catalog_admin',true)='yes') WITH CHECK (current_setting('marketpro.catalog_admin',true)='yes');
CREATE POLICY catalog_public_variant ON "ProductVariant" FOR SELECT USING (current_setting('marketpro.catalog_public',true)='yes' AND active AND EXISTS(SELECT 1 FROM "Product" p WHERE p.id="ProductVariant"."productId" AND p."sellerId"="ProductVariant"."sellerId"));
CREATE POLICY catalog_admin_variant ON "ProductVariant" FOR SELECT USING(current_setting('marketpro.catalog_admin',true)='yes');
CREATE POLICY catalog_public_inventory ON "Inventory" FOR SELECT USING (current_setting('marketpro.catalog_public',true)='yes' AND EXISTS(SELECT 1 FROM "ProductVariant" v WHERE v.id="Inventory"."variantId" AND v."sellerId"="Inventory"."sellerId"));
CREATE POLICY catalog_admin_inventory ON "Inventory" FOR SELECT USING(current_setting('marketpro.catalog_admin',true)='yes');
CREATE POLICY catalog_public_image ON "ProductImage" FOR SELECT USING(current_setting('marketpro.catalog_public',true)='yes' AND EXISTS(SELECT 1 FROM "Product" p WHERE p.id="ProductImage"."productId" AND p."sellerId"="ProductImage"."sellerId"));
CREATE POLICY catalog_admin_image ON "ProductImage" FOR SELECT USING(current_setting('marketpro.catalog_admin',true)='yes');
-- Public DTOs only expose the fixed synthetic image token, not MediaObject/private files.
