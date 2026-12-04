import { timingSafeEqual } from "node:crypto"
import { isPlainObject, isRecordId } from "../../shared/validation.js"
import { fail } from "./workflow.validation.js"

function isTestEnvironment() {
  return (
    process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
  )
}

export function xenditTestConfig() {
  const apiKey = process.env.XENDIT_TEST_SECRET_KEY?.trim()
  const webhookToken = process.env.XENDIT_TEST_WEBHOOK_TOKEN?.trim()
  const publicUrl = URL.parse(process.env.XENDIT_TEST_PUBLIC_API_ORIGIN || "")
  const webUrl = URL.parse(process.env.WEB_ORIGIN || "http://localhost:5173")
  if (
    !isTestEnvironment() ||
    process.env.WORKFLOW_XENDIT_TEST_ENABLED !== "true" ||
    !apiKey?.startsWith("xnd_development_") ||
    apiKey.length <= "xnd_development_".length ||
    !webhookToken ||
    publicUrl?.protocol !== "https:" ||
    publicUrl.username ||
    publicUrl.password ||
    !webUrl ||
    !["http:", "https:"].includes(webUrl.protocol) ||
    webUrl.username ||
    webUrl.password
  )
    return null
  return {
    apiKey,
    webhookToken,
    publicApiOrigin: publicUrl.origin,
    webOrigin: webUrl.origin,
  }
}

async function requestXendit(apiKey: string, path: string, body?: object) {
  let payload: unknown
  try {
    const response = await fetch(`https://api.xendit.co${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
        Accept: "application/json",
        ...(path.startsWith("/v3/payments/") && {
          "api-version": "2024-11-11",
        }),
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(6_000),
    })
    if (!response.ok) fail("Xendit checkout is unavailable. Try again.", 502)
    payload = await response.json()
  } catch {
    fail("Xendit checkout is unavailable. Try again.", 502)
  }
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

export function xenditHostedUrl(value: unknown) {
  const url = typeof value === "string" ? URL.parse(value) : null
  if (
    !url ||
    !["https://checkout-staging.xendit.co", "https://dev.xen.to"].includes(
      url.origin,
    ) ||
    url.username ||
    url.password
  )
    fail("Xendit did not return a test checkout URL.", 502)
  return url.href
}

export async function capturedXenditPayment(
  apiKey: string,
  session: XenditSession,
) {
  if (session.status !== "COMPLETED") return null
  const id = session.payment_id
  if (!isRecordId(id) || !id.startsWith("py-")) return null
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
  }
}

export function xenditWebhookSessionId(
  body: unknown,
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
  if (!isPlainObject(body) || typeof body.event !== "string")
    fail("Invalid Xendit webhook body.")
  if (body.event !== "payment_session.completed") return null
  // The dashboard's Test and save payload uses id instead.
  const sessionId = isPlainObject(body.data)
    ? (body.data.payment_session_id ?? body.data.id)
    : null
  if (!isRecordId(sessionId) || !sessionId.startsWith("ps-"))
    fail("Invalid Xendit webhook checkout session.")
  return sessionId
}
