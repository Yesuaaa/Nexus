CREATE TYPE "AllowanceAmountBasis" AS ENUM ('MONTHLY', 'PER_CUTOFF');
CREATE TYPE "AllowanceCutoffAllocation" AS ENUM ('BOTH_CUTOFFS', 'FIRST_CUTOFF_ONLY', 'SECOND_CUTOFF_ONLY');
CREATE TYPE "AllowanceProration" AS ENUM ('PRORATABLE', 'NON_PRORATABLE');
ALTER TABLE "CompensationComponent"
  ADD COLUMN "allowanceBasis" "AllowanceAmountBasis",
  ADD COLUMN "allowanceAllocation" "AllowanceCutoffAllocation",
  ADD COLUMN "allowanceProration" "AllowanceProration",
  ADD COLUMN "allowanceLineageId" UUID,
  ADD CONSTRAINT "allowance_rule_complete" CHECK (
    num_nonnulls("allowanceBasis", "allowanceAllocation", "allowanceProration", "allowanceLineageId") = 0
    OR ("type" = 'ALLOWANCE' AND num_nonnulls("allowanceBasis", "allowanceAllocation", "allowanceProration", "allowanceLineageId") = 4)
  );
CREATE UNIQUE INDEX "CompensationComponent_compensationId_allowanceLineageId_key"
  ON "CompensationComponent" ("compensationId", "allowanceLineageId");
CREATE TABLE "PayrollAllowanceClaim" (
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "lineageId" UUID NOT NULL,
  "nominalMonth" DATE NOT NULL,
  "slot" INTEGER NOT NULL CHECK ("slot" IN (1, 2)),
  "calculationId" TEXT NOT NULL REFERENCES "PayrollRunCalculation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "entitlementDate" DATE NOT NULL,
  PRIMARY KEY ("employeeId", "lineageId", "nominalMonth", "slot"),
  CHECK (date_trunc('month', "entitlementDate"::timestamp)::date = "nominalMonth")
);
CREATE INDEX "PayrollAllowanceClaim_calculationId_idx" ON "PayrollAllowanceClaim" ("calculationId");
CREATE FUNCTION reject_payroll_allowance_claim_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Approved allowance claims are immutable';
END;
$$;
CREATE TRIGGER payroll_allowance_claim_immutable BEFORE UPDATE OR DELETE ON "PayrollAllowanceClaim"
  FOR EACH ROW EXECUTE FUNCTION reject_payroll_allowance_claim_mutation();
