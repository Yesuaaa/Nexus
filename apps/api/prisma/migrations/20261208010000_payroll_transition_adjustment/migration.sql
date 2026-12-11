ALTER TABLE "PayrollPeriod" ADD COLUMN "isTransitionAdjustment" BOOLEAN NOT NULL DEFAULT false;
DROP INDEX "payroll_period_configuration_boundary_uq";
CREATE UNIQUE INDEX "payroll_period_configuration_boundary_uq"
  ON "PayrollPeriod"("configurationId", "startDate", "endDate", "isTransitionAdjustment");
ALTER TABLE "PayrollRun" ADD COLUMN "transitionTargetRunId" TEXT;
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_transitionTargetRunId_fkey"
  FOREIGN KEY ("transitionTargetRunId") REFERENCES "PayrollRun"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollRun" ADD CONSTRAINT "payroll_transition_target_not_self"
  CHECK ("transitionTargetRunId" IS NULL OR "transitionTargetRunId" <> "id");
CREATE UNIQUE INDEX "PayrollRun_transitionTargetRunId_key" ON "PayrollRun"("transitionTargetRunId");
