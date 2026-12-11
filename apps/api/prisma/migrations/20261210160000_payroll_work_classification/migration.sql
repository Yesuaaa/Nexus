CREATE TABLE "PayrollPremiumEligibilityProfile" (
  "id" TEXT PRIMARY KEY, "name" VARCHAR(120) NOT NULL,
  "eligibility" VARCHAR(16) NOT NULL CHECK ("eligibility" IN ('ELIGIBLE','INELIGIBLE','UNCONFIRMED')),
  "legallyConfirmed" BOOLEAN NOT NULL DEFAULT false, "legalReference" VARCHAR(500) NOT NULL,
  "policyId" TEXT REFERENCES "PayrollPremiumPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "PayrollPremiumEligibilityAssignment" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "profileId" TEXT NOT NULL REFERENCES "PayrollPremiumEligibilityProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "locationCode" VARCHAR(80) NOT NULL, "effectiveFrom" DATE NOT NULL, "reason" VARCHAR(500) NOT NULL,
  "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("employeeId", "effectiveFrom")
);
CREATE INDEX "PayrollPremiumEligibilityAssignment_employeeId_effectiveFrom_idx" ON "PayrollPremiumEligibilityAssignment"("employeeId", "effectiveFrom");
CREATE TABLE "PayrollHolidayRevision" (
  "id" TEXT PRIMARY KEY, "holidayId" TEXT NOT NULL, "revision" INTEGER NOT NULL,
  "name" VARCHAR(120) NOT NULL, "holidayDate" DATE NOT NULL,
  "classification" VARCHAR(32) NOT NULL CHECK ("classification" IN ('REGULAR','SPECIAL_NON_WORKING','SPECIAL_WORKING','DOUBLE_REGULAR','OTHER')),
  "description" VARCHAR(1000) NOT NULL, "scope" VARCHAR(16) NOT NULL CHECK ("scope" IN ('NATIONAL','REGIONAL','LOCAL','COMPANY')),
  "locationCode" VARCHAR(80) NOT NULL, "source" VARCHAR(500) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "reason" VARCHAR(500) NOT NULL,
  "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("holidayId", "revision")
);
CREATE INDEX "PayrollHolidayRevision_holidayDate_idx" ON "PayrollHolidayRevision"("holidayDate");
CREATE TABLE "PayrollHolidayCoverage" (
  "id" TEXT PRIMARY KEY, "year" INTEGER NOT NULL, "locationCode" VARCHAR(80) NOT NULL,
  "source" VARCHAR(500) NOT NULL, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE ("year", "locationCode")
);
CREATE FUNCTION payroll_classification_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Payroll classification history is append-only'; END $$;
CREATE TRIGGER payroll_eligibility_profile_immutable BEFORE UPDATE OR DELETE ON "PayrollPremiumEligibilityProfile" FOR EACH ROW EXECUTE FUNCTION payroll_classification_immutable();
CREATE TRIGGER payroll_eligibility_assignment_immutable BEFORE UPDATE OR DELETE ON "PayrollPremiumEligibilityAssignment" FOR EACH ROW EXECUTE FUNCTION payroll_classification_immutable();
CREATE TRIGGER payroll_holiday_revision_immutable BEFORE UPDATE OR DELETE ON "PayrollHolidayRevision" FOR EACH ROW EXECUTE FUNCTION payroll_classification_immutable();
CREATE TRIGGER payroll_holiday_coverage_immutable BEFORE UPDATE OR DELETE ON "PayrollHolidayCoverage" FOR EACH ROW EXECUTE FUNCTION payroll_classification_immutable();
