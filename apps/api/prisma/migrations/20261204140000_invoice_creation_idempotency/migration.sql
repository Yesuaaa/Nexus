ALTER TABLE "ExpenseCreationReceipt"
    ADD COLUMN "operation" TEXT NOT NULL DEFAULT 'EXPENSE',
    ADD COLUMN "invoiceId" TEXT,
    ADD CONSTRAINT "ExpenseCreationReceipt_operation_check" CHECK (
        ("operation" = 'EXPENSE' AND "invoiceId" IS NULL)
        OR ("operation" = 'INVOICE' AND "expenseId" IS NULL)
    ),
    ADD CONSTRAINT "ExpenseCreationReceipt_invoiceId_fkey"
        FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "ExpenseCreationReceipt_invoiceId_key" ON "ExpenseCreationReceipt"("invoiceId");
