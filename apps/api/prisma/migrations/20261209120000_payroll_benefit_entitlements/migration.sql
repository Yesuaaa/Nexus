CREATE TABLE "PayrollBenefitInput" (
    id TEXT PRIMARY KEY,
    "runId" TEXT NOT NULL REFERENCES "PayrollRun"(id) ON DELETE RESTRICT,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"(id) ON DELETE RESTRICT,
    reference TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK (revision > 0),
    details JSONB NOT NULL,
    "recordedById" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
    "recordedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE ("runId", "employeeId", reference, revision)
);

CREATE TABLE "PayrollBenefitClaim" (
    "inputId" TEXT PRIMARY KEY REFERENCES "PayrollBenefitInput"(id) ON DELETE RESTRICT,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"(id) ON DELETE RESTRICT,
    "componentId" TEXT NOT NULL UNIQUE REFERENCES "PayrollRunItemComponent"(id) ON DELETE RESTRICT,
    "earningYear" INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('THIRTEENTH_MONTH','FIXED_BONUS')),
    reference TEXT NOT NULL,
    amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
    "correctsReference" TEXT,
    CONSTRAINT "payroll_benefit_reference_once" UNIQUE ("employeeId", reference),
    CONSTRAINT "payroll_benefit_correction_once" UNIQUE ("employeeId", "correctsReference"),
    CONSTRAINT "payroll_benefit_correction_source" FOREIGN KEY ("employeeId", "correctsReference")
        REFERENCES "PayrollBenefitClaim" ("employeeId", reference) ON DELETE RESTRICT
);
CREATE INDEX "payroll_benefit_employee_year" ON "PayrollBenefitClaim" ("employeeId", "earningYear", kind);

CREATE FUNCTION protect_payroll_benefit_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Payroll benefit records are append-only' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_benefit_input_immutable BEFORE UPDATE OR DELETE ON "PayrollBenefitInput"
    FOR EACH ROW EXECUTE FUNCTION protect_payroll_benefit_history();
CREATE TRIGGER payroll_benefit_claim_immutable BEFORE UPDATE OR DELETE ON "PayrollBenefitClaim"
    FOR EACH ROW EXECUTE FUNCTION protect_payroll_benefit_history();
