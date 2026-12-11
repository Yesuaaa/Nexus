ALTER TABLE "PayrollBenefitClaim"
  DROP CONSTRAINT "PayrollBenefitClaim_kind_check",
  ADD CONSTRAINT "PayrollBenefitClaim_kind_check"
    CHECK (kind IN ('THIRTEENTH_MONTH', 'FIXED_BONUS', 'OTHER_EARNINGS'));
