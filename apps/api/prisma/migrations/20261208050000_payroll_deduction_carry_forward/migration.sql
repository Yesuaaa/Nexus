CREATE TABLE "PayrollDeductionCarryForward" (
  "id" TEXT PRIMARY KEY,
  "sourceId" TEXT NOT NULL REFERENCES "PayrollDeductionInstallment" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "targetRunId" TEXT NOT NULL REFERENCES "PayrollRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" > 0),
  "requestedById" TEXT NOT NULL,
  "requestedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reason" VARCHAR(500) NOT NULL,
  "releasedAt" TIMESTAMPTZ(3)
);
CREATE UNIQUE INDEX "payroll_deduction_carry_forward_active_key"
  ON "PayrollDeductionCarryForward" ("sourceId", "targetRunId") WHERE "releasedAt" IS NULL;
CREATE INDEX "PayrollDeductionCarryForward_targetRunId_idx" ON "PayrollDeductionCarryForward" ("targetRunId");

ALTER TABLE "PayrollDeductionInstallment"
  ADD COLUMN "carryForwardId" TEXT UNIQUE REFERENCES "PayrollDeductionCarryForward" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION protect_payroll_deduction_carry_forward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD."releasedAt" IS NULL AND NEW."releasedAt" IS NOT NULL
      AND (to_jsonb(NEW) - 'releasedAt') = (to_jsonb(OLD) - 'releasedAt')
      AND NOT EXISTS (SELECT 1 FROM "PayrollDeductionInstallment" WHERE "carryForwardId" = OLD.id)
      AND EXISTS (SELECT 1 FROM "PayrollRun" WHERE id = OLD."targetRunId" AND status IN ('REJECTED', 'CALCULATED')) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Payroll deduction carry-forward history is immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER payroll_deduction_carry_forward_guard BEFORE UPDATE OR DELETE ON "PayrollDeductionCarryForward"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_deduction_carry_forward();
