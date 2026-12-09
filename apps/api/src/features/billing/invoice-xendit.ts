import { randomUUID } from "node:crypto"
import { Prisma, type InvoiceCheckout } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import {
  capturedXenditPayment,
  getXenditRefund,
  requireXenditCardAmount,
  xenditConfig,
  xenditHostedUrl,
  xenditSession,
} from "../request-workflow/xendit-client.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { invoiceSummary } from "./billing-summary.js"
import {
  requireInvoiceCollectionCapacity,
  requireNoLiveInvoiceCheckout,
  unbillableRequestStatuses,
  withInvoice,
} from "./billing-writes.js"

type Config = NonNullable<ReturnType<typeof xenditConfig>>
type Session = Awaited<ReturnType<typeof xenditSession>>

export type CheckoutReturnTarget = "web" | "mobile"

export function invoiceXenditReturn(
  invoiceId: string,
  target: CheckoutReturnTarget = "web",
) {
  const config = xenditConfig()
  if (!config) fail(403, "Xendit checkout is disabled")
  if (target === "mobile") {
    const destination = new URL("/payments/mobile-return", config.webOrigin)
    destination.searchParams.set("kind", "invoice")
    destination.searchParams.set("invoice", invoiceId)
    return destination.href
  }
  const destination = new URL("/billing-logs", config.webOrigin)
  destination.searchParams.set("invoice", invoiceId)
  return destination.href
}

function requireMatchingSession(
  session: Session,
  attempt: Pick<InvoiceCheckout, "reference" | "currency" | "amount">,
) {
  if (
    session.reference_id !== attempt.reference ||
    session.currency !== attempt.currency ||
    session.amount !== attempt.amount.toNumber()
  )
    fail(502, "Xendit returned a different invoice checkout")
}

async function reconcile(
  tx: Prisma.TransactionClient,
  invoice: { id: string; requestId: string; clientId: string },
  attempt: InvoiceCheckout,
  outstanding: Prisma.Decimal,
  config: Config,
) {
  const session = await xenditSession(config.apiKey, attempt.xenditSessionId!)
  requireMatchingSession(session, attempt)
  if (session.status === "ACTIVE")
    return {
      status: "checkout" as const,
      checkoutUrl: xenditHostedUrl(session.payment_link_url, config.isTest),
    }
  if (session.status === "EXPIRED" || session.status === "CANCELED") {
    await tx.invoiceCheckout.update({
      where: { id: attempt.id },
      data: { status: "EXPIRED" },
    })
    return { status: "expired" as const }
  }
  if (session.status !== "COMPLETED")
    fail(502, "Unknown Xendit checkout status")
  const paid = await capturedXenditPayment(config.apiKey, session)
  if (!paid) return { status: "confirming" as const }
  if (!paid.capturedAt || !Number.isFinite(paid.capturedAt.getTime()))
    fail(502, "Xendit returned an invalid invoice capture date")
  const expected = attempt.amount.toNumber()
  if (
    paid.currency !== attempt.currency ||
    paid.country !== "PH" ||
    paid.captureMethod !== "AUTOMATIC" ||
    paid.requestedAmount !== expected ||
    paid.capturedAmount !== expected
  )
    fail(502, "Xendit capture does not match the checkout amount or currency")
  const exception =
    !attempt.isTest && !outstanding.eq(attempt.amount)
      ? "The captured payment no longer matches the invoice balance"
      : null
  await tx.invoiceCheckout.update({
    where: { id: attempt.id },
    data: {
      status: exception ? "EXCEPTION" : "SUCCEEDED",
      xenditPaymentId: paid.id,
      exception,
    },
  })
  if (!attempt.isTest && !exception) {
    await tx.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: attempt.amount,
        paidAt: manilaCalendarDay(paid.capturedAt),
        reference: paid.id,
        xenditReference: paid.id,
        methodLabel: "Xendit",
        createdById: invoice.clientId,
        idempotencyKey: randomUUID(),
      },
    })
    await writeServiceLog(
      tx,
      "INVOICE_PAYMENT_RECORDED",
      invoice.id,
      invoice.requestId,
    )
  }
  await writeServiceLog(
    tx,
    "INVOICE_CHECKOUT_FINISHED",
    invoice.id,
    invoice.requestId,
  )
  return { status: exception ? ("review" as const) : ("verified" as const) }
}

