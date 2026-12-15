import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { invoiceSummary } from "./billing-summary.js"
import {
  hasInvoiceCurrencyHold,
  invoiceCurrencyHoldMessage,
} from "./invoice-currency.js"
import { paymentDate, withInvoice } from "./billing-writes.js"

const select = { expectedCollectionDate: true, version: true } as const
function scheduleView(
  schedule: { expectedCollectionDate: Date | null; version: number } | null,
) {
  return {
    expectedCollectionDate:
      schedule?.expectedCollectionDate?.toISOString().slice(0, 10) ?? null,
    version: schedule?.version ?? 0,
  }
}

export async function readInvoiceCollectionSchedule(id: string) {
  if (!isRecordId(id)) fail(400, "Invalid invoice reference")
  const invoice = await getPrisma()!.invoice.findUnique({
    where: { id },
    select: { collectionSchedule: { select } },
  })
  if (!invoice) fail(404, "Invoice not found")
  return scheduleView(invoice.collectionSchedule)
}

export async function updateInvoiceCollectionSchedule(
  id: string,
  actorId: string,
  input: { expectedCollectionDate?: unknown; version?: unknown } | undefined,
) {
  const version = input?.version
  if (
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 0 ||
    version >= 2147483647
  )
    fail(400, "Invalid collection schedule version")
  const date =
    input?.expectedCollectionDate === null
      ? null
      : paymentDate(input?.expectedCollectionDate, "expected collection date")

  return withInvoice(id, async (tx, invoice) => {
    if (date && (await hasInvoiceCurrencyHold(tx, invoice)))
      fail(409, invoiceCurrencyHoldMessage)
    if (
      invoice.status !== "ISSUED" ||
      invoice.currency !== "PHP" ||
      invoiceSummary(invoice).displayStatus === "PAID"
    )
      fail(
        409,
        "Only issued PHP invoices with an outstanding balance can be scheduled",
      )
    const current = scheduleView(
      await tx.invoiceCollectionSchedule.findUnique({
        where: { invoiceId: id },
        select,
      }),
    )
    if (current.version !== version)
      fail(409, "Collection schedule changed. Refresh and try again.")
    const next = date?.toISOString().slice(0, 10) ?? null
    if (current.expectedCollectionDate === next) return current
    if (date && date < manilaCalendarDay())
      fail(400, "Expected collection date cannot be in the past")
    const schedule = await tx.invoiceCollectionSchedule.upsert({
      where: { invoiceId: id },
      create: {
        invoiceId: id,
        expectedCollectionDate: date,
        updatedById: actorId,
      },
      update: {
        expectedCollectionDate: date,
        updatedById: actorId,
        version: { increment: 1 },
      },
      select,
    })
    await writeServiceLog(
      tx,
      "INVOICE_COLLECTION_SCHEDULE_CHANGED",
      id,
      invoice.requestId,
      actorId,
      undefined,
      {
        targetLabel: invoice.invoiceNumber,
        changes: [
          {
            field: "Expected collection date",
            before: current.expectedCollectionDate,
            after: next,
          },
        ],
      },
    )
    return scheduleView(schedule)
  })
}
