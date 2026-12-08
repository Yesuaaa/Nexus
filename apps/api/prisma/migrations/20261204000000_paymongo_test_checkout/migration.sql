ALTER TABLE "WorkflowPayment"
  ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "paymongoCheckoutId" TEXT;

CREATE UNIQUE INDEX "WorkflowPayment_paymongoCheckoutId_key"
  ON "WorkflowPayment"("paymongoCheckoutId");
