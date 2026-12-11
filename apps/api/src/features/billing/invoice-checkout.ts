import { randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { paginate } from "../../shared/query/pagination.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { invoiceSummary } from "./billing-summary.js"
import { bookingClosedForBilling } from "./booking-collections.js"
import { hasInvoiceCurrencyHold } from "./invoice-currency.js"
import { withInvoice } from "./billing-writes.js"
import { billingSimulatorEnabled } from "./billing-simulator.js"

export function invoiceSimulatorEnabled() {
  return billingSimulatorEnabled("BILLING_LOCAL_SIMULATOR")
}
function displayCheckout<
  T extends { status: string; expiresAt: Date; xenditSessionId: string | null },
>(attempt: T) {
  return {
    ...attempt,
    status:
      !attempt.xenditSessionId &&
      attempt.status === "PENDING" &&
      attempt.expiresAt <= new Date()
        ? "EXPIRED"
        : attempt.status,
  }
}

export async function actOnInvoiceCheckout(
  invoiceId: string,
  clientId: string,
  action: "start" | "succeed" | "fail",
  reference?: string,
) {
  if (!invoiceSimulatorEnabled())
    fail(403, "Local invoice checkout is disabled")
  return withInvoice(invoiceId, async (tx, invoice) => {
    const request = await tx.serviceRequest.findUnique({
      where: { id: invoice.requestId },
      select: { clientId: true, status: true },
    })
    if (invoice.clientId !== clientId || request?.clientId !== clientId)
      fail(404, "Issued invoice not found")

    const now = new Date()
    const outstanding = new Prisma.Decimal(invoiceSummary(invoice).outstanding)
    const eligible =
      invoice.currency === "PHP" &&
      invoice.status === "ISSUED" &&
      !bookingClosedForBilling(request.status) &&
      outstanding.gt(0) &&
      !(await hasInvoiceCurrencyHold(tx, invoice))
    if (action === "start") {
      if (!eligible) fail(409, "Invoice has no payable balance")
      const pending = await tx.invoiceCheckout.findFirst({
        where: { invoiceId, status: "PENDING", xenditSessionId: null },
      })
      if (
        pending &&
        pending.expiresAt > now &&
        pending.amount.eq(outstanding) &&
        pending.currency === invoice.currency
      )
        return pending
      if (pending)
        await tx.invoiceCheckout.update({
          where: { id: pending.id },
          data: { status: "EXPIRED" },
        })
      const attempt = await tx.invoiceCheckout.create({
        data: {
          invoiceId,
          reference: "INVOICE-SIM-" + randomUUID(),
          amount: outstanding,
          currency: invoice.currency,
          expiresAt: new Date(now.getTime() + 30 * 60_000),
        },
      })
      await writeServiceLog(
        tx,
        "INVOICE_CHECKOUT_STARTED",
        invoiceId,
        invoice.requestId,
        clientId,
      )
      return attempt
    }

    if (!reference) fail(400, "Checkout reference is required")
    const attempt = await tx.invoiceCheckout.findUnique({
      where: { reference },
    })
    if (!attempt || attempt.invoiceId !== invoiceId || attempt.xenditSessionId)
      fail(404, "Checkout not found")
    if (attempt.status !== "PENDING") return attempt
    const expired = attempt.expiresAt <= now
    const mismatch =
      !eligible ||
      !attempt.amount.eq(outstanding) ||
      attempt.currency !== invoice.currency
    const exception =
      !expired && action === "succeed" && mismatch
        ? "Invoice is no longer payable for the checkout amount or currency"
        : null
    const status = expired
      ? "EXPIRED"
      : exception
        ? "EXCEPTION"
        : action === "succeed"
          ? "SUCCEEDED"
          : "FAILED"
    const updated = await tx.invoiceCheckout.update({
      where: { id: attempt.id },
      data: { status, exception },
    })
    await writeServiceLog(
      tx,
      "INVOICE_CHECKOUT_FINISHED",
      invoiceId,
      invoice.requestId,
      clientId,
      undefined,
      {
        changes: [
          {
            field: "Sandbox checkout status",
            before: "PENDING",
            after: status,
          },
        ],
      },
    )
    return updated
  })
}

export async function clientInvoiceCheckouts(invoiceId: string) {
  return (
    await getPrisma()!.invoiceCheckout.findMany({
      where: { invoiceId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    })
  ).map((entry) => {
    const { reference, amount, exception, status, isTest } =
      displayCheckout(entry)
    return {
      reference,
      amount,
      exception,
      status,
      isTest,
      hosted: Boolean(entry.xenditSessionId),
    }
  })
}

export async function listInvoiceCheckouts(page: number, exceptions: boolean) {
  const where = exceptions ? { status: "EXCEPTION" } : {}
  const result = await paginate(page, {
    rows: (db, window) =>
      db.invoiceCheckout.findMany({
        ...window,
        where,
        include: { invoice: { select: { invoiceNumber: true } } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    count: (db) => db.invoiceCheckout.count({ where }),
  })
  return { ...result, rows: result.rows.map(displayCheckout) }
}
