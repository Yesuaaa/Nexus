CREATE TABLE "PayrollFinalPayInput" (
  id TEXT PRIMARY KEY,
  "runId" TEXT NOT NULL REFERENCES "PayrollRun"(id) ON DELETE RESTRICT,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"(id) ON DELETE RESTRICT,
  "employmentPeriodId" TEXT NOT NULL REFERENCES "PayrollEmploymentPeriod"(id) ON DELETE RESTRICT,
  "recordedById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  details JSONB NOT NULL,
  UNIQUE ("runId", "employeeId", revision)
);

CREATE TABLE "PayrollFinalPayClaim" (
  "employeeId" TEXT NOT NULL REFERENCES "Employee"(id) ON DELETE RESTRICT,
  key TEXT NOT NULL,
  "inputId" TEXT NOT NULL REFERENCES "PayrollFinalPayInput"(id) ON DELETE RESTRICT,
  "calculationId" TEXT NOT NULL REFERENCES "PayrollRunCalculation"(id) ON DELETE RESTRICT,
  PRIMARY KEY ("employeeId", key)
);

CREATE FUNCTION protect_payroll_final_pay_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Final pay evidence and claims are append-only' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_final_pay_input_immutable BEFORE UPDATE OR DELETE ON "PayrollFinalPayInput"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_final_pay_history();
CREATE TRIGGER payroll_final_pay_claim_immutable BEFORE UPDATE OR DELETE ON "PayrollFinalPayClaim"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_final_pay_history();
