CREATE TABLE "PayrollHourlyPremiumBasisReview" (
  "id" TEXT PRIMARY KEY,
  "basisId" TEXT NOT NULL UNIQUE REFERENCES "PayrollStatutoryBasis"("id") ON DELETE RESTRICT,
  "premiumEvidenceId" TEXT NOT NULL REFERENCES "PayrollPremiumEvidence"("id") ON DELETE RESTRICT,
  "fingerprint" VARCHAR(64) NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "reviewReference" VARCHAR(500) NOT NULL CHECK (length(trim("reviewReference")) >= 5),
  "reviewedById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "reviewedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER hourly_premium_basis_review_immutable BEFORE UPDATE OR DELETE ON "PayrollHourlyPremiumBasisReview"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_statutory_history();
