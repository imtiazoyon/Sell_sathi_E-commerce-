-- Local synthetic payment and refund stage. No real provider connection.
ALTER TABLE "Payment" ADD COLUMN "expectedOrderRevision" INT NOT NULL DEFAULT 1 CHECK ("expectedOrderRevision">0);
ALTER TABLE "Payment" ADD COLUMN "revision" INT NOT NULL DEFAULT 1 CHECK ("revision">0);
ALTER TABLE "Payment" ADD COLUMN "capturedAt" TIMESTAMPTZ(6);
ALTER TABLE "Payment" ADD CONSTRAINT payment_local_state CHECK ("status" IN ('PENDING','VOID','CAPTURED','PARTIALLY_REFUNDED','REFUNDED'));
CREATE UNIQUE INDEX payment_single_live_order ON "Payment"("orderId") WHERE "status" IN ('PENDING','CAPTURED','PARTIALLY_REFUNDED','REFUNDED');
ALTER TABLE "ReturnRequest" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'RETURN_AFTER_DELIVERY' CHECK ("kind" IN ('CANCEL_BEFORE_SHIPMENT','RETURN_AFTER_DELIVERY'));
ALTER TABLE "ReturnRequest" ADD CONSTRAINT return_local_state CHECK ("status" IN ('REQUESTED','APPROVED','REJECTED'));
CREATE UNIQUE INDEX one_pending_item_refund ON "ReturnRequest"("orderItemId") WHERE status='REQUESTED';
ALTER TABLE "Refund" ADD CONSTRAINT refund_local_state CHECK ("status"='COMPLETED_LOCAL');
CREATE UNIQUE INDEX one_refund_per_request ON "Refund"("returnRequestId") WHERE "returnRequestId" IS NOT NULL;
ALTER TABLE "RefundAllocation" ADD CONSTRAINT refund_allocation_amounts CHECK ("quantity">0 AND "amountMinor">0 AND "commissionMinor">=0 AND "taxMinor">=0 AND "shippingMinor">=0 AND "discountMinor">=0);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['Payment','PaymentTransaction','PaymentWebhookEvent','ReturnRequest','Refund','RefundAllocation','LedgerAccount','JournalTransaction','LedgerEntry'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY payment_engine ON public.%I USING (current_setting(''marketpro.payment_engine'',true)=''yes'') WITH CHECK (current_setting(''marketpro.payment_engine'',true)=''yes'')',t);
 END LOOP;
END $$;
-- Trusted checkout service may read payment projections and void pending intents when unpaid order changes.
CREATE POLICY checkout_payment_read ON "Payment" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY checkout_payment_void ON "Payment" FOR UPDATE USING(current_setting('marketpro.checkout_engine',true)='yes' AND status='PENDING') WITH CHECK(current_setting('marketpro.checkout_engine',true)='yes' AND status='VOID');
CREATE POLICY checkout_return_read ON "ReturnRequest" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY checkout_refund_read ON "Refund" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY checkout_allocation_read ON "RefundAllocation" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE TRIGGER payment_transaction_immutable BEFORE UPDATE OR DELETE ON "PaymentTransaction" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER payment_webhook_immutable BEFORE UPDATE OR DELETE ON "PaymentWebhookEvent" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER refund_immutable BEFORE UPDATE OR DELETE ON "Refund" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER refund_allocation_immutable BEFORE UPDATE OR DELETE ON "RefundAllocation" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE UNIQUE INDEX payment_single_local_capture ON "PaymentTransaction"("paymentId") WHERE kind='CAPTURE_LOCAL';
-- DB-level safeguards back up the serialized service: one order, exact refund cap,
-- quantity cap and complete refund allocations in the same transaction.
CREATE FUNCTION enforce_local_refund_cap() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE p record; used numeric; BEGIN
 SELECT * INTO p FROM public."Payment" WHERE id=NEW."paymentId" FOR UPDATE;
 IF NOT FOUND OR p.status NOT IN ('CAPTURED','PARTIALLY_REFUNDED') OR p."currencyCode"<>NEW."currencyCode" THEN RAISE EXCEPTION 'Refund payment scope denied'; END IF;
 SELECT coalesce(sum("amountMinor"),0) INTO used FROM public."Refund" WHERE "paymentId"=NEW."paymentId";
 IF used+NEW."amountMinor">p."amountMinor" THEN RAISE EXCEPTION 'Refund cap exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_cap_before_insert BEFORE INSERT ON "Refund" FOR EACH ROW EXECUTE FUNCTION enforce_local_refund_cap();
CREATE FUNCTION enforce_local_refund_item() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE order_id uuid; item_order uuid; original_qty int; used_qty bigint; BEGIN
 SELECT p."orderId" INTO order_id FROM public."Refund" r JOIN public."Payment" p ON p.id=r."paymentId" WHERE r.id=NEW."refundId";
 SELECT s."orderId",i.quantity INTO item_order,original_qty FROM public."OrderItem" i JOIN public."SellerOrder" s ON s.id=i."sellerOrderId" WHERE i.id=NEW."orderItemId";
 IF order_id IS NULL OR item_order IS NULL OR order_id<>item_order THEN RAISE EXCEPTION 'Refund allocation order mismatch'; END IF;
 SELECT coalesce(sum(quantity),0) INTO used_qty FROM public."RefundAllocation" WHERE "orderItemId"=NEW."orderItemId";
 IF used_qty+NEW.quantity>original_qty THEN RAISE EXCEPTION 'Refund quantity cap exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_item_before_insert BEFORE INSERT ON "RefundAllocation" FOR EACH ROW EXECUTE FUNCTION enforce_local_refund_item();
CREATE FUNCTION check_local_refund_allocated() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE rid uuid; total numeric; expected numeric; BEGIN
 IF TG_TABLE_NAME='Refund' THEN rid=NEW.id; ELSE rid=NEW."refundId"; END IF;
 SELECT "amountMinor" INTO expected FROM public."Refund" WHERE id=rid;
 SELECT coalesce(sum("amountMinor"),0) INTO total FROM public."RefundAllocation" WHERE "refundId"=rid;
 IF expected IS NULL OR total<>expected THEN RAISE EXCEPTION 'Refund allocations incomplete'; END IF;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER refund_allocated_deferred AFTER INSERT ON "Refund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_local_refund_allocated();
CREATE CONSTRAINT TRIGGER refund_allocation_deferred AFTER INSERT ON "RefundAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_local_refund_allocated();
