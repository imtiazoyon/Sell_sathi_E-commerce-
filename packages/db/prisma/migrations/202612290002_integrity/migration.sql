-- Checks, append-only balanced journals and tenant RLS.
ALTER TABLE "User" ADD CHECK ("email"=lower(trim("email")) AND length("email")<=254), ADD CHECK ("status" IN ('ACTIVE','SUSPENDED','DISABLED'));
ALTER TABLE "Currency" ADD CHECK ("scale" BETWEEN 0 AND 4 AND "code"~'^[A-Z]{3}$');
ALTER TABLE "Seller" ADD CHECK ("status" IN ('PENDING','APPROVED','REJECTED','SUSPENDED','MORE_INFO') AND "revision">0);
ALTER TABLE "SellerMember" ADD CHECK ("role" IN ('OWNER','STAFF','VIEWER'));
ALTER TABLE "Product" ADD CHECK ("status" IN ('DRAFT','ACTIVE','ARCHIVED') AND "moderationState" IN ('PENDING','APPROVED','REJECTED') AND "revision">0);
ALTER TABLE "ProductVariant" ADD CHECK ("priceMinor">=0 AND "revision">0);
ALTER TABLE "Inventory" ADD CHECK ("onHand">=0 AND "reserved">=0 AND "reserved"<="onHand" AND "revision">0);
ALTER TABLE "InventoryMovement" ADD CHECK ("delta"<>0);
ALTER TABLE "CartItem" ADD CHECK ("quantity">0 AND "quantity"<=1000);
CREATE UNIQUE INDEX cart_active_buyer_currency ON "Cart"("buyerId","currencyCode") WHERE "active"=true;
ALTER TABLE "QuoteItem" ADD CHECK ("quantity">0 AND "priceMinor">=0);
ALTER TABLE "StockReservation" ADD CHECK ("quantity">0 AND "status" IN ('RESERVED','COMMITTED','RELEASED','EXPIRED'));
ALTER TABLE "Order" ADD CHECK ("totalMinor">=0 AND "revision">0);
ALTER TABLE "SellerOrder" ADD CHECK ("totalMinor">=0 AND "revision">0);
ALTER TABLE "OrderItem" ADD CHECK ("quantity">0 AND "unitMinor">=0 AND "discountMinor">=0 AND "taxMinor">=0 AND "commissionMinor">=0);
ALTER TABLE "ReturnRequest" ADD CHECK ("quantity">0);
ALTER TABLE "Payment" ADD CHECK ("amountMinor">=0 AND (("fxRate" IS NULL AND "fxRateAt" IS NULL AND "currencyCode"="orderCurrencyCode") OR ("fxRate">0 AND "fxRateAt" IS NOT NULL)));
ALTER TABLE "PaymentTransaction" ADD CHECK ("amountMinor">=0);
ALTER TABLE "Refund" ADD CHECK ("amountMinor">0);
ALTER TABLE "RefundAllocation" ADD CHECK ("quantity">0 AND "amountMinor">=0 AND "commissionMinor">=0 AND "taxMinor">=0 AND "shippingMinor">=0 AND "discountMinor">=0);
ALTER TABLE "CommissionRule" ADD CHECK ("rateBps" BETWEEN 0 AND 10000 AND ("effectiveUntil" IS NULL OR "effectiveUntil">"effectiveFrom"));
ALTER TABLE "Commission" ADD CHECK ("amountMinor">=0);
ALTER TABLE "LedgerEntry" ADD CHECK (("debitMinor">0 AND "creditMinor"=0) OR ("debitMinor"=0 AND "creditMinor">0));
ALTER TABLE "Withdrawal" ADD CHECK ("amountMinor">0 AND "revision">0);
ALTER TABLE "ShippingRate" ADD CHECK ("rateMinor">=0 AND ("freeThresholdMinor" IS NULL OR "freeThresholdMinor">=0) AND ("minWeightGram" IS NULL OR "minWeightGram">=0) AND ("maxWeightGram" IS NULL OR "maxWeightGram">=coalesce("minWeightGram",0)));
ALTER TABLE "Coupon" ADD CHECK ("endsAt">"startsAt" AND ("usageLimit" IS NULL OR "usageLimit">0)), ADD CHECK (("sellerId" IS NULL AND "scopeKey"='platform') OR ("sellerId" IS NOT NULL AND "scopeKey"="sellerId"::text)), ADD CHECK (("kind"='FIXED' AND "amountMinor">0 AND "currencyCode" IS NOT NULL AND "rateBps" IS NULL) OR ("kind"='PERCENT' AND "rateBps" BETWEEN 1 AND 10000 AND "amountMinor" IS NULL));
ALTER TABLE "CouponUsage" ADD CHECK ("amountMinor">=0);
ALTER TABLE "Review" ADD CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "SupportTicket" ADD CHECK ("sellerOrderId" IS NULL OR "sellerId" IS NOT NULL);
ALTER TABLE "ExchangeRate" ADD CHECK ("rate">0 AND "expiresAt">"rateAt" AND "baseCode"<>"quoteCode");
ALTER TABLE "TaxRule" ADD CHECK ("rateBps" BETWEEN 0 AND 10000 AND "displayMode" IN ('INCLUSIVE','EXCLUSIVE') AND ("effectiveUntil" IS NULL OR "effectiveUntil">"effectiveFrom"));
ALTER TABLE "StoreSetting" ADD CHECK (("sellerId" IS NULL AND "scopeKey"='platform') OR ("sellerId" IS NOT NULL AND "scopeKey"="sellerId"::text));
ALTER TABLE "Session" ADD CHECK ("audience" IN ('CUSTOMER','SELLER','ADMIN') AND "clientType" IN ('MOBILE','WEB') AND "version">0);
ALTER TABLE "AuthChallenge" ADD CHECK ("purpose" IN ('VERIFY','RECOVER'));
CREATE UNIQUE INDEX auth_active_challenge ON "AuthChallenge"("userId","purpose") WHERE "consumedAt" IS NULL;
ALTER TABLE "RateBucket" ADD CHECK ("count">0);
ALTER TABLE "MediaObject" ADD CHECK ("sizeBytes">0 AND "sizeBytes"<=20000000 AND "visibility" IN ('PRIVATE','PUBLIC'));
CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ BEGIN RAISE EXCEPTION 'Immutable historical row'; END $$;
CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER journal_append_only BEFORE UPDATE OR DELETE ON "JournalTransaction" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER inventory_movement_append_only BEFORE UPDATE OR DELETE ON "InventoryMovement" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER audit_append_only BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE FUNCTION enforce_journal_insert() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ BEGIN IF NOT EXISTS(SELECT 1 FROM public."JournalTransaction" WHERE id=NEW."journalId" AND "createdTxId"=txid_current()) THEN RAISE EXCEPTION 'Ledger entries must post with new journal'; END IF; RETURN NEW; END $$;
CREATE TRIGGER journal_same_transaction BEFORE INSERT ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION enforce_journal_insert();
CREATE FUNCTION check_journal_balance() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ DECLARE j uuid; n bigint; balance numeric; BEGIN
 IF TG_TABLE_NAME='JournalTransaction' THEN j=NEW.id; ELSE j=NEW."journalId"; END IF;
 SELECT count(*),coalesce(sum("debitMinor"-"creditMinor"),0) INTO n,balance FROM public."LedgerEntry" WHERE "journalId"=j;
 IF n<2 OR balance<>0 THEN RAISE EXCEPTION 'Unbalanced journal'; END IF; RETURN NEW; END $$;
CREATE CONSTRAINT TRIGGER journal_balance AFTER INSERT ON "JournalTransaction" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_balance();
CREATE CONSTRAINT TRIGGER entry_balance AFTER INSERT ON "LedgerEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_balance();
-- Runtime non-owner role: scope is transaction-local, set by trusted server after membership check.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['Product','ProductVariant','ProductImage','Inventory','InventoryMovement','StockReservation','SellerOrder','OrderItem','SellerWalletAccount','Withdrawal','Shipment','ProductQuestion','ProductAnswer'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY seller_tenant ON public.%I USING ("sellerId" = nullif(current_setting(''marketpro.seller_id'',true),'''')::uuid) WITH CHECK ("sellerId" = nullif(current_setting(''marketpro.seller_id'',true),'''')::uuid)',t);
 END LOOP;
END $$;
