import { randomUUID } from "node:crypto"
import { Prisma, type WorkflowPayment } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import {
  reconcileXenditInvoiceRefund,
  reconcileXenditInvoiceSession,
} from "../billing/invoice-xendit.js"
import {
  appendEvent,
  lockRequest,
  workflowAccess,
  type WorkflowTx,
} from "./workflow.access.js"
import {
  closedRequestStatuses,
  financialWorkflowStates,
} from "./workflow.eligibility.js"
import { refreshReadiness } from "./workflow-readiness.js"
import { fail } from "./workflow.validation.js"
import {
  capturedXenditPayment,
  xenditCheckoutConfig,
  xenditHostedUrl,
  xenditSession,
  xenditConfig,
  getXenditRefund,
  parseXenditWebhook,
  requireXenditCardAmount,
  type XenditSession,
} from "./xendit-client.js"
import { requireBookingCollectionCapacity } from "../billing/booking-collections.js"
import { reverseRefundedCommencementCredits } from "../billing/commencement-credits.js"
import {
  remainingCapturedAmount,
  workflowPaymentSatisfied,
} from "./workflow-payment.js"

function requireCheckoutConfig(config: ReturnType<typeof xenditConfig>) {
  if (!config) fail("Xendit checkout is disabled.", 403)
  return config
}

function canAcceptPayment(request: {
  status: string
  workflow: { state: string } | null
}) {
  return (
    !closedRequestStatuses.some((status) => status === request.status) &&
    financialWorkflowStates.some((state) => state === request.workflow?.state)
  )
}

async function clientPayment(
  tx: WorkflowTx,
  userId: string,
  requestId: string,
) {
  const { request, permissions } = await workflowAccess(tx, userId, requestId)
  if (!permissions.isClient)
    fail("Only the owning client can use checkout.", 403)
  const payment = await tx.workflowPayment.findUnique({ where: { requestId } })
  if (!payment) fail("No payment requirement was found.", 409)
  return { request, payment }
}

function requireMatchingSession(
  payment: WorkflowPayment,
  session: XenditSession,
) {
  if (
    typeof session.reference_id !== "string" ||
    !session.reference_id.startsWith(`${payment.id}-`) ||
    session.currency !== payment.currency ||
    session.amount !== payment.amount.toNumber()
  )
    fail("Xendit checkout does not match this booking payment.", 409)
}

export function xenditMessagesReturn(
  requestId: string,
  result: string,
  target: "web" | "mobile" = "web",
) {
  const { webOrigin } = requireCheckoutConfig(
    xenditConfig() ?? xenditConfig("test"),
  )
  if (result !== "success" && result !== "cancelled")
    fail("Invalid checkout return status.")
  if (target === "mobile") {
    const url = new URL("/payments/mobile-return", webOrigin)
    url.searchParams.set("kind", "workflow")
    url.searchParams.set("request", requestId)
    url.searchParams.set("result", result)
    return url.href
  }
  const url = new URL("/messages", webOrigin)
  url.searchParams.set("scope", "service")
  url.searchParams.set("request", requestId)
  url.searchParams.set("xendit", result)
  return url.href
}

