import { createHash, createHmac, randomUUID } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject, isRecordId, isUuidV4 } from "../../shared/validation.js"
import {
  requestXendit,
  requireXenditWebhookToken,
} from "../request-workflow/xendit-client.js"
import { decryptPayrollDestination } from "./payroll-destination-encryption.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import {
  lockPayrollPaymentRun,
  requirePayrollAllocationCapacity,
} from "./payroll-payment-allocation.js"
import {
  eligibleResidualPayout,
  isResidualPayoutAttempt,
} from "./payroll-residual-payout.js"

export const livePayrollDisbursements = {
  enabled: false,
  reason: "Live payroll disbursements are unavailable.",
} as const

export function payrollNewDispatchPaused() {
  return process.env.PAYROLL_XENDIT_PAUSE_NEW_DISPATCH === "true"
}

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
  "PENDING_COMPLIANCE",
  "COMPLIANCE_REJECTED",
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
export const payrollWebhookReviewStates = [
  "INVESTIGATE_AMOUNT",
  "INVESTIGATE_CURRENCY",
]

export async function requirePayrollProviderReviewCleared(
  tx: Prisma.TransactionClient,
  attempts: { id: string; providerId: string | null }[],
) {
  const businessId = process.env.PAYROLL_XENDIT_TEST_BUSINESS_ID?.trim()
  const evidence = await tx.payrollXenditWebhookEvent.findFirst({
    where: {
      OR: attempts.flatMap(({ id: attemptId, providerId }) => [
        { attemptId, processingState: { in: payrollWebhookReviewStates } },
        {
          processingState: "PENDING",
          evidence: {
            path: ["reference_id"],
            equals: attemptPrefix + attemptId,
          },
        },
        ...(providerId && businessId
          ? [
              {
                attemptId: null,
                event: "v3_payout.succeeded",
                AND: [
                  { evidence: { path: ["payout_id"], equals: providerId } },
                  { evidence: { path: ["business_id"], equals: businessId } },
                ],
              },
            ]
          : []),
      ]),
    },
    select: { id: true },
  })
  if (evidence)
    fail(
      409,
      "Provider payment evidence requires Finance review before another dispatch",
    )
}

export function payrollPayoutInternalStatus(status: string) {
  if (status === "SUCCEEDED") return "SUCCEEDED"
  if (status === "REVERSED") return "REVERSED"
  if (
    [
      "FAILED",
      "REJECTED",
      "COMPLIANCE_REJECTED",
      "CANCELLED",
      "EXPIRED",
    ].includes(status)
  )
    return "FAILED"
  if (["ROUTING", "READY", "LOCKED"].includes(status)) return "PROCESSING"
  return "PENDING"
}
export function canRetryPayrollPayout(
  status: string,
  failureCode: string | null,
) {
  // Unknown failures and compliance or destination rejections require review.
  // A missing provider code is not evidence that a new payout is safe.
  return status === "FAILED" && failureCode === "TEMPORARY_TRANSFER_ERROR"
}

export function payrollRetryDelayMs() {
  const hours = Number(process.env.PAYROLL_XENDIT_RETRY_DELAY_HOURS ?? "1")
  if (!Number.isFinite(hours) || hours < 1 || hours > 3)
    fail(503, "Payroll retry delay must be between one and three hours")
  return hours * 3_600_000
}

const terminalStatuses = new Set([
  "SUCCEEDED",
  "FAILED",
  "REJECTED",
  "COMPLIANCE_REJECTED",
  "CANCELLED",
  "EXPIRED",
  "REVERSED",
])

