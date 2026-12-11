import { createHash, createHmac } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import {
  requestXendit,
  requireXenditWebhookToken,
} from "../request-workflow/xendit-client.js"
import { decryptPayrollDestination } from "./payroll-destination-encryption.js"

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
    wallet !== "09000000000"
  )
    return null
  return { apiKey, token, wallet }
}

export const sandboxStatuses = new Set([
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

const attemptPrefix = "payroll-test-attempt-"
const retryableStatuses = new Set(["FAILED", "REJECTED"])
export function payrollPayoutInternalStatus(status: string) {
  if (status === "SUCCEEDED") return "SUCCEEDED"
  if (status === "REVERSED") return "REVERSED"
  if (["FAILED", "REJECTED", "CANCELLED", "EXPIRED"].includes(status))
    return "FAILED"
  if (["ROUTING", "READY", "LOCKED"].includes(status)) return "PROCESSING"
  return "PENDING"
}
export function canRetryPayrollPayout(status: string) {
  return retryableStatuses.has(status)
}

export function attemptRequestHash(
  config: Config,
  destinationId: string,
  amount: Prisma.Decimal,
) {
  return createHmac("sha256", config.apiKey)
    .update(JSON.stringify([destinationId, amount.toFixed(2), config.wallet]))
    .digest("hex")
}

async function recordAttempt(
  id: string,
  payload: Record<string, unknown>,
  event?: { id: string; name: string },
  expectedProviderId?: string,
) {
  const { payout_id: providerId, status, updated } = payload
  const providerUpdatedAt = new Date(typeof updated === "string" ? updated : "")
  const db = getPrisma()!
  const lookup = await db.payrollXenditAttempt.findUniqueOrThrow({
    where: { id },
    select: { payout: { select: { item: { select: { batchId: true } } } } },
  })
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${lookup.payout.item.batchId}))`
    const attempt = await tx.payrollXenditAttempt.findUniqueOrThrow({
      where: { id },
    })
    if (
      !isRecordId(providerId) ||
      !providerId.startsWith("po-") ||
      (expectedProviderId && expectedProviderId !== providerId) ||
      (attempt.providerId && attempt.providerId !== providerId) ||
      payload.reference_id !== attemptPrefix + id ||
      payload.destination_currency !== "PHP" ||
      payload.destination_amount !== attempt.amount.mul(100).toNumber() ||
      typeof status !== "string" ||
      !sandboxStatuses.has(status) ||
      !Number.isFinite(providerUpdatedAt.getTime())
    ) {
      fail(502, "Xendit returned a different or invalid sandbox payout")
    }
    if (event) {
      await tx.payrollXenditWebhookEvent.createMany({
        data: [
          { id: event.id, attemptId: id, event: event.name, providerUpdatedAt },
        ],
        skipDuplicates: true,
      })
    }
    const failureCode =
      typeof payload.failure_code === "string" &&
      /^[A-Z_]{1,80}$/.test(payload.failure_code)
        ? payload.failure_code
        : null
    const changed = await tx.payrollXenditAttempt.updateMany({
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
      data: { providerId, status, providerUpdatedAt, failureCode },
    })
    if (changed.count) {
      const newest = await tx.payrollXenditAttempt.findFirst({
        where: { payoutId: attempt.payoutId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      })
      if (newest?.id === id)
        await tx.payrollXenditPayout.update({
          where: { id: attempt.payoutId },
          data: { providerId, status, providerUpdatedAt },
        })
    }
    const current = await tx.payrollXenditAttempt.findUniqueOrThrow({
      where: { id },
      select: { id: true, providerId: true, status: true, failureCode: true },
    })
    return current
  })
}

export async function refreshAttempt(
  config: Config,
  id: string,
  providerId: string,
  event?: { id: string; name: string },
) {
  const payload = await requestXendit(
    config.apiKey,
    `/v3/payouts/${encodeURIComponent(providerId)}`,
    undefined,
    version,
  )
  return recordAttempt(id, payload, event, providerId)
}

export async function sendPayrollAttempt(config: Config, id: string) {
  const db = getPrisma()!
  const initial = await db.payrollXenditAttempt.findUniqueOrThrow({
    where: { id },
    include: { destination: true },
  })
  if (initial.providerId) return refreshAttempt(config, id, initial.providerId)
  const payload = await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${initial.destination.employeeId}))`
      const attempt = await tx.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
        include: {
          destination: true,
          payout: { include: { item: { include: { payrollItem: true } } } },
        },
      })
      if (
        attempt.providerId ||
        attempt.destination.status !== "APPROVED" ||
        attempt.destination.employeeId !==
          attempt.payout.item.payrollItem.employeeId
      )
        fail(409, "The approved payout destination is no longer available")
      if (
        attempt.requestHash !==
        attemptRequestHash(config, attempt.destinationId, attempt.amount)
      )
        fail(
          409,
          "Restore the original sandbox configuration before resolving this payout",
        )
      const destination = attempt.destination
      const marker = decryptPayrollDestination(
        {
          version: destination.keyVersion,
          nonce: destination.nonce,
          ciphertext: destination.ciphertext,
          tag: destination.tag,
        },
        destination.employeeId,
        destination.id,
      )
      const channel = destination.channel
      if (!(
        (channel === "PH_GCASH" && /^TEST-GCASH-\d{4}$/.test(marker)) ||
        (channel === "PH_BPI" && /^TEST-BPI-\d{4}$/.test(marker))
      ))
        fail(409, "The approved destination is not a supported test fixture")
      const account = channel === "PH_GCASH" ? config.wallet : "121212"
      return requestXendit(
        config.apiKey,
        "/v3/payouts",
        {
          reference_id: attemptPrefix + id,
          recipient: {
            type: "INDIVIDUAL",
            given_name: "Payroll",
            surname: "Sandbox",
            relationship: "EMPLOYEE",
            ...(channel === "PH_GCASH"
              ? {
                  details: { personal_mobile_number: `+63${account.slice(1)}` },
                }
              : {}),
            account_details: {
              currency: "PHP",
              account_country: "PH",
              account_holder_name: "Payroll Sandbox",
              account_number: account,
              routing_type_1: channel === "PH_GCASH" ? "WALLET" : "BANK",
              routing_value_1: channel,
            },
          },
          payout_details: {
            source_currency: "PHP",
            source_amount: attempt.amount.mul(100).toNumber(),
            destination_currency: "PHP",
          },
          source_of_fund: "BUSINESS_REVENUE",
          purpose_code: "SALARY",
          description: "Payroll sandbox test",
        },
        { ...version, "idempotency-key": id },
      )
    },
    { timeout: 20000 },
  )
  return recordAttempt(id, payload)
}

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
  if (!/^v3_payout\.[a-z_]{1,40}$/.test(body.event))
    fail(400, "Invalid Xendit payout webhook event")
  const data = isPlainObject(body.data) ? body.data : null
  if (
    typeof data?.reference_id === "string" &&
    data.reference_id.startsWith(attemptPrefix)
  ) {
    const id = data.reference_id.slice(attemptPrefix.length)
    const providerId = data.payout_id
    if (
      !isUuidV4(id) ||
      !isRecordId(providerId) ||
      !providerId.startsWith("po-")
    )
      fail(400, "Invalid Xendit payout reference")
    const attempt = await getPrisma()!.payrollXenditAttempt.findUnique({
      where: { id },
      select: { id: true },
    })
    if (!attempt) return
    const eventId = createHash("sha256")
      .update(
        JSON.stringify([
          id,
          providerId,
          body.event,
          body.created ?? data.updated ?? null,
        ]),
      )
      .digest("hex")
    await refreshAttempt(config, id, providerId, {
      id: eventId,
      name: body.event,
    })
    return
  }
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
