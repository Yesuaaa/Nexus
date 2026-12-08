CREATE TABLE "ExpenseCreationReceipt" (
  "actorId" TEXT NOT NULL,
  "key" UUID NOT NULL,
  "payloadHash" VARCHAR(64) NOT NULL,
  "expenseId" TEXT,
  CONSTRAINT "ExpenseCreationReceipt_pkey" PRIMARY KEY ("actorId", "key")
);
