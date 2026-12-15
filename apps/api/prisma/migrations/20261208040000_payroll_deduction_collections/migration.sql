CREATE TYPE "PayrollDeductionEvidenceKind" AS ENUM ('COLLECTION', 'REMITTANCE');

CREATE TABLE "PayrollDeductionInstallment" (
  "id" TEXT PRIMARY KEY,
  "componentId" TEXT NOT NULL UNIQUE REFERENCES "PayrollRunItemComponent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "scheduled" DECIMAL(14, 2) NOT NULL CHECK ("scheduled" > 0),
  "approved" DECIMAL(14, 2) NOT NULL CHECK ("approved" >= 0 AND "approved" <= "scheduled")
);

CREATE TABLE "PayrollDeductionSlot" (
  "employeeId" TEXT NOT NULL REFERENCES "Employee" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "lineageId" UUID NOT NULL,
  "nominalMonth" DATE NOT NULL CHECK (EXTRACT(DAY FROM "nominalMonth") = 1),
  "slot" INTEGER NOT NULL CHECK ("slot" IN (1, 2)),
  "installmentId" TEXT NOT NULL REFERENCES "PayrollDeductionInstallment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("employeeId", "lineageId", "nominalMonth", "slot")
);
CREATE INDEX "PayrollDeductionSlot_installmentId_idx" ON "PayrollDeductionSlot" ("installmentId");

CREATE TABLE "PayrollDeductionEvidence" (
  "id" TEXT PRIMARY KEY,
  "installmentId" TEXT NOT NULL REFERENCES "PayrollDeductionInstallment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "settlementId" TEXT REFERENCES "PayrollVerifiedSettlement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" "PayrollDeductionEvidenceKind" NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL CHECK ("amount" > 0),
  "reference" VARCHAR(160) NOT NULL UNIQUE,
  "evidence" VARCHAR(2000) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "verifiedById" TEXT NOT NULL,
  "verifiedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paymentDate" DATE NOT NULL,
  "reversesId" TEXT UNIQUE REFERENCES "PayrollDeductionEvidence" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PayrollDeductionEvidence_installmentId_idx" ON "PayrollDeductionEvidence" ("installmentId");
CREATE INDEX "PayrollDeductionEvidence_settlementId_idx" ON "PayrollDeductionEvidence" ("settlementId");

CREATE FUNCTION reject_payroll_deduction_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payroll deduction history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_deduction_installment_immutable BEFORE UPDATE OR DELETE ON "PayrollDeductionInstallment"
  FOR EACH ROW EXECUTE FUNCTION reject_payroll_deduction_history_mutation();
CREATE TRIGGER payroll_deduction_slot_immutable BEFORE UPDATE OR DELETE ON "PayrollDeductionSlot"
  FOR EACH ROW EXECUTE FUNCTION reject_payroll_deduction_history_mutation();
CREATE TRIGGER payroll_deduction_evidence_immutable BEFORE UPDATE OR DELETE ON "PayrollDeductionEvidence"
  FOR EACH ROW EXECUTE FUNCTION reject_payroll_deduction_history_mutation();
