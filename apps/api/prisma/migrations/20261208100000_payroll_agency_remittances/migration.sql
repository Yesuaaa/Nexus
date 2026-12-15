CREATE TABLE "PayrollAgencyObligation" (
  "id" TEXT PRIMARY KEY,
  "calculationId" TEXT NOT NULL REFERENCES "PayrollRunCalculation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "agency" VARCHAR(16) NOT NULL CHECK ("agency" IN ('SSS', 'PHILHEALTH', 'PAGIBIG', 'BIR')),
  "employeeAmount" DECIMAL(14,2) NOT NULL CHECK ("employeeAmount" >= 0),
  "employerExpense" DECIMAL(14,2) NOT NULL CHECK ("employerExpense" >= 0),
  UNIQUE ("calculationId", "agency"),
  CHECK ("employeeAmount" + "employerExpense" BETWEEN 0.01 AND 999999999999.99),
  CHECK ("agency" <> 'BIR' OR "employerExpense" = 0)
);

CREATE TABLE "PayrollAgencyRemittance" (
  "id" TEXT PRIMARY KEY,
  "obligationId" TEXT NOT NULL REFERENCES "PayrollAgencyObligation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "paymentDate" DATE NOT NULL,
  "reference" VARCHAR(160) NOT NULL UNIQUE,
  "evidence" VARCHAR(2000) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "verifiedById" TEXT NOT NULL,
  "verifiedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reversesId" TEXT UNIQUE REFERENCES "PayrollAgencyRemittance" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PayrollAgencyRemittance_obligationId_paymentDate_idx" ON "PayrollAgencyRemittance" ("obligationId", "paymentDate");

CREATE FUNCTION protect_payroll_agency_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payroll agency obligation and remittance history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_agency_obligation_immutable BEFORE UPDATE OR DELETE ON "PayrollAgencyObligation"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_agency_history();
CREATE TRIGGER payroll_agency_remittance_immutable BEFORE UPDATE OR DELETE ON "PayrollAgencyRemittance"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_agency_history();