export function canApplyPayrollPayoutStatus(previous: string, next: string) {
  if (!sandboxStatuses.has(next)) return false
  if (previous === next) return true
  if (previous === "SUCCEEDED") return next === "REVERSED"
  if (next === "REVERSED") return false
  return !terminalStatuses.has(previous)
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
  claimToken?: string,
  processingTx?: Prisma.TransactionClient,
) {
  const { payout_id: providerId, status, updated } = payload
  const providerUpdatedAt = new Date(typeof updated === "string" ? updated : "")
  const db = getPrisma()!
  const lookup = await (
    processingTx ?? db
  ).payrollXenditAttempt.findUniqueOrThrow({
    where: { id },
    select: {
      payout: {
        select: {
          item: {
            select: {
              batchId: true,
              batch: { select: { calculation: { select: { runId: true } } } },
            },
          },
        },
      },
    },
  })
  const apply = async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${lookup.payout.item.batchId}))`
    await lockPayrollPaymentRun(tx, lookup.payout.item.batch.calculation.runId)
    const attempt = await tx.payrollXenditAttempt.findUniqueOrThrow({
      where: { id },
    })
    if (claimToken) {
      const fenced = await tx.$executeRaw`
        UPDATE "PayrollXenditAttempt" SET "claimToken" = NULL, "claimExpiresAt" = NULL
        WHERE id = ${id}::uuid AND "claimToken" = ${claimToken}::uuid
          AND "claimExpiresAt" > clock_timestamp()
      `
      if (!fenced) fail(409, "Payout processing claim expired")
    }
    if (
      !isRecordId(providerId) ||
      !providerId.startsWith("po-") ||
      (expectedProviderId && expectedProviderId !== providerId) ||
      (attempt.providerId && attempt.providerId !== providerId) ||
      payload.reference_id !== attemptPrefix + id ||
      payload.destination_currency !== "PHP" ||
      payload.destination_amount !== attempt.amount.mul(100).toNumber() ||
      (payload.source_currency !== undefined &&
        payload.source_currency !== "PHP") ||
      (payload.source_amount !== undefined &&
        payload.source_amount !== attempt.amount.mul(100).toNumber()) ||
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
    const changed = canApplyPayrollPayoutStatus(attempt.status, status)
      ? await tx.payrollXenditAttempt.updateMany({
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
      : { count: 0 }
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
  }
  return processingTx ? apply(processingTx) : db.$transaction(apply)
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

export function buildPayrollAttemptRequest(
  config: Config,
  id: string,
  channel: string,
  amount: Prisma.Decimal,
) {
  if (!["PH_GCASH", "PH_BPI"].includes(channel))
    fail(409, "Unsupported sandbox destination")
  const account = channel === "PH_GCASH" ? config.wallet : "121212"
  return {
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
      source_amount: amount.mul(100).toNumber(),
      destination_currency: "PHP",
    },
    source_of_fund: "BUSINESS_REVENUE",
    purpose_code: "SALARY",
    description: "Payroll sandbox test",
  }
}

export function payrollAttemptPayloadHash(
  config: Config,
  destinationId: string,
  payload: string,
) {
  return createHmac("sha256", config.apiKey)
    .update(JSON.stringify([destinationId, config.wallet, payload]))
    .digest("hex")
}

export async function sendPayrollAttempt(config: Config, id: string) {
  const db = getPrisma()!
  const claimToken = randomUUID()
  const initial = await db.payrollXenditAttempt.findUniqueOrThrow({
    where: { id },
    include: {
      destination: true,
      payout: {
        select: {
          item: {
            select: {
              batchId: true,
              batch: { select: { calculation: { select: { runId: true } } } },
            },
          },
        },
      },
    },
  })
  if (initial.providerId) return refreshAttempt(config, id, initial.providerId)
  const prepared = await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${initial.payout.item.batchId}))`
      const runId = initial.payout.item.batch.calculation.runId
      await lockPayrollPaymentRun(tx, runId)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${initial.destination.employeeId}))`
      const attempt = await tx.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
        include: {
          destination: true,
          payout: { include: { item: { include: { payrollItem: true } } } },
        },
      })
      if (attempt.providerId) return { providerId: attempt.providerId } as const
      const lineage = await tx.payrollXenditAttempt.findMany({
        where: { payoutId: attempt.payoutId },
        select: { id: true, providerId: true },
      })
      const residual = isResidualPayoutAttempt(
        attempt,
        attempt.payout.item.amount,
      )
      if (residual) {
        await requirePayrollProviderReviewCleared(tx, [attempt])
        const batch = await tx.payrollDisbursementBatch.findFirst({
          where: {
            id: attempt.payout.item.batchId,
            status: "BLOCKED",
            calculation: {
              is: {
                ...approvedSnapshotWhere,
                runId,
                run: { status: "APPROVED" },
              },
            },
          },
          select: { id: true },
        })
        if (
          !batch ||
          !(await eligibleResidualPayout(tx, attempt.payoutId, id)).eq(
            attempt.amount,
          )
        )
          fail(
            409,
            "Residual authorization no longer matches the outstanding obligation",
          )
      } else await requirePayrollProviderReviewCleared(tx, lineage)
      if (
        attempt.destination.status !== "APPROVED" ||
        attempt.destination.environment !== "XENDIT_TEST" ||
        attempt.currency !== "PHP" ||
        (!residual && !attempt.amount.eq(attempt.payout.item.amount)) ||
        attempt.destination.employeeId !==
          attempt.payout.item.payrollItem.employeeId
      )
        fail(409, "The approved payout destination is no longer available")
      if (
        attempt.requestHash !==
        (attempt.requestPayload === null
          ? attemptRequestHash(config, attempt.destinationId, attempt.amount)
          : payrollAttemptPayloadHash(
              config,
              attempt.destinationId,
              attempt.requestPayload,
            ))
      )
        fail(
          409,
          "Restore the original sandbox configuration before resolving this payout",
        )
      await requirePayrollAllocationCapacity(
        tx,
        attempt.payout.item.payrollItemId,
        attempt.amount,
        id,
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
      const request = attempt.requestPayload
        ? (JSON.parse(attempt.requestPayload) as Record<string, unknown>)
        : buildPayrollAttemptRequest(config, id, channel, attempt.amount)
      const claimed = await tx.$executeRaw`
        UPDATE "PayrollXenditAttempt"
        SET "claimToken" = ${claimToken}::uuid,
            "firstDispatchAt" = COALESCE("firstDispatchAt", clock_timestamp()),
            "claimExpiresAt" = clock_timestamp() + interval '60 seconds'
        WHERE id = ${id}::uuid AND "providerId" IS NULL
          AND (NOT ${payrollNewDispatchPaused()} OR "firstDispatchAt" IS NOT NULL)
          AND ("nextDispatchAt" IS NULL OR "nextDispatchAt" <= clock_timestamp())
          AND ("claimExpiresAt" IS NULL OR "claimExpiresAt" <= clock_timestamp())
          AND ("nextDispatchAt" IS NULL OR "firstDispatchAt" IS NULL
               OR "firstDispatchAt" > clock_timestamp() - interval '15 minutes')
      `
      if (!claimed)
        fail(
          409,
          "Payout attempt is processing or requires provider investigation",
        )
      return { request } as const
    },
    { timeout: 20000 },
  )
  if ("providerId" in prepared && prepared.providerId)
    return refreshAttempt(config, id, prepared.providerId)
  try {
    const payload = await requestXendit(
      config.apiKey,
      "/v3/payouts",
      prepared.request,
      {
        ...version,
        "idempotency-key": id,
      },
    )
    return await recordAttempt(id, payload, undefined, undefined, claimToken)
  } finally {
    await db.$executeRaw`
      UPDATE "PayrollXenditAttempt" SET "claimToken" = NULL, "claimExpiresAt" = NULL
      WHERE id = ${id}::uuid AND "claimToken" = ${claimToken}::uuid
    `
  }
}

export function payrollPayoutRequestHash(
  config: Config,
  amount: Prisma.Decimal,
) {
  return createHmac("sha256", config.apiKey)
    .update(`${config.wallet}:${amount.toFixed(2)}`)
    .digest("hex")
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
    !/^v3_payout\.[a-z_]{1,40}$/.test(body.event) ||
    !data ||
    !isRecordId(body.business_id) ||
    !isRecordId(data.payout_id) ||
    !data.payout_id.startsWith("po-") ||
    (data.reference_id != null && !isRecordId(data.reference_id)) ||
    typeof data.status !== "string" ||
    !/^[A-Z_]{1,80}$/.test(data.status) ||
    typeof body.created !== "string" ||
    !Number.isFinite(Date.parse(body.created)) ||
    typeof data.updated !== "string" ||
    !Number.isFinite(Date.parse(data.updated)) ||
    !Number.isSafeInteger(data.destination_amount) ||
    typeof data.destination_currency !== "string" ||
    !/^[A-Z]{3}$/.test(data.destination_currency) ||
    (data.source_amount !== undefined &&
      !Number.isSafeInteger(data.source_amount)) ||
    (data.source_currency !== undefined &&
      (typeof data.source_currency !== "string" ||
        !/^[A-Z]{3}$/.test(data.source_currency)))
  )
    fail(400, "Invalid Xendit payout webhook evidence")

  const evidence = {
    business_id: body.business_id,
    created: body.created,
    payout_id: data.payout_id,
    ...(typeof data.reference_id === "string" && {
      reference_id: data.reference_id,
    }),
    status: data.status,
    updated: data.updated,
    destination_amount: Number(data.destination_amount),
    destination_currency: data.destination_currency,
    ...(typeof data.source_amount === "number" && {
      source_amount: data.source_amount,
    }),
    ...(typeof data.source_currency === "string" && {
      source_currency: data.source_currency,
    }),
    ...(typeof data.failure_code === "string" &&
      /^[A-Z_]{1,80}$/.test(data.failure_code) && {
        failure_code: data.failure_code,
      }),
  }
  const id = createHash("sha256")
    .update(JSON.stringify([body.event, evidence]))
    .digest("hex")
  await getPrisma()!.payrollXenditWebhookEvent.createMany({
    data: [
      {
        id,
        event: body.event,
        evidence,
        processingState: "PENDING",
        providerUpdatedAt: new Date(data.updated),
      },
    ],
    skipDuplicates: true,
  })
}

const webhookStatuses: Record<string, readonly string[]> = {
  "v3_payout.succeeded": ["SUCCEEDED"],
  "v3_payout.failed": ["FAILED"],
  "v3_payout.reversed": ["REVERSED"],
  "v3_payout.rejected": ["REJECTED", "COMPLIANCE_REJECTED"],
  "v3_payout.pending_compliance": [
    "PENDING_COMPLIANCE_ASSESSMENT",
    "PENDING_COMPLIANCE",
  ],
}

export async function processNextPayrollWebhook() {
  const config = payrollXenditConfig()
  if (!config) return
  const db = getPrisma()!
  const leaseUntil = new Date(Date.now() + 30_000)
  const acquired = await db.$transaction(async (tx) => {
    const [webhookClaim] = await tx.$queryRaw<{ id: string }[]>`
      WITH candidate AS (
        SELECT id FROM "PayrollXenditWebhookEvent"
        WHERE "processingState" = 'PENDING' AND "nextProcessAt" <= clock_timestamp()
        ORDER BY "nextProcessAt", id LIMIT 1 FOR UPDATE SKIP LOCKED
      )
      UPDATE "PayrollXenditWebhookEvent" AS event
      SET "nextProcessAt" = ${leaseUntil}
      FROM candidate WHERE event.id = candidate.id
      RETURNING event.id
    `
    return { webhookClaim }
  })
  if (!acquired.webhookClaim) return
  await db.$transaction(async (tx) => {
    const [claim] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "PayrollXenditWebhookEvent" WHERE id = ${acquired.webhookClaim.id}
        AND "processingState" = 'PENDING' AND "nextProcessAt" = ${leaseUntil}
        AND "nextProcessAt" > clock_timestamp() FOR UPDATE
    `
    if (!claim) return
    const event = await tx.payrollXenditWebhookEvent.findUniqueOrThrow({
      where: { id: claim.id },
    })
    const finish = (processingState: string, attemptId?: string) =>
      tx.payrollXenditWebhookEvent.update({
        where: { id: event.id },
        data: { processingState, attemptId },
      })
    const data = event.evidence
    const businessId = process.env.PAYROLL_XENDIT_TEST_BUSINESS_ID?.trim()
    if (!isPlainObject(data)) return finish("INVESTIGATE_EVIDENCE")
    if (!businessId || data.business_id !== businessId)
      return finish("INVESTIGATE_BUSINESS")
    if (
      typeof data.status !== "string" ||
      !webhookStatuses[event.event]?.includes(data.status)
    )
      return finish("INVESTIGATE_EVENT_STATUS")
    if (typeof data.reference_id !== "string")
      return finish("INVESTIGATE_MISSING_ATTEMPT")
    if (!data.reference_id.startsWith(attemptPrefix)) {
      if (!data.reference_id.startsWith(referencePrefix))
        return finish("INVESTIGATE_REFERENCE")
      const id = data.reference_id.slice(referencePrefix.length)
      if (!isUuidV4(id) || !isRecordId(data.payout_id))
        return finish("INVESTIGATE_LEGACY_REFERENCE")
      const payout = await tx.payrollXenditPayout.findUnique({
        where: { id },
        include: { item: true, _count: { select: { attempts: true } } },
      })
      if (
        !payout ||
        payout._count.attempts ||
        payout.providerId !== data.payout_id ||
        payout.requestHash !==
          payrollPayoutRequestHash(config, payout.item.amount)
      )
        return finish("INVESTIGATE_LEGACY_REFERENCE")
      if (
        data.destination_currency !== "PHP" ||
        (data.source_currency !== undefined && data.source_currency !== "PHP")
      )
        return finish("INVESTIGATE_CURRENCY")
      const amount = payout.item.amount.mul(100).toNumber()
      if (
        data.destination_amount !== amount ||
        (data.source_amount !== undefined && data.source_amount !== amount)
      )
        return finish("INVESTIGATE_AMOUNT")
      return finish("INVESTIGATE_LEGACY_REFERENCE")
    }
    const id = data.reference_id.slice(attemptPrefix.length)
    if (!isUuidV4(id)) return finish("INVESTIGATE_REFERENCE")
    const lookup = await tx.payrollXenditAttempt.findUnique({
      where: { id },
      select: {
        payout: {
          select: {
            item: {
              select: {
                batchId: true,
                batch: { select: { calculation: { select: { runId: true } } } },
              },
            },
          },
        },
      },
    })
    if (!lookup) return finish("INVESTIGATE_UNKNOWN_ATTEMPT")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${lookup.payout.item.batchId}))`
    await lockPayrollPaymentRun(tx, lookup.payout.item.batch.calculation.runId)
    const attempt = await tx.payrollXenditAttempt.findUniqueOrThrow({
      where: { id },
      include: {
        destination: true,
        payout: { include: { item: { include: { payrollItem: true } } } },
      },
    })
    const amount = attempt.amount.mul(100).toNumber()
    if (
      attempt.destination.environment !== "XENDIT_TEST" ||
      attempt.destination.employeeId !==
        attempt.payout.item.payrollItem.employeeId
    )
      return finish("INVESTIGATE_DESTINATION", id)
    if (
      !isRecordId(data.payout_id) ||
      !data.payout_id.startsWith("po-") ||
      (attempt.providerId && attempt.providerId !== data.payout_id)
    )
      return finish("INVESTIGATE_PROVIDER_REFERENCE")
    if (
      attempt.currency !== "PHP" ||
      data.destination_currency !== "PHP" ||
      (data.source_currency !== undefined && data.source_currency !== "PHP")
    )
      return finish("INVESTIGATE_CURRENCY", id)
    if (
      (!attempt.amount.eq(attempt.payout.item.amount) &&
        !isResidualPayoutAttempt(attempt, attempt.payout.item.amount)) ||
      data.destination_amount !== amount ||
      (data.source_amount !== undefined && data.source_amount !== amount)
    )
      return finish("INVESTIGATE_AMOUNT", id)
    if (
      data.status === "REVERSED" &&
      !["SUCCEEDED", "REVERSED"].includes(attempt.status)
    ) {
      if (Date.now() - event.observedAt.getTime() >= 15 * 60_000)
        return finish("INVESTIGATE_REVERSAL_ORDER", id)
      await tx.payrollXenditWebhookEvent.update({
        where: { id: event.id },
        data: { attemptId: id, nextProcessAt: new Date(Date.now() + 1000) },
      })
      return
    }
    await recordAttempt(id, data, undefined, data.payout_id, undefined, tx)
    await finish("PROCESSED", id)
  })
}
