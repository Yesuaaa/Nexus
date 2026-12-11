import { timingSafeEqual } from "node:crypto"
import { isPlainObject, isRecordId } from "../../shared/validation.js"
import { fail } from "./workflow.validation.js"

export const xenditCardLimits = { min: 20, max: 700_000 }

export function requireXenditCardAmount(amount: number, status = 400) {
  if (amount < xenditCardLimits.min || amount > xenditCardLimits.max)
    fail(
      "Xendit card payments must be between PHP 20.00 and PHP 700,000.00.",
      status,
    )
}

function isTestEnvironment() {
  return (
    process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
  )
}

export function xenditConfig(
  mode: "test" | "live" = isTestEnvironment() ? "test" : "live",
) {
  const isTest = mode === "test"
  const production = process.env.NODE_ENV === "production"
  if (
    isTest
      ? (!production && !isTestEnvironment()) ||
        process.env.WORKFLOW_XENDIT_TEST_ENABLED !== "true"
      : !production || process.env.WORKFLOW_XENDIT_LIVE_ENABLED !== "true"
  )
    return null
  const apiKey = (
    isTest
      ? process.env.XENDIT_TEST_SECRET_KEY
      : process.env.XENDIT_LIVE_SECRET_KEY
  )?.trim()
  const webhookToken = (
    isTest
      ? process.env.XENDIT_TEST_WEBHOOK_TOKEN
      : process.env.XENDIT_LIVE_WEBHOOK_TOKEN
  )?.trim()
  const publicUrl = URL.parse(
    (isTest
      ? process.env.XENDIT_TEST_PUBLIC_API_ORIGIN
      : process.env.XENDIT_LIVE_PUBLIC_API_ORIGIN) || "",
  )
  const webUrl = URL.parse(process.env.WEB_ORIGIN || "http://localhost:5173")
  const prefix = isTest ? "xnd_development_" : "xnd_production_"
  if (
    !apiKey?.startsWith(prefix) ||
    apiKey.length <= prefix.length ||
    !webhookToken ||
    publicUrl?.protocol !== "https:" ||
    publicUrl.username ||
    publicUrl.password ||
    !webUrl ||
    (webUrl.protocol !== "https:" &&
      (production || webUrl.protocol !== "http:")) ||
    webUrl.username ||
    webUrl.password
  )
    return null
  return {
    isTest,
    apiKey,
    webhookToken,
    publicApiOrigin: publicUrl.origin,
    webOrigin: webUrl.origin,
  }
}

export function xenditCheckoutConfig(clientId: string) {
  const demoClients = process.env.WORKFLOW_XENDIT_DEMO_CLIENT_IDS?.trim()
  // Keep demo clients in test checkout even when its configuration is disabled.
  if (
    process.env.NODE_ENV === "production" &&
    (demoClients === "*" ||
      demoClients?.split(",").some((id) => id.trim() === clientId))
  )
    return xenditConfig("test")
  return xenditConfig()
}