export async function actOnXenditInvoice(
  invoiceId: string,
  clientId: string,
  action: "start" | "check",
  config: Config,
  returnTarget: CheckoutReturnTarget = "web",
) {
  return withInvoice(
    invoiceId,
    async (tx, invoice) => {
      const request = await tx.serviceRequest.findUniqueOrThrow({
        where: { id: invoice.requestId },
        select: { clientId: true, status: true },
      })
      if (
        invoice.clientId !== clientId ||
        request.clientId !== clientId ||
        invoice.status !== "ISSUED"
      )
        fail(404, "Issued invoice not found")
      const outstanding = new Prisma.Decimal(
        invoiceSummary(invoice).outstanding,
      )
      const current = await tx.invoiceCheckout.findFirst({
        where: {
          invoiceId,
          isTest: config.isTest,
          xenditSessionId: { not: null },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
      if (current?.status === "PENDING") {
        const result = await reconcile(
          tx,
          invoice,
          current,
          outstanding,
          config,
        )
        if (result.status !== "expired" || action === "check") return result
      }
      if (action === "check")
        return {
          status:
            current?.status === "SUCCEEDED"
              ? ("verified" as const)
              : current?.status === "EXCEPTION"
                ? ("review" as const)
                : ("expired" as const),
        }
      if (
        outstanding.lte(0) ||
        invoice.currency !== "PHP" ||
        unbillableRequestStatuses.some((status) => status === request.status)
      )
        fail(409, "Invoice has no payable balance")
      if (current?.status === "SUCCEEDED" && config.isTest)
        return { status: "verified" as const }
      await requireNoLiveInvoiceCheckout(tx, { invoiceId })
      requireXenditCardAmount(outstanding.toNumber(), 409)
      if (!config.isTest)
        await requireInvoiceCollectionCapacity(tx, invoice, outstanding)
      const reference = `INVOICE-${randomUUID()}`
      const returnUrl = new URL(
        `/api/webhooks/xendit/invoice-return/${invoiceId}`,
        config.publicApiOrigin,
      )
      if (returnTarget === "mobile") {
        returnUrl.searchParams.set("target", "mobile")
      }
      const attempt = {
        reference,
        amount: outstanding,
        currency: invoice.currency,
      }
      const expiry = new Date(Date.now() + 30 * 60_000)
      const session = await xenditSession(config.apiKey, undefined, {
        reference_id: reference,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        capture_method: "AUTOMATIC",
        allow_save_payment_method: "DISABLED",
        allowed_payment_channels: ["CARDS"],
        country: "PH",
        currency: attempt.currency,
        amount: attempt.amount.toNumber(),
        expires_at: expiry.toISOString(),
        description: "Invoice payment",
        success_return_url: returnUrl.href,
        cancel_return_url: returnUrl.href,
      })
      requireMatchingSession(session, attempt)
      if (session.status !== "ACTIVE")
        fail(502, "Xendit did not return an active checkout")
      const checkoutUrl = xenditHostedUrl(
        session.payment_link_url,
        config.isTest,
      )
      await tx.invoiceCheckout.create({
        data: {
          ...attempt,
          invoiceId,
          expiresAt: expiry,
          xenditSessionId: session.id,
          isTest: config.isTest,
        },
      })
      await writeServiceLog(
        tx,
        "INVOICE_CHECKOUT_STARTED",
        invoiceId,
        invoice.requestId,
        clientId,
      )
      return { status: "checkout" as const, checkoutUrl }
    },
    undefined,
    20_000,
  )
}

export async function reconcileXenditInvoiceSession(
  sessionId: string,
  config: Config,
) {
  const db = getPrisma()!
  const matched = await db.invoiceCheckout.findUnique({
    where: { xenditSessionId: sessionId },
  })
  if (!matched) return false
  if (matched.isTest !== config.isTest || matched.status !== "PENDING")
    return true
  await withInvoice(
    matched.invoiceId,
    async (tx, invoice) => {
      const attempt = await tx.invoiceCheckout.findUniqueOrThrow({
        where: { id: matched.id },
      })
      if (attempt.status !== "PENDING") return
      const outstanding = new Prisma.Decimal(
        invoiceSummary(invoice).outstanding,
      )
      const result = await reconcile(tx, invoice, attempt, outstanding, config)
      if (result.status === "confirming" || result.status === "checkout")
        fail(503, "Xendit checkout confirmation is still pending")
    },
    undefined,
    20_000,
  )
  return true
}

export async function reconcileXenditInvoiceRefund(
  refundId: string,
  paymentId: string,
  config: Config,
) {
  const matched = await getPrisma()!.invoiceCheckout.findUnique({
    where: { xenditPaymentId: paymentId },
  })
  if (!matched) return false
  if (matched.isTest !== config.isTest || matched.isTest) return true
  await withInvoice(
    matched.invoiceId,
    async (tx, invoice) => {
      if (invoice.payments.some((entry) => entry.xenditReference === refundId))
        return
      const refund = await getXenditRefund(config.apiKey, refundId, paymentId)
      const value = new Prisma.Decimal(refund.amount)
      if (
        refund.currency !== matched.currency ||
        value.lte(0) ||
        value.decimalPlaces() > 2
      )
        fail(409, "The refund does not match the captured invoice payment")
      const reference = `${paymentId}/${refundId}`
      const reversed = invoice.payments
        .filter(
          (entry) =>
            entry.xenditReference?.startsWith("rfd-") &&
            entry.reference?.startsWith(`${paymentId}/`),
        )
        .reduce(
          (total, entry) => total.minus(entry.amount),
          new Prisma.Decimal(0),
        )
      if (value.plus(reversed).gt(matched.amount))
        fail(409, "Refund exceeds the captured invoice payment")
      if (matched.status === "EXCEPTION")
        fail(
          409,
          "The invoice payment requires manual reconciliation before applying its refund",
        )
      await tx.invoicePayment.create({
        data: {
          invoiceId: invoice.id,
          amount: value.negated(),
          paidAt: manilaCalendarDay(refund.refundedAt),
          reference,
          xenditReference: refundId,
          methodLabel: "Xendit",
          createdById: invoice.clientId,
          idempotencyKey: randomUUID(),
        },
      })
      await writeServiceLog(
        tx,
        "INVOICE_PAYMENT_RECORDED",
        invoice.id,
        invoice.requestId,
      )
    },
    undefined,
    20_000,
  )
  return true
}
