import { createHmac } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import {
  requestXendit,
  requireXenditWebhookToken,
} from "../request-workflow/xendit-client.js"

export const livePayrollDisbursements = {
  enabled: false,
  reason: "Live payroll disbursements are unavailable.",
} as const

export function payrollXenditConfig() {
  if (
    !["development", "test"].includes(process.env.NODE_ENV ?? "") ||
    process.env.PAYROLL_XENDIT_TEST_ENABLED !== "true"
  )
    return null
  const apiKey = process.env.XENDIT_TEST_SECRET_KEY?.trim()
  const token = process.env.XENDIT_TEST_WEBHOOK_TOKEN?.trim()
  const wallet = process.env.PAYROLL_XENDIT_TEST_WALLET?.trim()
  if (
    !apiKey ||
    !/^xnd_development_.+/.test(apiKey) ||
    !token ||
    !wallet ||
    !/^09\d{9}$/.test(wallet)
  )
    return null
  return { apiKey, token, wallet }
}

const sandboxStatuses = new Set([
  "ACCEPTED",
  "PENDING_COMPLIANCE_ASSESSMENT",
  "REJECTED",
  "ROUTING",
  "REQUESTED",
  "READY",
  "LOCKED",
  "EXPIRED",
  "FAILED",
  "SUCCEEDED",
  "CANCELLED",
  "REVERSED",
])
const version = { "api-version": "2025-09-01" }
const referencePrefix = "payroll-test-"
type Config = NonNullable<ReturnType<typeof payrollXenditConfig>>

export function payrollPayoutRequestHash(
  config: Config,
  amount: Prisma.Decimal,
) {
  return createHmac("sha256", config.apiKey)
    .update(`${config.wallet}:${amount.toFixed(2)}`)
    .digest("hex")
}

function payoutView(payout: { providerId: string | null; status: string }) {
  return { providerId: payout.providerId, status: payout.status }
}

async function recordPayout(
  id: string,
  payload: Record<string, unknown>,
  expectedProviderId?: string,
) {
  const { payout_id: providerId, status, updated } = payload
  const providerUpdatedAt = new Date(typeof updated === "string" ? updated : "")
  const db = getPrisma()!
  const payout = await db.payrollXenditPayout.findUniqueOrThrow({
    where: { id },
    include: { item: { select: { amount: true } } },
  })
  if (
    !isRecordId(providerId) ||
    !providerId.startsWith("po-") ||
    (expectedProviderId && providerId !== expectedProviderId) ||
    (payout.providerId && payout.providerId !== providerId) ||
    payload.reference_id !== referencePrefix + id ||
    payload.destination_currency !== "PHP" ||
    payload.destination_amount !== payout.item.amount.mul(100).toNumber() ||
    typeof status !== "string" ||
    !sandboxStatuses.has(status) ||
    !Number.isFinite(providerUpdatedAt.getTime())
  )
    fail(502, "Xendit returned a different or invalid sandbox payout")
  await db.payrollXenditPayout.updateMany({
    where: {
      id,
      AND: [
        { OR: [{ providerId: null }, { providerId }] },
        {
          OR: [
            { providerUpdatedAt: null },
            { providerUpdatedAt: { lt: providerUpdatedAt } },
          ],
        },
      ],
    },
    data: { providerId, status, providerUpdatedAt },
  })
  return payoutView(
    await db.payrollXenditPayout.findUniqueOrThrow({ where: { id } }),
  )
}

async function refreshPayout(config: Config, id: string, providerId: string) {
  const payload = await requestXendit(
    config.apiKey,
    `/v3/payouts/${encodeURIComponent(providerId)}`,
    undefined,
    version,
  )
  return recordPayout(id, payload, providerId)
}

export async function submitSandboxPayrollPayout(
  config: Config,
  payout: { id: string; providerId: string | null; requestHash: string },
  amount: Prisma.Decimal,
) {
  if (payout.providerId)
    return refreshPayout(config, payout.id, payout.providerId)
  if (payout.requestHash !== payrollPayoutRequestHash(config, amount))
    fail(
      409,
      "Restore the original sandbox payout configuration before retrying",
    )
  const payload = await requestXendit(
    config.apiKey,
    "/v3/payouts",
    {
      reference_id: referencePrefix + payout.id,
      recipient: {
        type: "INDIVIDUAL",
        given_name: "Payroll",
        surname: "Sandbox",
        relationship: "EMPLOYEE",
        details: { personal_mobile_number: `+63${config.wallet.slice(1)}` },
        account_details: {
          currency: "PHP",
          account_country: "PH",
          account_holder_name: "Payroll Sandbox",
          account_number: config.wallet,
          routing_type_1: "WALLET",
          routing_value_1: "PH_GCASH",
        },
      },
      payout_details: {
        source_currency: "PHP",
        source_amount: amount.mul(100).toNumber(),
        destination_currency: "PHP",
      },
      source_of_fund: "BUSINESS_REVENUE",
      purpose_code: "SALARY",
      description: "Payroll sandbox test",
    },
    { ...version, "idempotency-key": payout.id },
  )
  return recordPayout(payout.id, payload)
}

export async function processSandboxPayrollWebhook(
  body: unknown,
  token?: string,
) {
  const config = payrollXenditConfig()
  if (!config) fail(403, "Xendit sandbox payroll is disabled")
  requireXenditWebhookToken(token, config.token)
  if (!isPlainObject(body) || typeof body.event !== "string")
    fail(400, "Invalid Xendit payout webhook")
  if (!body.event.startsWith("v3_payout.")) return
  const data = isPlainObject(body.data) ? body.data : null
  if (
    typeof data?.reference_id !== "string" ||
    !data.reference_id.startsWith(referencePrefix)
  )
    return
  const id = data.reference_id.slice(referencePrefix.length)
  const providerId = data.payout_id
  if (!isUuidV4(id) || !isRecordId(providerId) || !providerId.startsWith("po-"))
    fail(400, "Invalid Xendit payout reference")
  const payout = await getPrisma()!.payrollXenditPayout.findUnique({
    where: { id },
  })
  if (payout) await refreshPayout(config, id, providerId)
}