export async function startXenditCheckout(
  userId: string,
  requestId: string,
  returnTarget: "web" | "mobile" = "web",
) {
  const { apiKey, publicApiOrigin, isTest } = requireCheckoutConfig(
    xenditCheckoutConfig(userId),
  )
  // Session creation is serialized per booking. Only a saved session URL can be returned.
  return getPrisma()!.$transaction(
    async (tx) => {
      await lockRequest(tx, requestId)
      const { request, payment } = await clientPayment(tx, userId, requestId)
      if (workflowPaymentSatisfied(payment))
        return { status: "verified" as const }
      if (payment.status === "VERIFIED")
        fail(
          "This commencement payment was refunded. Contact Billing to settle any remaining commencement balance against an invoice.",
          409,
        )
      if (
        !canAcceptPayment(request) ||
        !payment.mandatory ||
        payment.currency !== "PHP" ||
        payment.amount.lte(0)
      )
        fail("This booking does not have a payable commencement amount.", 409)

      async function requireCheckoutCapacity() {
        requireXenditCardAmount(payment.amount.toNumber(), 409)
        if (isTest) return
        const approval = await tx.workflowApproval.findUnique({
          where: { requestId },
          select: { amount: true, currency: true },
        })
        if (!approval || approval.currency !== payment.currency)
          fail("Checkout requires a matching accepted quotation.", 409)
        await requireBookingCollectionCapacity(
          tx,
          requestId,
          payment.currency,
          approval.amount,
          payment.amount,
        )
      }

      // An unpaid sandbox session can be replaced by live checkout.
      if (payment.xenditCheckoutId && !payment.isTest && isTest)
        fail("This booking has a live checkout. Use the live environment.", 409)
      if (payment.xenditCheckoutId && payment.isTest === isTest) {
        const session = await xenditSession(apiKey, payment.xenditCheckoutId)
        requireMatchingSession(payment, session)
        if (session.status === "ACTIVE") {
          await requireCheckoutCapacity()
          return {
            status: "checkout" as const,
            checkoutUrl: xenditHostedUrl(session.payment_link_url, isTest),
          }
        }
        if (session.status === "COMPLETED") {
          const paid = await capturedXenditPayment(apiKey, session)
          if (!paid) return { status: "confirming" as const }
          await recordPayment(tx, payment, paid)
          return { status: "verified" as const }
        }
        if (session.status !== "EXPIRED" && session.status !== "CANCELED")
          fail("Xendit did not return the checkout status.", 502)
      }

      await requireCheckoutCapacity()
      const checkoutReturn = `${publicApiOrigin}/api/webhooks/xendit/return/${requestId}`
      const reference = `${payment.id}-${randomUUID()}`
      const session = await xenditSession(apiKey, undefined, {
        reference_id: reference,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        capture_method: "AUTOMATIC",
        allow_save_payment_method: "DISABLED",
        country: "PH",
        currency: payment.currency,
        amount: payment.amount.toNumber(),
        allowed_payment_channels: ["CARDS"],
        description: "Commencement payment",
        success_return_url: `${checkoutReturn}/success${returnTarget === "mobile" ? "?target=mobile" : ""}`,
        cancel_return_url: `${checkoutReturn}/cancelled${returnTarget === "mobile" ? "?target=mobile" : ""}`,
      })
      requireMatchingSession(payment, session)
      if (session.status !== "ACTIVE" || session.reference_id !== reference)
        fail("Xendit did not return an active session for this booking.", 502)
      const checkoutUrl = xenditHostedUrl(session.payment_link_url, isTest)
      await tx.workflowPayment.update({
        where: { id: payment.id },
        data: { xenditCheckoutId: session.id, isTest },
      })
      return { status: "checkout" as const, checkoutUrl }
    },
    { timeout: 20_000 },
  )
}

type CapturedPayment = NonNullable<
  Awaited<ReturnType<typeof capturedXenditPayment>>
>

async function recordPayment(
  tx: WorkflowTx,
  payment: WorkflowPayment,
  paid: CapturedPayment,
) {
  const expected = payment.amount.toNumber()
  if (
    paid.currency !== payment.currency ||
    paid.country !== "PH" ||
    paid.captureMethod !== "AUTOMATIC" ||
    paid.requestedAmount !== expected ||
    paid.capturedAmount !== expected
  )
    fail("Xendit payment does not match the booking amount or currency.", 409)

  const { requestId } = payment
  const verifiedAt = new Date()
  await tx.workflowPayment.update({
    where: { id: payment.id },
    data: {
      status: "VERIFIED",
      proofFileId: null,
      reference: paid.id,
      verifiedById: null,
      verifiedAt,
    },
  })
  await appendEvent(
    tx,
    requestId,
    null,
    "PAYMENT_VERIFIED",
    payment.isTest
      ? "Xendit confirmed the test card payment."
      : "Xendit confirmed the commencement payment.",
    payment.id,
  )
  await refreshReadiness(tx, requestId, null)
  await tx.requestWorkflow.update({
    where: { requestId },
    data: { version: { increment: 1 } },
  })
  await tx.serviceRequest.update({
    where: { id: requestId },
    data: { updatedAt: verifiedAt },
  })
}

async function confirmCheckout(
  requestId: string,
  session: XenditSession,
  paid: CapturedPayment,
  isTest: boolean,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await lockRequest(tx, requestId)
    const payment = await tx.workflowPayment.findUnique({
      where: { requestId },
    })
    if (payment?.xenditCheckoutId !== session.id || payment.isTest !== isTest)
      return false
    if (payment.status === "VERIFIED") return workflowPaymentSatisfied(payment)
    // Capture is a financial fact even if the booking was put on hold or
    // cancelled before confirmation arrived. Readiness keeps those states.
    if (!payment.mandatory) return false
    requireMatchingSession(payment, session)
    await recordPayment(tx, payment, paid)
    return true
  })
}

