-- Held Xendit invoice captures (InvoiceCheckout status EXCEPTION).
--
-- * Refunds received while a live capture is held are recorded per checkout
--   (InvoiceCheckoutRefund), never as negative InvoicePayment rows, because the
--   held capture was never posted to the invoice. A full refund makes the
--   checkout REFUNDED. Applying a held capture posts the unrefunded remainder
--   as one invoice payment and makes the checkout SUCCEEDED.
-- * capturedAt keeps the Xendit capture time, the payment date of an applied
--   capture.
--
-- Widens the status check and adds a nullable column and a table; no existing
-- row is changed. Fails without changes if the status check is not the one
-- created by 20261202120000_invoice_sandbox_checkout.
DO $invoice_checkout_refunds$
DECLARE
    previous_lock_timeout text := current_setting('lock_timeout');
BEGIN
    PERFORM set_config('lock_timeout', '5s', true);
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public."InvoiceCheckout"'::regclass
          AND conname = 'InvoiceCheckout_status_check'
          AND contype = 'c'
    ) THEN
        RAISE EXCEPTION 'Constraint "InvoiceCheckout_status_check" on "InvoiceCheckout" is missing'
            USING HINT = 'Inspect the InvoiceCheckout status constraint before retrying this migration.';
    END IF;

    ALTER TABLE public."InvoiceCheckout"
        DROP CONSTRAINT "InvoiceCheckout_status_check",
        ADD CONSTRAINT "InvoiceCheckout_status_check"
            CHECK ("status" IN ('PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED', 'EXCEPTION', 'REFUNDED')),
        ADD COLUMN "capturedAt" TIMESTAMP(3);

    CREATE TABLE public."InvoiceCheckoutRefund" (
        "id" TEXT NOT NULL,
        "checkoutId" TEXT NOT NULL,
        "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" > 0),
        "refundedAt" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "InvoiceCheckoutRefund_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "InvoiceCheckoutRefund_checkoutId_fkey" FOREIGN KEY ("checkoutId")
            REFERENCES public."InvoiceCheckout"("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );

    CREATE INDEX "InvoiceCheckoutRefund_checkoutId_idx"
        ON public."InvoiceCheckoutRefund"("checkoutId");

    ALTER TABLE public."InvoiceCheckoutRefund" ENABLE ROW LEVEL SECURITY;

    PERFORM set_config('lock_timeout', previous_lock_timeout, true);
END;
$invoice_checkout_refunds$;
