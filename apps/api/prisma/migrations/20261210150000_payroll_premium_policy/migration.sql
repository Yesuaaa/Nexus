CREATE TABLE "PayrollPremiumPolicy" (
  "id" TEXT PRIMARY KEY,
  "previousId" TEXT REFERENCES "PayrollPremiumPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "eligibilityGroups" TEXT[] NOT NULL,
  "eligibilityNotes" VARCHAR(1000) NOT NULL,
  "coverageConfirmed" BOOLEAN NOT NULL DEFAULT false,
  "policyReference" VARCHAR(500) NOT NULL,
  "monthlyAnnualDays" DECIMAL(8,3),
  "monthlyNormalHours" DECIMAL(5,2),
  "dailyNormalHours" DECIMAL(5,2),
  "nightEnabled" BOOLEAN NOT NULL DEFAULT false,
  "nightPercent" DECIMAL(7,3),
  "nightStart" VARCHAR(5),
  "nightEnd" VARCHAR(5),
  "status" VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','REVIEWED','ACTIVE')),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedBy" TEXT,
  "reviewedAt" TIMESTAMPTZ(3),
  "activatedBy" TEXT,
  "activatedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "PayrollPremiumPolicy_status_effectiveFrom_idx" ON "PayrollPremiumPolicy"("status", "effectiveFrom");
CREATE INDEX "PayrollPremiumPolicy_createdAt_idx" ON "PayrollPremiumPolicy"("createdAt");
CREATE INDEX "PayrollPremiumPolicy_previousId_idx" ON "PayrollPremiumPolicy"("previousId");
CREATE UNIQUE INDEX "PayrollPremiumPolicy_active_effectiveFrom_uq" ON "PayrollPremiumPolicy"("effectiveFrom") WHERE "status" = 'ACTIVE';
CREATE TABLE "PayrollPremiumRate" (
  "policyId" TEXT NOT NULL REFERENCES "PayrollPremiumPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "classification" VARCHAR(48) NOT NULL,
  "firstHours" DECIMAL(8,4),
  "overtime" DECIMAL(8,4),
  PRIMARY KEY ("policyId", "classification"),
  CHECK ("firstHours" IS NULL OR "firstHours" > 0),
  CHECK ("overtime" IS NULL OR "overtime" > 0)
);
CREATE FUNCTION payroll_premium_policy_immutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Premium policy revisions cannot be deleted'; END IF;
  IF OLD."status" = 'ACTIVE' OR (to_jsonb(OLD) - ARRAY['status','reviewedBy','reviewedAt','activatedBy','activatedAt']) IS DISTINCT FROM (to_jsonb(NEW) - ARRAY['status','reviewedBy','reviewedAt','activatedBy','activatedAt']) OR NOT ((OLD."status" = 'DRAFT' AND NEW."status" = 'REVIEWED') OR (OLD."status" = 'REVIEWED' AND NEW."status" = 'ACTIVE')) THEN
    RAISE EXCEPTION 'Premium policy revisions are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER payroll_premium_policy_immutable BEFORE UPDATE OR DELETE ON "PayrollPremiumPolicy" FOR EACH ROW EXECUTE FUNCTION payroll_premium_policy_immutable();
CREATE FUNCTION payroll_premium_rate_immutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' AND EXISTS (SELECT 1 FROM "PayrollPremiumPolicy" WHERE "id" = NEW."policyId" AND "status" = 'DRAFT') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Premium rate revisions are immutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER payroll_premium_rate_immutable BEFORE INSERT OR UPDATE OR DELETE ON "PayrollPremiumRate" FOR EACH ROW EXECUTE FUNCTION payroll_premium_rate_immutable();
