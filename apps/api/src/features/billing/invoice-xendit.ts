import { randomUUID } from "node:crypto"
import { Prisma, type InvoiceCheckout } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { isRecordId } from "../../shared/validation.js"
import {
  capturedXenditPayment,
  getXenditRefund,
  listXenditRefunds,
  requireXenditCardAmount,
  xenditConfig,
  xenditHostedUrl,
  xenditPayment,
  xenditSession,
} from "../request-workflow/xendit-client.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { refreshReadiness } from "../request-workflow/workflow-readiness.js"
import { bookingClosedForBilling } from "./booking-collections.js"
import { invoiceSummary } from "./billing-summary.js"
import {
  hasInvoiceCurrencyHold,
  invoiceCurrencyHoldMessage,
} from "./invoice-currency.js"
import {
  invoiceCollectionCapacity,
  requireNoLiveInvoiceCheckout,
  withInvoice,
} from "./billing-writes.js"

type Config = NonNullable<ReturnType<typeof xenditConfig>>
type Session = Awaited<ReturnType<typeof xenditSession>>

const capturedBookingLimit =
  "The captured payment exceeds the remaining agreed booking balance. Refund the excess in Xendit before applying the payment."

export function invoiceXenditReturn(
  invoiceId: string,
  projectId: unknown,
  target: "web" | "mobile" = "web",
) {
  const config = xenditConfig() ?? xenditConfig("test")
  if (!config) fail(403, "Xendit checkout is disabled")
  if (target === "mobile") {
    const destination = new URL("/payments/mobile-return", config.webOrigin)
    destination.searchParams.set("kind", "invoice")
    destination.searchParams.set("invoice", invoiceId)
    return destination.href
  }
  const fromProject = isRecordId(projectId)
  const destination = new URL(
    fromProject ? "/messages" : "/billing-logs",
    config.webOrigin,
  )
  if (fromProject) {
    destination.searchParams.set("scope", "project")
    destination.searchParams.set("project", projectId)
  }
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
  invoice: {
    id: string
    requestId: string
    clientId: string
    currency: string
  },
  attempt: InvoiceCheckout,
  outstanding: Prisma.Decimal,
  config: Config,
) {
  const session = await xenditSession(config.apiKey, attempt.xenditSessionId!)
  requireMatchingSession(session, attempt)
  const currencyHold = await hasInvoiceCurrencyHold(tx, invoice)
  const capacity =
    !attempt.isTest && !currencyHold
      ? await invoiceCollectionCapacity(tx, invoice, attempt.id)
      : null
  const exceedsBooking = capacity !== null && attempt.amount.gt(capacity)
  if (session.status === "ACTIVE")
    return currencyHold || exceedsBooking || attempt.amount.gt(outstanding)
      ? { status: "confirming" as const }
      : {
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
  const exception = attempt.isTest
    ? null
    : currencyHold
      ? invoiceCurrencyHoldMessage
      : outstanding.lt(attempt.amount)
        ? "The captured payment no longer matches the invoice balance"
        : exceedsBooking
          ? capturedBookingLimit
          : null
  await tx.invoiceCheckout.update({
    where: { id: attempt.id },
    data: {
      status: exception ? "EXCEPTION" : "SUCCEEDED",
      xenditPaymentId: paid.id,
      capturedAt: paid.capturedAt,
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
    await refreshReadiness(tx, invoice.requestId, null)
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
  fromProjectMessages = false,
  returnTarget: "web" | "mobile" = "web",
) {
  return withInvoice(
    invoiceId,
    async (tx, invoice) => {
      const request = await tx.serviceRequest.findUniqueOrThrow({
        where: { id: invoice.requestId },
        select: {
          clientId: true,
          status: true,
          project: { select: { id: true } },
        },
      })
      if (
        invoice.clientId !== clientId ||
        request.clientId !== clientId ||
        invoice.status !== "ISSUED"
      )
        fail(404, "Issued invoice not found")
      if (action === "start" && (await hasInvoiceCurrencyHold(tx, invoice)))
        fail(409, invoiceCurrencyHoldMessage)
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
      // Any earlier capture still held for review, not only the latest one.
      const held = await tx.invoiceCheckout.findFirst({
        where: { invoiceId, isTest: false, status: "EXCEPTION" },
        select: { id: true },
      })
      if (current?.status === "PENDING") {
        const result = await reconcile(
          tx,
          invoice,
          current,
          outstanding,
          config,
        )
        if (result.status === "expired" && held)
          return { status: "review" as const }
        if (result.status !== "expired" || action === "check") return result
      }
      // A held capture blocks a new checkout until staff apply or refund it.
      if (held) return { status: "review" as const }
      if (action === "check")
        return {
          status:
            current?.status === "SUCCEEDED"
              ? ("verified" as const)
              : current?.status === "EXCEPTION"
                ? ("review" as const)
                : current?.status === "REFUNDED"
                  ? ("refunded" as const)
                  : ("expired" as const),
        }
      if (
        outstanding.lte(0) ||
        invoice.currency !== "PHP" ||
        bookingClosedForBilling(request.status)
      )
        fail(409, "Invoice has no payable balance")
      if (current?.status === "SUCCEEDED" && config.isTest)
        return { status: "verified" as const }
      await requireNoLiveInvoiceCheckout(tx, { invoiceId })
      const capacity = config.isTest
        ? null
        : await invoiceCollectionCapacity(tx, invoice)
      const amount = capacity
        ? Prisma.Decimal.min(capacity, outstanding)
        : outstanding
      if (amount.lte(0)) fail(409, "Invoice has no payable booking balance")
      requireXenditCardAmount(amount.toNumber(), 409)
      const reference = `INVOICE-${randomUUID()}`
      const returnUrl = new URL(
        `${config.publicApiOrigin}/api/webhooks/xendit/invoice-return/${invoiceId}`,
      )
      if (returnTarget === "mobile")
        returnUrl.searchParams.set("target", "mobile")
      else if (fromProjectMessages && request.project)
        returnUrl.searchParams.set("project", request.project.id)
      const attempt = {
        reference,
        amount,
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

function refundValue(
  refund: { currency: unknown; amount: number },
  currency: string,
) {
  const value = new Prisma.Decimal(refund.amount)
  if (refund.currency !== currency || value.lte(0) || value.decimalPlaces() > 2)
    fail(409, "The refund does not match the captured invoice payment")
  return value
}

async function confirmedRefund(
  config: Config,
  refundId: string,
  paymentId: string,
  currency: string,
) {
  const refund = await getXenditRefund(config.apiKey, refundId, paymentId)
  return {
    value: refundValue(refund, currency),
    refundedAt: refund.refundedAt,
  }
}

type CheckoutWithRefunds = Prisma.InvoiceCheckoutGetPayload<{
  include: { refunds: true }
}>

/** Refunds Xendit sent while the capture was held (before it was applied). */
function heldRefundTotal(attempt: CheckoutWithRefunds) {
  return attempt.refunds.reduce(
    (total, entry) => total.plus(entry.amount),
    new Prisma.Decimal(0),
  )
}

/**
 * A capture held in EXCEPTION was never posted to the invoice, so its refunds
 * return held money rather than reversing a collection: they are recorded on
 * the checkout, never as negative invoice payments. A full refund resolves the
 * exception (REFUNDED) and releases the booking capacity it reserved; after a
 * partial refund applyHeldInvoiceCapture can post the remainder. Returns the
 * checkout with the refund included.
 */
async function recordHeldRefund(
  tx: Prisma.TransactionClient,
  invoice: { id: string; requestId: string },
  attempt: CheckoutWithRefunds,
  refund: { id: string; value: Prisma.Decimal; refundedAt: Date },
): Promise<CheckoutWithRefunds> {
  const refunded = heldRefundTotal(attempt).plus(refund.value)
  if (refunded.gt(attempt.amount))
    fail(409, "Refund exceeds the captured invoice payment")
  const entry = await tx.invoiceCheckoutRefund.create({
    data: {
      id: refund.id,
      checkoutId: attempt.id,
      amount: refund.value,
      refundedAt: refund.refundedAt,
    },
  })
  const refunds = [...attempt.refunds, entry]
  if (!refunded.eq(attempt.amount)) return { ...attempt, refunds }
  const updated = await tx.invoiceCheckout.update({
    where: { id: attempt.id },
    data: { status: "REFUNDED" },
  })
  await writeServiceLog(
    tx,
    "INVOICE_CHECKOUT_FINISHED",
    invoice.id,
    invoice.requestId,
  )
  return { ...updated, refunds }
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
      const attempt = await tx.invoiceCheckout.findUniqueOrThrow({
        where: { id: matched.id },
        include: { refunds: true },
      })
      // Recorded while the capture was held; an applied capture posted only
      // the remainder, so a replay must not reverse it again.
      if (attempt.refunds.some((entry) => entry.id === refundId)) return
      if (attempt.status === "EXCEPTION" || attempt.status === "REFUNDED") {
        const { value, refundedAt } = await confirmedRefund(
          config,
          refundId,
          paymentId,
          attempt.currency,
        )
        await recordHeldRefund(tx, invoice, attempt, {
          id: refundId,
          value,
          refundedAt,
        })
        return
      }
      if (invoice.payments.some((entry) => entry.xenditReference === refundId))
        return
      if (attempt.status !== "SUCCEEDED")
        fail(409, "The invoice payment has not been captured")
      const { value, refundedAt } = await confirmedRefund(
        config,
        refundId,
        paymentId,
        attempt.currency,
      )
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
      // An applied held capture posted the capture less its held refunds.
      if (
        value.plus(reversed).plus(heldRefundTotal(attempt)).gt(attempt.amount)
      )
        fail(409, "Refund exceeds the captured invoice payment")
      await tx.invoicePayment.create({
        data: {
          invoiceId: invoice.id,
          amount: value.negated(),
          paidAt: manilaCalendarDay(refundedAt),
          reference,
          xenditReference: refundId,
          methodLabel: "Xendit",
          createdById: invoice.clientId,
          idempotencyKey: randomUUID(),
        },
      })
      await refreshReadiness(tx, invoice.requestId, null)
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

/**
 * Live captures that were held for review: still held (EXCEPTION), refunded
 * in full (REFUNDED) or applied to the invoice (SUCCEEDED with the exception
 * kept as history). A capture that succeeded directly has no exception.
 */
export const heldCaptureArgs = {
  where: {
    isTest: false,
    exception: { not: null },
    status: { in: ["EXCEPTION", "REFUNDED", "SUCCEEDED"] },
  },
  orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  include: { refunds: { orderBy: [{ refundedAt: "asc" }, { id: "asc" }] } },
} satisfies Prisma.Invoice$checkoutsArgs

export function heldCaptureSummary(attempt: CheckoutWithRefunds) {
  const refunded = heldRefundTotal(attempt)
  const remainder = attempt.amount.minus(refunded)
  return {
    id: attempt.id,
    paymentId: attempt.xenditPaymentId,
    status: attempt.status,
    reason: attempt.exception,
    capturedAt: attempt.capturedAt?.toISOString() ?? null,
    captured: attempt.amount.toFixed(2),
    refunded: refunded.toFixed(2),
    /** Still held: what applying would post, or what is left to refund. */
    remaining: (attempt.status === "EXCEPTION"
      ? remainder
      : new Prisma.Decimal(0)
    ).toFixed(2),
    /** Posted to the invoice by applying the capture. */
    applied: (attempt.status === "SUCCEEDED"
      ? remainder
      : new Prisma.Decimal(0)
    ).toFixed(2),
    refunds: attempt.refunds.map((refund) => ({
      id: refund.id,
      amount: refund.amount.toFixed(2),
      refundedAt: refund.refundedAt.toISOString(),
    })),
  }
}

const heldCaptureUnconfirmed =
  "Nexus couldn't confirm this card payment's refunds with Xendit, so nothing was applied. Try again in a few minutes."
const heldCaptureRefundedInFull =
  "This card payment was refunded in full in Xendit, so there is nothing to apply."

/**
 * Refund webhooks for held captures were once rejected without being
 * recorded, so Xendit may hold refunds this checkout never received. Re-reads
 * the capture and all of its refunds from Xendit and records each succeeded
 * refund still missing, as reconcileXenditInvoiceRefund would. Returns the
 * checkout with those refunds, and why it cannot be applied, if it cannot.
 */
async function syncHeldCapture(
  tx: Prisma.TransactionClient,
  invoice: { id: string; requestId: string },
  held: CheckoutWithRefunds,
  paymentId: string,
) {
  const config = xenditConfig()
  if (!config || config.isTest !== held.isTest)
    fail(503, heldCaptureUnconfirmed)
  const [payment, refunds] = await Promise.all([
    xenditPayment(config.apiKey, paymentId),
    listXenditRefunds(config.apiKey, paymentId),
  ]).catch((error: unknown) => {
    throw new HttpError(503, heldCaptureUnconfirmed, undefined, {
      cause: error,
    })
  })
  const recorded = new Set(held.refunds.map(({ id }) => id))
  const missing = refunds
    .filter(({ id, status }) => status === "SUCCEEDED" && !recorded.has(id))
    .sort((a, b) => a.refundedAt.getTime() - b.refundedAt.getTime())
  let attempt = held
  for (const refund of missing)
    attempt = await recordHeldRefund(tx, invoice, attempt, {
      id: refund.id,
      value: refundValue(refund, held.currency),
      refundedAt: refund.refundedAt,
    })
  const refusal =
    attempt.status === "REFUNDED"
      ? heldCaptureRefundedInFull
      : refunds.some(({ status }) => status === "PENDING")
        ? "A refund of this card payment is still processing in Xendit. Apply the payment after the refund completes."
        : !payment ||
            payment.currency !== held.currency ||
            payment.capturedAmount !== held.amount.toNumber()
          ? "Xendit no longer reports this card payment as captured for the held amount. Review it in Xendit before applying it."
          : null
  return { attempt, refusal }
}

/**
 * Applies a live capture held in EXCEPTION to its invoice: the checkout
 * becomes SUCCEEDED and one invoice payment records the capture less its
 * refunds, as Xendit reports them when applying. Later refunds then reverse
 * that payment through reconcileXenditInvoiceRefund like any captured
 * checkout. Booking capacity is unchanged: the held capture already reserved
 * the same amount.
 */
export async function applyHeldInvoiceCapture(
  invoiceId: string,
  checkoutId: unknown,
  actorId: string,
) {
  if (!isRecordId(checkoutId)) fail(400, "Invalid card payment reference")
  const result = await withInvoice(
    invoiceId,
    async (tx, invoice) => {
      const held = await tx.invoiceCheckout.findUnique({
        where: { id: checkoutId },
        include: { refunds: true },
      })
      if (
        !held ||
        held.invoiceId !== invoice.id ||
        held.isTest ||
        !held.xenditPaymentId
      )
        fail(404, "Held card payment not found")
      const paymentId = held.xenditPaymentId
      if (held.status === "REFUNDED") fail(409, heldCaptureRefundedInFull)
      if (held.status !== "EXCEPTION")
        fail(
          409,
          "This card payment is no longer held for review. Refresh the invoice to see its current status.",
        )
      if (invoice.status !== "ISSUED" || invoice.currency !== held.currency)
        fail(
          409,
          "Only an issued invoice can receive a held card payment. Refund the payment in Xendit instead.",
        )
      if (await hasInvoiceCurrencyHold(tx, invoice))
        fail(409, invoiceCurrencyHoldMessage)
      const request = await tx.serviceRequest.findUniqueOrThrow({
        where: { id: invoice.requestId },
        select: { status: true },
      })
      if (bookingClosedForBilling(request.status))
        fail(
          409,
          "The service request is closed or cancelled. Refund the held card payment in Xendit instead.",
        )
      if (
        await tx.invoiceCheckout.findFirst({
          where: { invoiceId: invoice.id, isTest: false, status: "PENDING" },
          select: { id: true },
        })
      )
        fail(409, "Resolve the live invoice checkout before making this change")
      // Refunds whose webhooks never arrived must not be posted as collected.
      // Refusals from here on still commit the refunds just recorded.
      const { attempt, refusal } = await syncHeldCapture(
        tx,
        invoice,
        held,
        paymentId,
      )
      if (refusal) return { refusal }
      const value = attempt.amount.minus(heldRefundTotal(attempt))
      const outstanding = Prisma.Decimal.max(
        new Prisma.Decimal(invoiceSummary(invoice).outstanding),
        0,
      )
      if (value.lte(0)) return { refusal: heldCaptureRefundedInFull }
      if (value.gt(outstanding))
        return {
          refusal: `The held card payment (PHP ${value.toFixed(2)}) is more than the invoice's remaining balance (PHP ${outstanding.toFixed(2)}). Refund PHP ${value.minus(outstanding).toFixed(2)} in Xendit first, then apply the remainder.`,
        }
      const capacity = await invoiceCollectionCapacity(tx, invoice, held.id)
      if (capacity && value.gt(capacity))
        return { refusal: capturedBookingLimit }
      await tx.invoiceCheckout.update({
        where: { id: held.id },
        data: { status: "SUCCEEDED" },
      })
      const payment = await tx.invoicePayment.create({
        data: {
          invoiceId: invoice.id,
          amount: value,
          // An EXCEPTION row is last written when its capture is recorded, so
          // updatedAt dates captures held before capturedAt was stored.
          paidAt: manilaCalendarDay(held.capturedAt ?? held.updatedAt),
          reference: paymentId,
          xenditReference: paymentId,
          methodLabel: "Xendit",
          createdById: actorId,
          idempotencyKey: randomUUID(),
        },
      })
      await refreshReadiness(tx, invoice.requestId, null)
      await writeServiceLog(
        tx,
        "INVOICE_PAYMENT_RECORDED",
        invoice.id,
        invoice.requestId,
        actorId,
        undefined,
        {
          targetLabel: invoice.invoiceNumber,
          changes: [
            {
              field: "Amount",
              before: null,
              after: `PHP ${value.toFixed(2)}`,
            },
            { field: "Held card payment", before: null, after: paymentId },
            {
              field: "Checkout reference",
              before: null,
              after: held.reference,
            },
          ],
        },
      )
      const updated = await tx.invoice.findUniqueOrThrow({
        where: { id: invoice.id },
        include: { payments: true, workflowPayment: true },
      })
      const { collected, outstanding: balance } = invoiceSummary(updated)
      return { applied: { payment, collected, outstanding: balance } }
    },
    undefined,
    20_000,
  )
  if (result.refusal !== undefined) fail(409, result.refusal)
  return result.applied
}
