-- Used method labels are immutable. NULL labels share the unspecified namespace.
-- Blank legacy references have no external identity. Pre-existing nonblank
-- collisions stop deployment without changing payment history.
CREATE UNIQUE INDEX "InvoicePayment_offline_receipt_key"
ON "InvoicePayment" ((COALESCE("methodLabel", '')), (btrim("reference")))
WHERE NULLIF(btrim("reference"), '') IS NOT NULL;
