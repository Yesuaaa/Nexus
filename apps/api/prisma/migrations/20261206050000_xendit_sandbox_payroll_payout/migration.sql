CREATE TABLE "PayrollXenditPayout" (
  "id" UUID NOT NULL,
  "itemId" TEXT NOT NULL,
  "providerId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTING',
  "requestHash" TEXT NOT NULL,
  "providerUpdatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PayrollXenditPayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayrollXenditPayout_itemId_key" ON "PayrollXenditPayout"("itemId");
CREATE UNIQUE INDEX "PayrollXenditPayout_providerId_key" ON "PayrollXenditPayout"("providerId");
ALTER TABLE "PayrollXenditPayout" ADD CONSTRAINT "PayrollXenditPayout_itemId_fkey"
  FOREIGN KEY ("itemId") REFERENCES "PayrollDisbursementItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
