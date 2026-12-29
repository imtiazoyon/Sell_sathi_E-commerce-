-- AlterTable
ALTER TABLE "Seller" ADD COLUMN     "publicName" TEXT,
ADD COLUMN     "storefrontPublished" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SellerVerification" ADD COLUMN     "fixtureType" TEXT;

-- CreateTable
CREATE TABLE "SellerApplicant" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sellerId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerApplicant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerReviewEvent" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "fromStatus" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerReviewEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SellerApplicant_userId_key" ON "SellerApplicant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SellerApplicant_sellerId_key" ON "SellerApplicant"("sellerId");

-- CreateIndex
CREATE INDEX "SellerReviewEvent_sellerId_createdAt_idx" ON "SellerReviewEvent"("sellerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SellerReviewEvent_sellerId_revision_key" ON "SellerReviewEvent"("sellerId", "revision");

-- CreateIndex
CREATE INDEX "Seller_status_storefrontPublished_idx" ON "Seller"("status", "storefrontPublished");

-- AddForeignKey
ALTER TABLE "SellerApplicant" ADD CONSTRAINT "SellerApplicant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerApplicant" ADD CONSTRAINT "SellerApplicant_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerReviewEvent" ADD CONSTRAINT "SellerReviewEvent_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerReviewEvent" ADD CONSTRAINT "SellerReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A seller must be approved and explicitly publish a nonempty public-facing name.
ALTER TABLE "Seller" ADD CONSTRAINT seller_publish_approved CHECK (NOT "storefrontPublished" OR ("status"='APPROVED' AND "publicName" IS NOT NULL AND length(trim("publicName")) BETWEEN 2 AND 80));
ALTER TABLE "Seller" ADD CONSTRAINT seller_slug_format CHECK ("slug" ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' AND "slug" !~ '--');
ALTER TABLE "SellerVerification" ADD CONSTRAINT seller_fixture_type CHECK ("fixtureType" IS NULL OR "fixtureType" IN ('BUSINESS_REGISTRATION_TEST','IDENTITY_TEST'));
ALTER TABLE "SellerReviewEvent" ADD CONSTRAINT seller_review_states CHECK ("fromStatus" IN ('NONE','PENDING','MORE_INFO','APPROVED','REJECTED','SUSPENDED') AND "toStatus" IN ('PENDING','MORE_INFO','APPROVED','REJECTED','SUSPENDED') AND "revision">0);
CREATE TRIGGER seller_review_immutable BEFORE UPDATE OR DELETE ON "SellerReviewEvent" FOR EACH ROW EXECUTE FUNCTION reject_mutation();
-- Private document metadata/review history: transaction-local own seller or reviewed admin scope only.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['SellerVerification','SellerReviewEvent','MediaObject'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY seller_review_scope ON public.%I USING ("sellerId"=nullif(current_setting(''marketpro.seller_id'',true),'''')::uuid OR current_setting(''marketpro.admin_review'',true)=''yes'') WITH CHECK ("sellerId"=nullif(current_setting(''marketpro.seller_id'',true),'''')::uuid OR current_setting(''marketpro.admin_review'',true)=''yes'')',t);
 END LOOP;
END $$;
