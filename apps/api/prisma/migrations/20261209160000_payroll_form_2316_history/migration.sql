CREATE TABLE "PayrollForm2316Event" (
  "taxSnapshotId" TEXT NOT NULL REFERENCES "PayrollTaxSnapshot"(id) ON DELETE RESTRICT,
  stage TEXT NOT NULL CHECK (stage IN ('PREPARED', 'REVIEWED', 'ISSUED', 'DELIVERED')),
  "actorId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  "documentReference" TEXT NOT NULL CHECK (length(trim("documentReference")) BETWEEN 1 AND 250),
  evidence TEXT NOT NULL CHECK (length(trim(evidence)) BETWEEN 1 AND 1500),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY ("taxSnapshotId", stage)
);

CREATE TRIGGER payroll_form_2316_event_immutable BEFORE UPDATE OR DELETE ON "PayrollForm2316Event"
  FOR EACH ROW EXECUTE FUNCTION protect_payroll_final_pay_history();
