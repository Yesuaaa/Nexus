ALTER TABLE "Expense" ADD COLUMN "projectId" TEXT;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Expense_projectId_expenseDate_idx" ON "Expense"("projectId", "expenseDate");

CREATE TABLE "ExpenseReceipt" (
  "expenseId" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  CONSTRAINT "ExpenseReceipt_expenseId_fkey" FOREIGN KEY ("expenseId")
    REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
