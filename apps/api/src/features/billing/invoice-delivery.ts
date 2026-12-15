import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { lockRows } from "../../shared/db/locks.js"
import { fail } from "../../shared/http-error.js"
import { paginate } from "../../shared/query/pagination.js"
import { isUuidV4 } from "../../shared/validation.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { billingSimulatorEnabled } from "./billing-simulator.js"
import { invoiceSummary } from "./billing-summary.js"
import {
  invoicePayableBalance,
  readBookingPayableBalances,
} from "./booking-collections.js"
import {
  hasInvoiceCurrencyHold,
  invoiceCurrencyHoldMessage,
} from "./invoice-currency.js"
import { withInvoice } from "./billing-writes.js"

const enabled = () => billingSimulatorEnabled("BILLING_LOCAL_DELIVERY")
const dayMs = 86_400_000

export async function invoiceDeliveryHistory(invoiceId: string, page: number) {
  const db = getPrisma()!
  const invoice = await db.invoice.findFirst({
    where: { id: invoiceId, status: "ISSUED" },
    select: { client: { select: { email: true } } },
  })
  if (!invoice) fail(404, "Issued invoice not found")
  const where = { invoiceId }
  const result = await paginate(page, {
    rows: (tx, window) =>
      tx.invoiceDelivery.findMany({
        ...window,
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          kind: true,
          recipient: true,
          createdAt: true,
          outcome: true,
          failure: true,
        },
      }),
    count: (tx) => tx.invoiceDelivery.count({ where }),
  })
  return { ...result, enabled: enabled(), recipient: invoice.client.email }
}

async function capture(
  invoiceId: string,
  key: string,
  source:
    { actorId: string; recipient: string } | { offset: number; today: Date },
) {
  return withInvoice(invoiceId, async (tx, invoice) => {
    const reminder = "offset" in source
    if (invoice.status !== "ISSUED") {
      if (reminder) return null
      fail(409, "Only issued invoices can be sent")
    }
    if (await hasInvoiceCurrencyHold(tx, invoice)) {
      if (reminder) return null
      fail(409, invoiceCurrencyHoldMessage)
    }
    const { outstanding } = invoiceSummary(invoice)
    const balances = await readBookingPayableBalances(tx, [invoice.requestId])
    const payable = invoicePayableBalance(
      outstanding,
      balances.get(invoice.requestId),
      false,
    )
    if (reminder) {
      await lockRows(tx, "BillingConfiguration", "global", "share")
      const configuration = await tx.billingConfiguration.findUniqueOrThrow({
        where: { id: "global" },
      })
      if (
        configuration.reminderOffset !== source.offset ||
        Number(payable) <= 0 ||
        invoice.dueDate.getTime() + source.offset * dayMs >
          source.today.getTime()
      )
        return null
    }

    const existing = await tx.invoiceDelivery.findUnique({
      where: { invoiceId_key: { invoiceId, key } },
    })
    if (existing) return existing
    const { email } = await tx.user.findUniqueOrThrow({
      where: { id: invoice.clientId },
      select: { email: true },
    })
    if (!reminder && source.recipient !== email)
      fail(409, "The recipient changed. Refresh before sending.")
    const failure = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? null
      : "Client email is invalid"
    const subject =
      (reminder ? "Payment reminder for " : "Invoice ") + invoice.invoiceNumber
    const body = [
      subject,
      "Amount due: " + invoice.currency + " " + payable,
      "Due date: " + invoice.dueDate.toISOString().slice(0, 10),
      "View your invoice after signing in: /billing-logs",
    ].join("\n")
    const delivery = await tx.invoiceDelivery.create({
      data: {
        invoiceId,
        key,
        recipient: email,
        subject,
        body,
        failure,
        kind: reminder ? "REMINDER" : "INVOICE",
        outcome: failure ? "FAILED" : "SIMULATED",
      },
    })
    await writeServiceLog(
      tx,
      "INVOICE_DELIVERY_CAPTURED",
      invoiceId,
      invoice.requestId,
      reminder ? undefined : source.actorId,
      undefined,
      {
        targetLabel: invoice.invoiceNumber,
        changes: [
          { field: "Delivery outcome", before: null, after: delivery.outcome },
        ],
      },
    )
    return delivery
  })
}

export function sendInvoiceLocally(
  invoiceId: string,
  actorId: string,
  key: unknown,
  recipient: unknown,
) {
  if (!enabled()) fail(403, "Local invoice delivery is disabled")
  if (!isUuidV4(key) || typeof recipient !== "string" || recipient.length > 320)
    fail(400, "Invalid invoice delivery request")
  return capture(invoiceId, "manual:" + key, { actorId, recipient })
}

export async function captureDueInvoiceReminders(now = new Date()) {
  if (!enabled()) return
  const db = getPrisma()!
  const config = await db.billingConfiguration.findUniqueOrThrow({
    where: { id: "global" },
  })
  const offset = config.reminderOffset
  if (offset === null) return
  const today = manilaCalendarDay(now)
  const dueDate = new Date(today.getTime() - offset * dayMs)
  const key = "reminder:" + offset
  let after: string | undefined
  for (;;) {
    const invoices: { id: string }[] = await db.invoice.findMany({
      where: {
        status: "ISSUED",
        dueDate: { lte: dueDate },
        id: { gt: after },
        deliveries: { none: { key } },
      },
      select: { id: true },
      orderBy: { id: "asc" },
      take: 100,
    })
    for (const invoice of invoices)
      await capture(invoice.id, key, { offset, today })
    if (invoices.length < 100) return
    after = invoices.at(-1)?.id
  }
}
