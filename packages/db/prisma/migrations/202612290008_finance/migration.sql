-- Local synthetic seller accounting/settlement. Balance always derived from immutable journal.
ALTER TABLE "SellerOrder" ADD COLUMN "settlementState" TEXT NOT NULL DEFAULT 'UNACCRUED' CHECK ("settlementState" IN ('UNACCRUED','PENDING','RELEASED','REVERSED'));
ALTER TABLE "SellerOrder" ADD COLUMN "releaseEligibleAt" TIMESTAMPTZ(6);
ALTER TABLE "SellerOrder" ADD COLUMN "releasedAt" TIMESTAMPTZ(6);
ALTER TABLE "RefundAllocation" ADD COLUMN "sellerPayableMinor" DECIMAL(20,0) NOT NULL DEFAULT 0 CHECK ("sellerPayableMinor">=0);
ALTER TABLE "RefundAllocation" ADD COLUMN "platformDiscountMinor" DECIMAL(20,0) NOT NULL DEFAULT 0 CHECK ("platformDiscountMinor">=0);
ALTER TABLE "CommissionRule" ADD CONSTRAINT commission_local_base CHECK (base='MERCHANDISE_NET_SELLER_DISCOUNT_EXCL_TAX_SHIPPING');
ALTER TABLE "Commission" ADD CONSTRAINT commission_nonnegative CHECK ("amountMinor">=0);
ALTER TABLE "Withdrawal" ADD CONSTRAINT withdrawal_local_state CHECK (status IN ('REQUESTED','APPROVED_LOCAL','REJECTED','CANCELLED') AND "amountMinor">0 AND "revision">0 AND "payoutMethodToken"='LOCAL_DEMO_ONLY');
CREATE TRIGGER commission_immutable BEFORE UPDATE OR DELETE ON "Commission" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER payout_immutable BEFORE UPDATE OR DELETE ON "Payout" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
-- Finance service scopes are transaction-local and set only after auth/owner/permission.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['SellerWalletAccount','Withdrawal','CommissionRule','Commission','Payout','Reconciliation','LedgerAccount','JournalTransaction','LedgerEntry','SellerOrder','OrderItem','Payment','PaymentTransaction','Refund','RefundAllocation','ReturnRequest','Order'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY finance_engine ON public.%I USING (current_setting(''marketpro.finance_engine'',true)=''yes'') WITH CHECK (current_setting(''marketpro.finance_engine'',true)=''yes'')',t);
 END LOOP;
END $$;
-- Commission snapshot selection during trusted checkout, and append-only rows.
CREATE POLICY checkout_commission_rule_read ON "CommissionRule" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY checkout_commission_insert ON "Commission" FOR INSERT WITH CHECK(current_setting('marketpro.checkout_engine',true)='yes');
CREATE POLICY checkout_commission_read ON "Commission" FOR SELECT USING(current_setting('marketpro.checkout_engine',true)='yes');
CREATE UNIQUE INDEX commission_one_open_scope ON "CommissionRule" (coalesce("sellerId",'00000000-0000-0000-0000-000000000000'::uuid),coalesce("categoryId",'00000000-0000-0000-0000-000000000000'::uuid)) WHERE "effectiveUntil" IS NULL;
