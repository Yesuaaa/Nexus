CREATE TABLE "PayrollTaxInput" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "runId" TEXT NOT NULL REFERENCES "PayrollRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "payDate" DATE NOT NULL,
  "details" JSONB NOT NULL,
  "evidenceReference" VARCHAR(250) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("employeeId", "runId", "revision")
);

CREATE TABLE "PayrollTaxSnapshot" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "runId" TEXT NOT NULL REFERENCES "PayrollRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "inputId" TEXT NOT NULL REFERENCES "PayrollTaxInput" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "componentId" TEXT NOT NULL UNIQUE REFERENCES "PayrollRunItemComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "year" INTEGER NOT NULL CHECK ("year" = EXTRACT(YEAR FROM "payDate")),
  "payDate" DATE NOT NULL,
  "annualized" BOOLEAN NOT NULL,
  "openingBenefitExemption" DECIMAL(14,2) NOT NULL CHECK ("openingBenefitExemption" >= 0),
  "benefitExemption" DECIMAL(14,2) NOT NULL CHECK ("benefitExemption" >= 0),
  "details" JSONB NOT NULL,
  UNIQUE ("employeeId", "runId"),
  CHECK ("openingBenefitExemption" + "benefitExemption" <= 90000)
);
CREATE INDEX "PayrollTaxSnapshot_employeeId_year_payDate_idx" ON "PayrollTaxSnapshot" ("employeeId", "year", "payDate");
CREATE UNIQUE INDEX payroll_tax_one_annual_reconciliation ON "PayrollTaxSnapshot" ("employeeId", "year") WHERE "annualized";

CREATE FUNCTION check_payroll_annual_benefit_exemption() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  used DECIMAL;
  opening_mismatch BOOLEAN;
BEGIN
  PERFORM pg_advisory_xact_lock(848234, 1);
  SELECT COALESCE(SUM("benefitExemption"), 0),
         COALESCE(BOOL_OR("openingBenefitExemption" <> NEW."openingBenefitExemption"), FALSE)
    INTO used, opening_mismatch
    FROM "PayrollTaxSnapshot"
   WHERE "employeeId" = NEW."employeeId" AND "year" = NEW."year";
  IF opening_mismatch OR used + NEW."openingBenefitExemption" + NEW."benefitExemption" > 90000 THEN
    RAISE EXCEPTION 'Annual benefit exemption exceeds the employee limit or changes the opening balance' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payroll_tax_benefit_cap BEFORE INSERT ON "PayrollTaxSnapshot"
  FOR EACH ROW EXECUTE FUNCTION check_payroll_annual_benefit_exemption();

CREATE FUNCTION protect_payroll_tax_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payroll tax history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_tax_input_immutable BEFORE UPDATE OR DELETE ON "PayrollTaxInput"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_tax_history();
CREATE TRIGGER payroll_tax_snapshot_immutable BEFORE UPDATE OR DELETE ON "PayrollTaxSnapshot"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_tax_history();
