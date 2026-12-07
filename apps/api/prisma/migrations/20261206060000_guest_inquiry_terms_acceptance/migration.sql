ALTER TABLE "ServiceInquiry"
  ADD COLUMN "termsVersion" VARCHAR(32),
  ADD COLUMN "termsAcceptedAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "ServiceInquiry_terms_acceptance_pair"
    CHECK (("termsVersion" IS NULL) = ("termsAcceptedAt" IS NULL));
