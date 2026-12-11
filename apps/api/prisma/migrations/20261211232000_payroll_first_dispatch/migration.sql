ALTER TABLE "PayrollXenditAttempt" ADD COLUMN "firstDispatchAt" TIMESTAMPTZ(3);

-- Older queued attempts cannot prove that a provider request never started.
UPDATE "PayrollXenditAttempt" SET "firstDispatchAt" = "createdAt"
WHERE "nextDispatchAt" IS NOT NULL OR "claimToken" IS NOT NULL;