async function fetchXendit(
  apiKey: string,
  path: string,
  body?: object,
  headers?: Record<string, string>,
): Promise<unknown> {
  const payout = /^\/v3\/payouts(?:\/|$)/.test(path)
  let response: Response
  try {
    response = await fetch(`https://api.xendit.co${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
        Accept: "application/json",
        ...(path.startsWith("/v3/") && {
          "api-version": "2024-11-11",
        }),
        ...(body && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(6_000),
    })
  } catch (error) {
    if (payout)
      fail(
        error instanceof Error && error.name === "TimeoutError"
          ? "Xendit payout request timed out. Its outcome is unknown. Check the existing attempt."
          : "Xendit payout could not be reached. Its outcome is unknown. Check the existing attempt.",
        502,
      )
    fail("Xendit checkout is unavailable. Try again.", 502)
  }
  if (!response.ok && !payout)
    fail("Xendit checkout is unavailable. Try again.", 502)
  const payload: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const code = isPlainObject(payload) ? payload.error_code : null
    fail(payoutErrorMessage(response.status, code), 502)
  }
  if (payload === null)
    fail(
      payout
        ? "Xendit returned an unreadable payout response. Check the existing attempt."
        : "Xendit checkout is unavailable. Try again.",
      502,
    )
  return payload
}

export function payoutErrorMessage(status: number, code: unknown) {
  switch (code) {
    case "INVALID_DESTINATION":
    case "ACCOUNT_NAME_MISMATCH":
    case "DESTINATION_MAXIMUM_LIMIT":
      return "Xendit rejected the payout destination. Review its details or limits."
    case "INSUFFICIENT_BALANCE":
      return "Xendit reported insufficient payout balance."
    case "REQUEST_FORBIDDEN_ERROR":
    case "INVALID_MERCHANT_SETTINGS":
      return "Xendit account permissions or payout settings require review."
    case "COMPLIANCE_REJECTED":
    case "SLS_SENDER":
    case "SLS_RECIPIENT":
      return "Xendit reported a payout compliance rejection."
    case "REJECTED_BY_CHANNEL":
      return "The payout channel rejected the request."
    case "TEMPORARY_TRANSFER_ERROR":
    case "SERVER_ERROR":
      return "Xendit reported a temporary payout error. Check the existing attempt."
    case "DUPLICATE_ERROR":
      return "Xendit reported an idempotency conflict. Check the existing attempt."
  }
  if (status === 401 || status === 403)
    return "Xendit payout authentication or permission failed."
  if (status === 429)
    return "Xendit rate limited the payout request. Check the existing attempt later."
  if (status === 400 || status === 422)
    return "Xendit rejected the payout request. Review its configuration."
  return "Xendit returned an unknown payout outcome. Check the existing attempt."
}

export async function requestXendit(
  apiKey: string,
  path: string,
  body?: object,
  headers?: Record<string, string>,
) {
  const payload = await fetchXendit(apiKey, path, body, headers)
  if (!isPlainObject(payload)) fail("Xendit returned an invalid response.", 502)
  return payload
}

export async function xenditSession(
  apiKey: string,
  sessionId?: string,
  body?: object,
): Promise<Record<string, unknown> & { id: string }> {
  const session = await requestXendit(
    apiKey,
    sessionId ? `/sessions/${encodeURIComponent(sessionId)}` : "/sessions",
    body,
  )
  const id = session.payment_session_id
  if (
    !isRecordId(id) ||
    !id.startsWith("ps-") ||
    (sessionId !== undefined && id !== sessionId) ||
    session.session_type !== "PAY" ||
    session.mode !== "PAYMENT_LINK" ||
    session.country !== "PH"
  )
    fail("Xendit returned a different checkout session.", 502)
  return { ...session, id }
}

export type XenditSession = Awaited<ReturnType<typeof xenditSession>>

export function xenditHostedUrl(value: unknown, isTest: boolean) {
  const url = typeof value === "string" ? URL.parse(value) : null
  const allowedOrigins = isTest
    ? ["https://checkout-staging.xendit.co", "https://dev.xen.to"]
    : ["https://checkout.xendit.co", "https://xen.to"]
  if (
    !url ||
    !allowedOrigins.includes(url.origin) ||
    url.username ||
    url.password
  )
    fail("Xendit did not return a checkout URL for this environment.", 502)
  return url.href
}

export async function capturedXenditPayment(
  apiKey: string,
  session: XenditSession,
) {
  if (session.status !== "COMPLETED") return null
  const id = session.payment_id
  if (!isRecordId(id) || !id.startsWith("py-")) return null
  return xenditPayment(apiKey, id)
}

/** A V3 payment as Xendit reports it now; null unless it has succeeded. */
export async function xenditPayment(apiKey: string, id: string) {
  const payment = await requestXendit(
    apiKey,
    `/v3/payments/${encodeURIComponent(id)}`,
  )
  if (payment.payment_id !== id)
    fail("Xendit returned a different payment.", 502)
  if (payment.status !== "SUCCEEDED") return null
  const captures: unknown[] = Array.isArray(payment.captures)
    ? payment.captures
    : []
  const capture =
    captures.length === 1 && isPlainObject(captures[0]) ? captures[0] : null
  return {
    id,
    currency: payment.currency,
    country: payment.country,
    captureMethod: payment.capture_method,
    requestedAmount: payment.request_amount,
    capturedAmount: capture?.capture_amount,
    capturedAt:
      typeof capture?.capture_timestamp === "string"
        ? new Date(capture.capture_timestamp)
        : null,
  }
}

export function requireXenditWebhookToken(
  token: string | undefined,
  secret: string,
) {
  const supplied = Buffer.from(token ?? "")
  const expected = Buffer.from(secret)
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    fail("Invalid Xendit webhook token.", 401)
}

export function parseXenditWebhook(
  body: unknown,
  token: string | undefined,
  secret: string,
) {
  requireXenditWebhookToken(token, secret)
  if (!isPlainObject(body) || typeof body.event !== "string")
    fail("Invalid Xendit webhook body.")
  if (body.event === "refund.succeeded") {
    const refund = isPlainObject(body.data) ? body.data : null
    if (
      !isRecordId(refund?.refund_id) ||
      !refund.refund_id.startsWith("rfd-") ||
      !isRecordId(refund.payment_id) ||
      !refund.payment_id.startsWith("py-")
    )
      fail("Invalid Xendit refund notification.")
    return {
      type: "refund" as const,
      id: refund.refund_id,
      paymentId: refund.payment_id,
    }
  }
  if (
    body.event !== "payment_session.completed" &&
    body.event !== "payment_session.expired"
  )
    return null
  // The dashboard's Test and save payload uses id instead.
  const sessionId = isPlainObject(body.data)
    ? (body.data.payment_session_id ?? body.data.id)
    : null
  if (!isRecordId(sessionId) || !sessionId.startsWith("ps-"))
    fail("Invalid Xendit webhook checkout session.")
  return {
    type: "session" as const,
    id: sessionId,
    expired: body.event === "payment_session.expired",
  }
}

export async function getXenditRefund(
  apiKey: string,
  id: string,
  paymentId: string,
) {
  const refund = await requestXendit(
    apiKey,
    `/v3/refunds/${encodeURIComponent(id)}`,
  )
  if (refund.refund_id !== id || refund.payment_id !== paymentId)
    fail("Xendit returned a different refund.", 502)
  if (refund.status !== "SUCCEEDED")
    fail("Xendit refund confirmation is still pending.", 503)
  const refundedAt = new Date(
    typeof refund.updated === "string" ? refund.updated : "",
  )
  if (
    !Number.isFinite(refundedAt.valueOf()) ||
    typeof refund.amount !== "number" ||
    !Number.isFinite(refund.amount)
  )
    fail("Xendit returned invalid refund details.", 502)
  return { currency: refund.currency, amount: refund.amount, refundedAt }
}

/**
 * Every refund Xendit holds for a V3 payment, in any status (PENDING,
 * SUCCEEDED or FAILED), including refunds whose webhooks never arrived.
 */
export async function listXenditRefunds(apiKey: string, paymentId: string) {
  const payload = await fetchXendit(
    apiKey,
    `/v3/refunds?${new URLSearchParams({ payment_id: paymentId })}`,
  )
  // Documented as a bare array; a paged { data } envelope is accepted only
  // when it is complete.
  const entries: unknown[] | null = Array.isArray(payload)
    ? payload
    : isPlainObject(payload) &&
        Array.isArray(payload.data) &&
        payload.has_more !== true
      ? payload.data
      : null
  if (!entries) fail("Xendit returned an invalid response.", 502)
  return entries.map((refund) => {
    if (
      !isPlainObject(refund) ||
      !isRecordId(refund.refund_id) ||
      !refund.refund_id.startsWith("rfd-") ||
      refund.payment_id !== paymentId
    )
      fail("Xendit returned a different refund.", 502)
    const refundedAt = new Date(
      typeof refund.updated === "string" ? refund.updated : "",
    )
    if (
      typeof refund.status !== "string" ||
      typeof refund.amount !== "number" ||
      !Number.isFinite(refund.amount) ||
      (refund.status === "SUCCEEDED" && !Number.isFinite(refundedAt.valueOf()))
    )
      fail("Xendit returned invalid refund details.", 502)
    return {
      id: refund.refund_id,
      status: refund.status,
      currency: refund.currency,
      amount: refund.amount,
      refundedAt,
    }
  })
}
