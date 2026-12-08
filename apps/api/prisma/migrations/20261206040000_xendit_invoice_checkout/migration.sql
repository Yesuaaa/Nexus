ALTER TABLE "WorkflowPayment" DROP COLUMN "paymongoCheckoutId";

ALTER TABLE "InvoiceCheckout"
  ADD COLUMN "xenditSessionId" TEXT,
  ADD COLUMN "xenditPaymentId" TEXT,
  ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX "InvoiceCheckout_xenditSessionId_key" ON "InvoiceCheckout"("xenditSessionId");
CREATE UNIQUE INDEX "InvoiceCheckout_xenditPaymentId_key" ON "InvoiceCheckout"("xenditPaymentId");

ALTER TABLE "InvoicePayment"
  ADD COLUMN "xenditReference" TEXT,
  DROP CONSTRAINT "InvoicePayment_amount_positive";
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_amount_valid"
  CHECK ("amount" > 0 OR ("amount" < 0 AND left("xenditReference", 4) = 'rfd-' AND "xenditReference" IS NOT NULL));
CREATE UNIQUE INDEX "InvoicePayment_xenditReference_key" ON "InvoicePayment"("xenditReference");
