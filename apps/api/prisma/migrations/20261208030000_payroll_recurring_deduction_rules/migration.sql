ALTER TABLE "CompensationComponent"
  ADD COLUMN "deductionRule" JSONB,
  ADD COLUMN "deductionLineageId" UUID,
  ADD CONSTRAINT "deduction_rule_complete" CHECK (
    ("deductionRule" IS NULL AND "deductionLineageId" IS NULL)
    OR (
      "type" = 'RECURRING_DEDUCTION'
      AND "deductionRule" IS NOT NULL
      AND jsonb_typeof("deductionRule") = 'object'
      AND "deductionLineageId" IS NOT NULL
    )
  );
CREATE UNIQUE INDEX "CompensationComponent_compensationId_deductionLineageId_key"
  ON "CompensationComponent" ("compensationId", "deductionLineageId");
