ALTER TABLE "PayrollStatutoryBasis"
  ADD COLUMN "hourlyCompensationId" VARCHAR(80),
  ADD COLUMN "hourlyBasisEvidence" VARCHAR(500),
  ADD CONSTRAINT "payroll_hourly_basis_evidence_pair" CHECK (
    ("hourlyCompensationId" IS NULL AND "hourlyBasisEvidence" IS NULL)
    OR ("hourlyCompensationId" IS NOT NULL AND "hourlyBasisEvidence" IS NOT NULL
      AND length(trim("hourlyCompensationId")) > 0 AND length(trim("hourlyBasisEvidence")) > 0)
  ),
  ADD CONSTRAINT "payroll_hourly_basis_compensation_fkey"
    FOREIGN KEY ("hourlyCompensationId") REFERENCES "EmployeeCompensation"(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
