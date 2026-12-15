ALTER TABLE "PayrollDisbursementBatch" ADD COLUMN "submittedAt" TIMESTAMPTZ(3);
ALTER TABLE "PayrollXenditAttempt" ADD COLUMN "nextDispatchAt" TIMESTAMPTZ(3);
CREATE INDEX "payroll_xendit_dispatch_due" ON "PayrollXenditAttempt" ("nextDispatchAt", id)
  WHERE "providerId" IS NULL AND "nextDispatchAt" IS NOT NULL;
