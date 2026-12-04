-- Used method labels are immutable. NULL labels share the unspecified namespace.
-- Existing blank references carry no external identity. If existing nonblank
-- identities collide, index creation fails without changing payment history.
CREATE UNIQUE INDEX "InvoicePayment_offline_receipt_key"
ON "InvoicePayment" ((COALESCE("methodLabel", '')), (btrim("reference")))
WHERE NULLIF(btrim("reference"), '') IS NOT NULL;
