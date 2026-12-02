CREATE TABLE "InvoiceCheckout" (
    "id" TEXT PRIMARY KEY,
    "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "reference" TEXT NOT NULL UNIQUE,
    "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" > 0),
    "currency" VARCHAR(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'EXCEPTION')),
    "exception" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "InvoiceCheckout_invoiceId_createdAt_id_idx" ON "InvoiceCheckout"("invoiceId", "createdAt", "id");
CREATE INDEX "InvoiceCheckout_status_createdAt_id_idx" ON "InvoiceCheckout"("status", "createdAt", "id");
CREATE UNIQUE INDEX "InvoiceCheckout_one_pending" ON "InvoiceCheckout"("invoiceId") WHERE "status" = 'PENDING';
