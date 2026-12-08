ALTER TABLE "WorkflowPayment" ADD COLUMN "xenditCheckoutId" TEXT;

CREATE UNIQUE INDEX "WorkflowPayment_xenditCheckoutId_key"
  ON "WorkflowPayment"("xenditCheckoutId");
