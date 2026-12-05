ALTER TABLE "Invoice" ADD COLUMN "recurringTerms" VARCHAR(2000);
CREATE TABLE "RecurringInvoiceSchedule" (
    "id" TEXT PRIMARY KEY,
    "requestId" TEXT NOT NULL REFERENCES "ServiceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "clientId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "createdById" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "description" TEXT NOT NULL,
    "template" JSONB NOT NULL,
    "paymentTerms" VARCHAR(2000) NOT NULL,
    "dueDays" INTEGER NOT NULL CHECK ("dueDays" BETWEEN 0 AND 365),
    "billingDay" INTEGER NOT NULL CHECK ("billingDay" BETWEEN 1 AND 31),
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "nextDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE','PAUSED','ENDED')),
    "lastError" TEXT,
    "version" INTEGER DEFAULT 0 NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CHECK ("endDate" IS NULL OR "endDate" >= "startDate")
);
CREATE INDEX "RecurringInvoiceSchedule_status_nextDate_id_idx" ON "RecurringInvoiceSchedule"("status", "nextDate", "id");
CREATE TABLE "RecurringInvoiceCycle" (
    "id" TEXT PRIMARY KEY,
    "scheduleId" TEXT NOT NULL REFERENCES "RecurringInvoiceSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "month" VARCHAR(7) NOT NULL,
    "billingDate" TIMESTAMP(3) NOT NULL,
    "invoiceId" TEXT NOT NULL UNIQUE REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    UNIQUE ("scheduleId", "month")
);
