ALTER TABLE "PayrollXenditAttempt"
  ADD COLUMN "claimToken" UUID,
  ADD COLUMN "claimExpiresAt" TIMESTAMPTZ(3),
  ADD CONSTRAINT "payroll_xendit_claim_pair"
    CHECK (("claimToken" IS NULL) = ("claimExpiresAt" IS NULL));
