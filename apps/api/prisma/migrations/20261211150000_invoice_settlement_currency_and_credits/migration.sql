BEGIN;
SET LOCAL lock_timeout = '5s';

-- Existing rows satisfy the wider constraints under the previous checks.
ALTER TABLE public."Invoice"
  DROP CONSTRAINT "Invoice_currency_php",
  ADD CONSTRAINT "Invoice_currency_code" CHECK ("currency" ~ '^[A-Z]{3}$') NOT VALID;

ALTER TABLE public."InvoicePayment"
  DROP CONSTRAINT "InvoicePayment_amount_valid",
  ADD CONSTRAINT "InvoicePayment_amount_or_credit_reversal_valid" CHECK (
    "amount" > 0 OR (
      "amount" < 0 AND "xenditReference" IS NOT NULL AND (
        left("xenditReference", 4) = 'rfd-'
        OR "xenditReference" ~ '^commencement-credit:[^:]+:[^:]+:refund:[^:]+$'
      )
    )
  ) NOT VALID;

COMMIT;
