ALTER TABLE "ConversationMeeting" ADD COLUMN "invitationHash" VARCHAR(64);

ALTER TABLE "WorkflowPayment"
ADD COLUMN "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "WorkflowPayment" ADD CONSTRAINT "WorkflowPayment_refund_amount_check"
CHECK ("refundedAmount" >= 0 AND "refundedAmount" <= "amount");

CREATE TABLE "WorkflowPaymentRefund" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" > 0),
  "refundedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowPaymentRefund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkflowPaymentRefund_paymentId_fkey" FOREIGN KEY ("paymentId")
    REFERENCES "WorkflowPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "WorkflowPaymentRefund_paymentId_idx"
ON "WorkflowPaymentRefund"("paymentId");
CREATE INDEX "WorkflowPaymentRefund_refundedAt_idx"
ON "WorkflowPaymentRefund"("refundedAt");

ALTER TABLE "WorkflowPaymentRefund" ENABLE ROW LEVEL SECURITY;