export async function checkXenditCheckout(userId: string, requestId: string) {
  const { apiKey, isTest } = requireCheckoutConfig(xenditCheckoutConfig(userId))
  const { payment } = await clientPayment(getPrisma()!, userId, requestId)
  if (payment.status === "VERIFIED")
    return { verified: workflowPaymentSatisfied(payment) }
  if (!payment.xenditCheckoutId || payment.isTest !== isTest)
    return { verified: false }
  const session = await xenditSession(apiKey, payment.xenditCheckoutId)
  const paid = await capturedXenditPayment(apiKey, session)
  return {
    verified: paid
      ? await confirmCheckout(requestId, session, paid, isTest)
      : false,
  }
}

export async function processXenditWebhook(
  body: unknown,
  token: string | undefined,
  mode?: "test",
) {
  const config = requireCheckoutConfig(xenditConfig(mode))
  const { apiKey, webhookToken, isTest } = config
  const notification = parseXenditWebhook(body, token, webhookToken)
  if (!notification) return
  if (notification.type === "refund") {
    if (
      await reconcileXenditInvoiceRefund(
        notification.id,
        notification.paymentId,
        config,
      )
    )
      return
    await recordXenditRefund(
      apiKey,
      isTest,
      notification.id,
      notification.paymentId,
    )
    return
  }
  const sessionId = notification.id
  if (
    (await reconcileXenditInvoiceSession(sessionId, config)) ||
    notification.expired
  )
    return
  const payment = await getPrisma()!.workflowPayment.findUnique({
    where: { xenditCheckoutId: sessionId },
    select: { requestId: true, status: true, isTest: true },
  })
  if (!payment || payment.isTest !== isTest || payment.status === "VERIFIED")
    return
  const session = await xenditSession(apiKey, sessionId)
  const paid = await capturedXenditPayment(apiKey, session)
  if (!paid) fail("Xendit payment confirmation is still pending.", 503)
  await confirmCheckout(payment.requestId, session, paid, isTest)
}

async function recordXenditRefund(
  apiKey: string,
  isTest: boolean,
  id: string,
  providerPaymentId: string,
) {
  const db = getPrisma()!
  const matched = await db.workflowPayment.findFirst({
    where: {
      reference: providerPaymentId,
      xenditCheckoutId: { not: null },
      status: "VERIFIED",
      isTest,
    },
    select: { id: true, requestId: true },
  })
  // A refund notification may arrive before its capture is reconciled.
  if (!matched)
    fail("The original Xendit payment has not been reconciled.", 503)
  const existing = await db.workflowPaymentRefund.findUnique({
    where: { id },
    select: { paymentId: true },
  })
  if (existing?.paymentId === matched.id) return
  if (existing) fail("This refund already belongs to a different payment.", 409)
  const refund = await getXenditRefund(apiKey, id, providerPaymentId)
  const value = new Prisma.Decimal(refund.amount)
  await db.$transaction(async (tx) => {
    await lockRequest(tx, matched.requestId)
    const replay = await tx.workflowPaymentRefund.findUnique({
      where: { id },
      select: { paymentId: true },
    })
    if (replay?.paymentId === matched.id) return
    if (replay) fail("This refund already belongs to a different payment.", 409)
    const payment = await tx.workflowPayment.findUniqueOrThrow({
      where: { id: matched.id },
    })
    if (
      payment.reference !== providerPaymentId ||
      refund.currency !== payment.currency ||
      value.lte(0) ||
      value.decimalPlaces() > 2 ||
      value.gt(remainingCapturedAmount(payment))
    )
      fail("The refund does not match the captured commencement payment.", 409)
    await tx.workflowPaymentRefund.create({
      data: {
        id,
        paymentId: payment.id,
        amount: value,
        refundedAt: refund.refundedAt,
      },
    })
    await tx.workflowPayment.update({
      where: { id: payment.id },
      data: { refundedAmount: { increment: value } },
    })
    await reverseRefundedCommencementCredits(
      tx,
      payment.id,
      remainingCapturedAmount(payment).minus(value),
      {
        id,
        refundedAt: refund.refundedAt,
      },
    )
    await appendEvent(
      tx,
      payment.requestId,
      null,
      "PAYMENT_REFUNDED",
      `Xendit confirmed a ${payment.currency} ${value.toFixed(2)} commencement refund.`,
      payment.id,
    )
    await refreshReadiness(tx, payment.requestId, null)
    await tx.requestWorkflow.update({
      where: { requestId: payment.requestId },
      data: { version: { increment: 1 } },
    })
    await tx.serviceRequest.update({
      where: { id: payment.requestId },
      data: { updatedAt: new Date() },
    })
  })
}
