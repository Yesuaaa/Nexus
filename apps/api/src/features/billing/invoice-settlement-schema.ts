import type { Prisma } from "../../generated/prisma/client.js"

export const invoiceSettlementMigration =
  "20261211150000_invoice_settlement_currency_and_credits"

export const invoiceCurrencyConstraint = "Invoice_currency_code"
export const invoiceCreditConstraint =
  "InvoicePayment_amount_or_credit_reversal_valid"

export function invoiceSettlementSchemaAvailable(db: Prisma.TransactionClient) {
  return db.$queryRaw<{ available: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public."Invoice"'::regclass AND conname = ${invoiceCurrencyConstraint}
    ) AND EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid = 'public."InvoicePayment"'::regclass AND conname = ${invoiceCreditConstraint}
    ) AS available
  `.then(([row]) => row.available)
}
