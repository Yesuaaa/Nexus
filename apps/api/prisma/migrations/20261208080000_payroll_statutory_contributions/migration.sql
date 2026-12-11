CREATE TABLE "PayrollStatutoryBasis" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "month" DATE NOT NULL CHECK (EXTRACT(DAY FROM "month") = 1),
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "sss" DECIMAL(14,2) NOT NULL CHECK ("sss" > 0),
  "philhealth" DECIMAL(14,2) NOT NULL CHECK ("philhealth" > 0),
  "pagibig" DECIMAL(14,2) NOT NULL CHECK ("pagibig" > 0),
  "evidenceReference" VARCHAR(250) NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("employeeId", "month", "revision")
);
CREATE TABLE "PayrollStatutoryObligation" (
  "id" TEXT PRIMARY KEY,
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "month" DATE NOT NULL CHECK (EXTRACT(DAY FROM "month") = 1),
  "agency" VARCHAR(16) NOT NULL CHECK ("agency" IN ('SSS', 'PHILHEALTH', 'PAGIBIG')),
  "basisId" TEXT NOT NULL REFERENCES "PayrollStatutoryBasis" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "snapshot" JSONB NOT NULL,
  UNIQUE ("employeeId", "month", "agency")
);
CREATE TABLE "PayrollStatutoryClaim" (
  "obligationId" TEXT NOT NULL REFERENCES "PayrollStatutoryObligation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "slot" INTEGER NOT NULL CHECK ("slot" IN (1, 2)),
  "componentId" TEXT NOT NULL REFERENCES "PayrollRunItemComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("obligationId", "slot")
);
CREATE INDEX "PayrollStatutoryClaim_componentId_idx" ON "PayrollStatutoryClaim" ("componentId");

CREATE FUNCTION protect_payroll_statutory_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Statutory contribution history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER statutory_basis_immutable BEFORE UPDATE OR DELETE ON "PayrollStatutoryBasis"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_statutory_history();
CREATE TRIGGER statutory_obligation_immutable BEFORE UPDATE OR DELETE ON "PayrollStatutoryObligation"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_statutory_history();
CREATE TRIGGER statutory_claim_immutable BEFORE UPDATE OR DELETE ON "PayrollStatutoryClaim"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_statutory_history();
