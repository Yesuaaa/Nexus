-- Existing invoices retain their original totals and snapshots.
ALTER TABLE "Invoice" ADD COLUMN "itemization" JSONB;
