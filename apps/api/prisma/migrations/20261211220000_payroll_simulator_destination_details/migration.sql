ALTER TABLE "PayrollSandboxDestination"
  ADD COLUMN "institutionName" TEXT,
  ADD COLUMN "holderName" TEXT,
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'PHP';
