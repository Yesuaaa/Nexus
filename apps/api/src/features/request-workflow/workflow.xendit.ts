import { randomUUID } from "node:crypto"
import type { WorkflowPayment } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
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
import { refreshReadiness } from "./workflow.service.js"
import { fail } from "./workflow.validation.js"
import {
  capturedXenditPayment,
  xenditHostedUrl,
  xenditSession,
  xenditTestConfig,
  xenditWebhookSessionId,
  type XenditSession,
} from "./xendit-client.js"

function requireTestConfig() {
  const config = xenditTestConfig()
  if (!config) fail("Xendit test checkout is disabled.", 403)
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

export function xenditMessagesReturn(requestId: string, result: string) {
  const { webOrigin } = requireTestConfig()
  if (result !== "success" && result !== "cancelled")
    fail("Invalid checkout return status.")
  const url = new URL("/messages", webOrigin)
  url.searchParams.set("scope", "service")
  url.searchParams.set("request", requestId)
  url.searchParams.set("xendit", result)
  return url.href
}

export async function startXenditCheckout(userId: string, requestId: string) {
  const { apiKey, publicApiOrigin } = requireTestConfig()
  // Session creation is serialized per booking. Only a saved session URL can be returned.
  return getPrisma()!.$transaction(
    async (tx) => {
      await lockRequest(tx, requestId)
      const { request, payment } = await clientPayment(tx, userId, requestId)
      if (payment.status === "VERIFIED") return { status: "verified" as const }
      if (
        !canAcceptPayment(request) ||
        !payment.mandatory ||
        payment.currency !== "PHP" ||
        payment.amount.lte(0)
      )
        fail("This booking does not have a payable commencement amount.", 409)

      if (payment.xenditCheckoutId) {
        const session = await xenditSession(apiKey, payment.xenditCheckoutId)
        requireMatchingSession(payment, session)
        if (session.status === "ACTIVE")
          return {
            status: "checkout" as const,
            checkoutUrl: xenditHostedUrl(session.payment_link_url),
          }
        if (session.status === "COMPLETED") {
          const paid = await capturedXenditPayment(apiKey, session)
          if (!paid) return { status: "confirming" as const }
          await recordTestPayment(tx, payment, paid)
          return { status: "verified" as const }
        }
        if (session.status !== "EXPIRED" && session.status !== "CANCELED")
          fail("Xendit did not return the checkout status.", 502)
      }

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
        success_return_url: `${checkoutReturn}/success`,
        cancel_return_url: `${checkoutReturn}/cancelled`,
      })
      requireMatchingSession(payment, session)
      if (session.status !== "ACTIVE" || session.reference_id !== reference)
        fail("Xendit did not return an active session for this booking.", 502)
      const checkoutUrl = xenditHostedUrl(session.payment_link_url)
      await tx.workflowPayment.update({
        where: { id: payment.id },
        data: { xenditCheckoutId: session.id },
      })
      return { status: "checkout" as const, checkoutUrl }
    },
    { timeout: 20_000 },
  )
}

type CapturedPayment = NonNullable<
  Awaited<ReturnType<typeof capturedXenditPayment>>
>

async function recordTestPayment(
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
      isTest: true,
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
    "Xendit confirmed the test card payment.",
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
) {
  return getPrisma()!.$transaction(async (tx) => {
    await lockRequest(tx, requestId)
    const payment = await tx.workflowPayment.findUnique({
      where: { requestId },
      include: { workflow: { include: { request: true } } },
    })
    if (payment?.xenditCheckoutId !== session.id) return false
    if (payment.status === "VERIFIED") return true
    if (
      !payment.mandatory ||
      !canAcceptPayment({
        status: payment.workflow.request.status,
        workflow: payment.workflow,
      })
    )
      return false
    requireMatchingSession(payment, session)
    await recordTestPayment(tx, payment, paid)
    return true
  })
}

export async function checkXenditCheckout(userId: string, requestId: string) {
  const { apiKey } = requireTestConfig()
  const { payment } = await clientPayment(getPrisma()!, userId, requestId)
  if (payment.status === "VERIFIED") return { verified: true }
  if (!payment.xenditCheckoutId) return { verified: false }
  const session = await xenditSession(apiKey, payment.xenditCheckoutId)
  const paid = await capturedXenditPayment(apiKey, session)
  return {
    verified: paid ? await confirmCheckout(requestId, session, paid) : false,
  }
}

export async function processXenditWebhook(body: unknown, token?: string) {
  const { apiKey, webhookToken } = requireTestConfig()
  const sessionId = xenditWebhookSessionId(body, token, webhookToken)
  if (!sessionId) return
  const payment = await getPrisma()!.workflowPayment.findUnique({
    where: { xenditCheckoutId: sessionId },
    select: { requestId: true, status: true },
  })
  if (!payment || payment.status === "VERIFIED") return
  const session = await xenditSession(apiKey, sessionId)
  const paid = await capturedXenditPayment(apiKey, session)
  if (!paid) fail("Xendit payment confirmation is still pending.", 503)
  await confirmCheckout(payment.requestId, session, paid)
}
