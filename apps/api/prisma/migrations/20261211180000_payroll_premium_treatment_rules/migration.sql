-- Store treatment decisions in the existing immutable, effective-dated policy revision.
ALTER TABLE "PayrollPremiumPolicy" ADD COLUMN "financialTreatmentRules" JSONB;
ALTER TABLE "PayrollPremiumPolicy" ADD CONSTRAINT "payroll_premium_financial_rules_array"
  CHECK ("financialTreatmentRules" IS NULL OR jsonb_typeof("financialTreatmentRules") = 'array');
