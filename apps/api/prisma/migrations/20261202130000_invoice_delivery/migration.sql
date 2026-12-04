ALTER TABLE "BillingConfiguration" ADD COLUMN "reminderOffset" INTEGER
    CHECK ("reminderOffset" BETWEEN -90 AND 90);

CREATE TABLE "InvoiceDelivery" (
    "id" TEXT PRIMARY KEY,
    "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('INVOICE', 'REMINDER')),
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "outcome" TEXT NOT NULL CHECK ("outcome" IN ('SIMULATED', 'FAILED')),
    "failure" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "InvoiceDelivery_invoiceId_key_key" ON "InvoiceDelivery"("invoiceId", "key");
CREATE INDEX "InvoiceDelivery_invoiceId_createdAt_id_idx" ON "InvoiceDelivery"("invoiceId", "createdAt", "id");
