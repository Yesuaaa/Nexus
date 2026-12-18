import {
  livePayrollDisbursements,
  requirePayrollProviderReviewCleared,
} from "./payroll-xendit-payout.js"
import { randomInt, randomUUID } from "node:crypto"
import { Router } from "express"
import {
  Prisma,
  PayrollSandboxDestinationKind,
  PayrollSimulationOutcome,
  PayrollDisbursementStatus,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import {
  containsText,
  insensitive,
  paginate,
  parsePage,
} from "../../shared/query/pagination.js"
import {
  isPlainObject,
  isRecordId,
  isUuidV4,
  recordIdParam,
} from "../../shared/validation.js"
import { requirePermission } from "../auth/auth.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import {
  listPayrollBankCandidates,
  preparePayrollBankBatch,
  readPayrollBankAllocations,
  releasePayrollBankAllocation,
} from "./payroll-bank-allocations.js"
import {
  lockPayrollPaymentRun,
  requirePayrollAllocationCapacity,
} from "./payroll-payment-allocation.js"
import { approvedRevision } from "./payroll-documents.controller.js"
import { bankFilesRouter } from "./payroll-bank-files.controller.js"
import {
  approvedPayrollObligations,
  verifiedObligationBalance,
  verifiedSettlementSelect,
} from "../billing/billing-payroll-settlements.js"
import { manilaToday } from "./payroll.service.js"
import { isPayrollSimulatorEnabled as simulatorEnabled } from "./payroll-simulator.js"
import { eligibleResidualPayout } from "./payroll-residual-payout.js"
import {
  buildPayrollAttemptRequest,
  canRetryPayrollPayout,
  payrollAttemptPayloadHash,
  payrollPayoutRequestHash,
  payrollPayoutInternalStatus,
  payrollNewDispatchPaused,
  payrollRetryDelayMs,
  payrollXenditConfig,
  refreshAttempt,
  sendPayrollAttempt,
} from "./payroll-xendit-payout.js"

export const disbursementsRouter = Router()
const read = requirePermission(Permission.PAYROLL_READ)
const manage = requirePermission(Permission.PAYROLL_MANAGE)
const db = () => getPrisma()!
const include = {
  calculation: {
    include: {
      run: {
        include: {
          period: {
            include: { configuration: { select: { frequency: true } } },
          },
        },
      },
    },
  },
  items: {
    include: {
      payrollItem: { select: { employeeId: true, employeeNameSnapshot: true } },
      destination: {
        select: {
          id: true,
          kind: true,
          lastFour: true,
          institutionName: true,
          holderName: true,
          currency: true,
        },
      },
      attempt: { select: { id: true, outcome: true, createdAt: true } },
      xenditPayout: { select: { id: true } },
    },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.PayrollDisbursementBatchInclude

const batchMetaInclude = {
  calculation: {
    include: {
      run: {
        include: {
          period: {
            include: { configuration: { select: { frequency: true } } },
          },
        },
      },
    },
  },
} satisfies Prisma.PayrollDisbursementBatchInclude

const payoutItemInclude = {
  payrollItem: {
    select: {
      employeeId: true,
      employeeNameSnapshot: true,
      employeeNumberSnapshot: true,
      netAmount: true,
      employee: { select: { email: true, employeeId: true } },
    },
  },
  destination: {
    select: {
      id: true,
      kind: true,
      lastFour: true,
      institutionName: true,
      holderName: true,
      currency: true,
    },
  },
  attempt: { select: { id: true, outcome: true, createdAt: true } },
  xenditPayout: {
    select: {
      providerId: true,
      status: true,
      attempts: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          providerId: true,
          status: true,
          failureCode: true,
          firstDispatchAt: true,
          nextDispatchAt: true,
          destinationId: true,
          amount: true,
          currency: true,
          requestedBy: true,
          events: {
            orderBy: { observedAt: "desc" },
            select: {
              id: true,
              event: true,
              providerUpdatedAt: true,
              observedAt: true,
            },
          },
          createdAt: true,
          providerUpdatedAt: true,
        },
      },
    },
  },
} satisfies Prisma.PayrollDisbursementItemInclude

type Batch = Prisma.PayrollDisbursementBatchGetPayload<{
  include: typeof include
}>

async function payableBalances(
  tx: Prisma.TransactionClient,
  runId: string,
  allocation?: readonly { payrollItemId: string; amount: Prisma.Decimal }[],
) {
  const { revision } = await approvedRevision(tx, runId)
  const obligations = approvedPayrollObligations(revision.items)
  const rows = await tx.payrollRunItem.findMany({
    where: { calculationId: revision.id },
    select: {
      id: true,
      verifiedSettlements: {
        where: { paymentDate: { lte: manilaToday() } },
        select: verifiedSettlementSelect,
      },
    },
  })
  const byId = new Map(rows.map((row) => [row.id, row.verifiedSettlements]))
  const balances = obligations.map(({ id, amount }) => ({
    id,
    ...verifiedObligationBalance(
      amount,
      byId.get(id) ?? [],
      allocation?.find(({ payrollItemId }) => payrollItemId === id)?.amount,
    ),
  }))
  if (!allocation && balances.some(({ inconsistent }) => inconsistent))
    fail(
      409,
      "Verified settlement evidence is inconsistent. Review the obligation before preparing a payout.",
    )
  return { revision, balances }
}

function assertCurrentAllocation(
  items: { payrollItemId: string; amount: Prisma.Decimal }[],
  balances: Awaited<ReturnType<typeof payableBalances>>["balances"],
) {
  const allocated = new Map(
    items.map((item) => [item.payrollItemId, item.amount]),
  )
  if (
    balances.some(
      ({ id, outstanding }) => !outstanding.eq(allocated.get(id) ?? 0),
    ) ||
    items.some(
      ({ payrollItemId }) => !balances.some(({ id }) => id === payrollItemId),
    )
  )
    fail(
      409,
      "This batch no longer matches the outstanding balance. Cancel it and prepare it again.",
    )
}
function view(batch: Batch, detail = false) {
  const { calculation, items: persisted, ...record } = batch
  const items = persisted.map(
    ({ id, amount, payrollItem, destination, attempt }) => ({
      id,
      employeeId: payrollItem.employeeId,
      employeeNameSnapshot: payrollItem.employeeNameSnapshot,
      approvedNet: amount.toFixed(2),
      amount: amount.toFixed(2),
      destination: destination
        ? {
            kind: destination.kind,
            masked: "•••• " + destination.lastFour,
            ...(destination.institutionName
              ? {
                  institutionName: destination.institutionName,
                  holderName: destination.holderName,
                  currency: destination.currency,
                }
              : {}),
          }
        : null,
      attempt,
      status: amount.isZero() ? "NO_PAYMENT" : "BLOCKED",
      reason: amount.isZero()
        ? "Zero net pay"
        : destination
          ? "Generated test destination does not enable production payout eligibility"
          : "No verified production payout destination",
    }),
  )
  return {
    ...record,
    runId: calculation.runId,
    runReference: calculation.run.reference,
    revision: calculation.revision,
    period: calculation.run.period.cutoffLabel,
    frequency: calculation.run.period.configuration.frequency,
    employeeCount: items.length,
    blockedCount: items.filter((item) => item.status === "BLOCKED").length,
    totalNet: persisted
      .reduce((total, item) => total.plus(item.amount), new Prisma.Decimal(0))
      .toFixed(2),
    proposedAmount: "0.00",
    ...(detail
      ? {
          items,
          simulatorEnabled: simulatorEnabled(),
          provider: livePayrollDisbursements,
        }
      : {}),
  }
}

function payoutItemView(
  value: Prisma.PayrollDisbursementItemGetPayload<{
    include: typeof payoutItemInclude
  }>,
) {
  const { id, amount, payrollItem, destination, attempt, xenditPayout } = value
  return {
    id,
    employeeId: payrollItem.employeeId,
    employeeNameSnapshot: payrollItem.employeeNameSnapshot,
    employeeNumberSnapshot: payrollItem.employeeNumberSnapshot,
    employeeEmail: payrollItem.employee.email,
    approvedNet: payrollItem.netAmount?.toFixed(2) ?? amount.toFixed(2),
    amount: amount.toFixed(2),
    destination: destination
      ? {
          kind: destination.kind,
          masked: "•••• " + destination.lastFour,
          ...(destination.institutionName
            ? {
                institutionName: destination.institutionName,
                holderName: destination.holderName,
                currency: destination.currency,
              }
            : {}),
        }
      : null,
    attempt,
    xenditPayout: xenditPayout
      ? {
          ...xenditPayout,
          attempts: xenditPayout.attempts.map(
            ({ firstDispatchAt, nextDispatchAt, ...attempt }) => ({
              ...attempt,
              nextDispatchAt,
              requiresProviderInvestigation: Boolean(
                nextDispatchAt &&
                firstDispatchAt &&
                !attempt.providerId &&
                Date.now() - firstDispatchAt.getTime() >= 15 * 60_000,
              ),
            }),
          ),
          internalStatus: payrollPayoutInternalStatus(xenditPayout.status),
        }
      : null,
    status: amount.isZero() ? "NO_PAYMENT" : (attempt?.outcome ?? "BLOCKED"),
    reason: amount.isZero()
      ? payrollItem.netAmount?.isZero()
        ? "Zero net pay"
        : "No outstanding amount allocated"
      : attempt
        ? `Sandbox ${attempt.outcome.toLowerCase()} simulation`
        : destination
          ? "Generated test destination does not enable production payout eligibility"
          : "No verified production payout destination",
  }
}

function parsePayoutPageSize(value: unknown) {
  if (value === undefined) return 10
  if (typeof value !== "string" || !/^(10|20|50)$/.test(value)) return null
  return Number(value)
}

const payoutSortValues = [
  "NAME_ASC",
  "NAME_DESC",
  "NET_ASC",
  "NET_DESC",
] as const
type PayoutSort = (typeof payoutSortValues)[number]

function parsePayoutSort(value: unknown): PayoutSort | null {
  if (value === undefined || value === "") return "NAME_ASC"
  return typeof value === "string" &&
    (payoutSortValues as readonly string[]).includes(value)
    ? (value as PayoutSort)
    : null
}

disbursementsRouter.use("/disbursements", (_req, res, next) => {
  res.set("Cache-Control", "private, no-store")
  next()
})
disbursementsRouter.param("id", recordIdParam("Invalid disbursement reference"))
disbursementsRouter.use(bankFilesRouter)

disbursementsRouter.get("/disbursements", read, async (req, res) => {
  const page = parsePage(req.query.page)
  if (page === null) fail(400, "Invalid page")
  const status = req.query.status as PayrollDisbursementStatus | undefined
  if (status && !Object.values(PayrollDisbursementStatus).includes(status))
    fail(400, "Invalid status")
  const search =
    typeof req.query.search === "string"
      ? req.query.search.trim().slice(0, 100)
      : ""
  const where: Prisma.PayrollDisbursementBatchWhereInput = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { id: containsText(search) },
            {
              calculation: {
                run: {
                  period: {
                    cutoffLabel: containsText(search),
                  },
                },
              },
            },
          ],
        }
      : {}),
  }
  const result = await paginate(page, {
    rows: (tx, window) =>
      tx.payrollDisbursementBatch.findMany({
        where,
        include,
        ...window,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    count: (tx) => tx.payrollDisbursementBatch.count({ where }),
  })
  res.json({ ...result, rows: result.rows.map((batch) => view(batch)) })
})

disbursementsRouter.get(
  "/disbursements/webhook-investigations",
  read,
  async (req, res) => {
    const page = parsePage(req.query.page)
    if (page === null) fail(400, "Invalid page")
    const where = {
      OR: [
        { processingState: { startsWith: "INVESTIGATE" } },
        { processingState: "PROCESSED", attemptId: null },
      ],
    }
    const result = await paginate(page, {
      count: (tx) => tx.payrollXenditWebhookEvent.count({ where }),
      rows: (tx, window) =>
        tx.payrollXenditWebhookEvent.findMany({
          ...window,
          where,
          orderBy: [{ observedAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            event: true,
            processingState: true,
            observedAt: true,
            providerUpdatedAt: true,
            attemptId: true,
            evidence: true,
            attempt: {
              select: {
                providerId: true,
                payout: {
                  select: {
                    id: true,
                    item: { select: { id: true, batchId: true } },
                  },
                },
              },
            },
          },
        }),
    })
    res.set("Cache-Control", "private, no-store")
    res.json({
      ...result,
      rows: result.rows.map(({ evidence, ...event }) => {
        const data = isPlainObject(evidence) ? evidence : {}
        return {
          ...event,
          attribution: event.attemptId ? "ATTEMPT_BACKED" : "UNVERIFIED",
          classification:
            event.processingState === "PROCESSED"
              ? "UNATTRIBUTED_HISTORY"
              : event.processingState,
          providerReference:
            typeof data.payout_id === "string" ? data.payout_id : null,
          suppliedReference:
            typeof data.reference_id === "string" ? data.reference_id : null,
          providerStatus: typeof data.status === "string" ? data.status : null,
          reportedAmountMinor:
            typeof data.destination_amount === "number" &&
            Number.isSafeInteger(data.destination_amount)
              ? data.destination_amount
              : null,
          reportedCurrency:
            typeof data.destination_currency === "string"
              ? data.destination_currency
              : null,
        }
      }),
    })
  },
)

disbursementsRouter.post(
  "/disbursements/webhook-investigations/:eventId/reprocess",
  manage,
  async (req, res) => {
    const id = String(req.params.eventId)
    if (!/^[a-f0-9]{64}$/.test(id)) fail(400, "Invalid webhook event identity")
    await db().$transaction(async (tx) => {
      const event = await tx.payrollXenditWebhookEvent.findUnique({
        where: { id },
        include: {
          attempt: {
            include: {
              payout: {
                include: {
                  item: {
                    include: { batch: { include: { calculation: true } } },
                  },
                },
              },
            },
          },
        },
      })
      if (!event) fail(404, "Webhook event not found")
      const attempt = event.attempt
      if (
        event.processingState !== "INVESTIGATE_REVERSAL_ORDER" ||
        attempt?.status !== "SUCCEEDED" ||
        !attempt.providerId ||
        !attempt.providerUpdatedAt
      )
        fail(409, "Webhook event is not eligible for reprocessing")
      const changed = await tx.payrollXenditWebhookEvent.updateMany({
        where: { id, processingState: "INVESTIGATE_REVERSAL_ORDER" },
        data: { processingState: "PENDING", nextProcessAt: new Date() },
      })
      if (!changed.count) fail(409, "Webhook event is already queued")
      const batch = attempt.payout.item.batch
      await writeWorkforceManagementChange(
        tx,
        createManagementOperation(req.auth!),
        {
          action: "PAYROLL_DOCUMENT_ACTIVITY",
          subjectType: "PAYROLL_RUN",
          subjectId: batch.calculation.runId,
          origin: "PAYROLL_MANAGEMENT",
          changedFields: [],
          changes: {
            activity: "DISBURSEMENT_WEBHOOK_REPROCESS_REQUESTED",
            batchId: batch.id,
            calculationId: batch.calculationId,
            eventId: id,
            previousState: "INVESTIGATE_REVERSAL_ORDER",
            requestedState: "PENDING",
            reason: "VERIFIED_SUCCESS_NOW_AVAILABLE",
          },
        },
      )
    })
    res.status(202).json({ id, processingState: "PENDING" })
  },
)

disbursementsRouter.get(
  "/disbursements/:id/items/:itemId",
  read,
  async (req, res) => {
    const itemId = String(req.params.itemId)
    if (!isRecordId(itemId)) fail(400, "Invalid payout item reference")
    const item = await db().payrollDisbursementItem.findFirst({
      where: { id: itemId, batchId: String(req.params.id) },
      include: { ...payoutItemInclude, batch: { include: batchMetaInclude } },
    })
    if (!item) fail(404, "Payout item not found")
    const { batch } = item
    res.json({
      batch: {
        id: batch.id,
        period: batch.calculation.run.period.cutoffLabel,
        revision: batch.calculation.revision,
      },
      item: payoutItemView(item),
    })
  },
)

disbursementsRouter.get("/disbursements/:id", read, async (req, res) => {
  const batch = await db().payrollDisbursementBatch.findUnique({
    where: { id: String(req.params.id) },
    include: batchMetaInclude,
  })
  if (!batch) fail(404, "Disbursement batch not found")
  const page = parsePage(req.query.page)
  const pageSize = parsePayoutPageSize(req.query.pageSize)
  const sort = parsePayoutSort(req.query.sort)
  if (page === null) fail(400, "Invalid payout page")
  if (pageSize === null) fail(400, "Invalid payout page size")
  if (sort === null) fail(400, "Invalid payout sort")
  const search =
    typeof req.query.search === "string"
      ? req.query.search.trim().slice(0, 100)
      : ""
  const status = typeof req.query.status === "string" ? req.query.status : ""
  const statusWhere: Record<string, Prisma.PayrollDisbursementItemWhereInput> =
    {
      NO_PAYMENT: { amount: 0 },
      BLOCKED: { amount: { gt: 0 }, attempt: { is: null } },
      SUCCEEDED: { attempt: { is: { outcome: "SUCCEEDED" } } },
      FAILED: { attempt: { is: { outcome: "FAILED" } } },
      PENDING: { attempt: { is: { outcome: "PENDING" } } },
    }
  if (status && !statusWhere[status]) fail(400, "Invalid payout status")
  const where: Prisma.PayrollDisbursementItemWhereInput = {
    batchId: batch.id,
    ...insensitive<Prisma.PayrollDisbursementItemWhereInput>(search, [
      (filter) => ({ payrollItem: { employeeNameSnapshot: filter } }),
      (filter) => ({ payrollItem: { employeeNumberSnapshot: filter } }),
      (filter) => ({ payrollItem: { employee: { employeeId: filter } } }),
      (filter) => ({ payrollItem: { employee: { email: filter } } }),
    ]),
    ...(status ? statusWhere[status] : {}),
  }
  const orderBy =
    sort === "NET_ASC"
      ? [{ amount: "asc" as const }, { id: "asc" as const }]
      : sort === "NET_DESC"
        ? [{ amount: "desc" as const }, { id: "asc" as const }]
        : sort === "NAME_DESC"
          ? [
              { payrollItem: { employeeNameSnapshot: "desc" as const } },
              { id: "asc" as const },
            ]
          : [
              { payrollItem: { employeeNameSnapshot: "asc" as const } },
              { id: "asc" as const },
            ]
  const history = await db().workforceManagementChange.findMany({
    where: {
      subjectType: "PAYROLL_RUN",
      subjectId: batch.calculation.runId,
      action: "PAYROLL_DOCUMENT_ACTIVITY",
      changes: { path: ["batchId"], equals: batch.id },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, changes: true, createdAt: true, actorAccountId: true },
  })
  const actorIds = [...new Set(history.map((entry) => entry.actorAccountId))]
  const actors = actorIds.length
    ? await db().user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, fullName: true, email: true },
      })
    : []
  const actorNames = new Map(
    actors.map((actor) => [
      actor.id,
      actor.fullName?.trim() || actor.email || actor.id,
    ]),
  )
  const historyWithActorNames = history.map((entry) => ({
    ...entry,
    actorName: actorNames.get(entry.actorAccountId) ?? entry.actorAccountId,
  }))
  const [itemsPage, employeeCount, blockedCount, total] = await Promise.all([
    paginate(
      page,
      {
        rows: (tx, window) =>
          tx.payrollDisbursementItem.findMany({
            where,
            include: payoutItemInclude,
            orderBy,
            ...window,
          }),
        count: (tx) => tx.payrollDisbursementItem.count({ where }),
      },
      { pageSize },
    ),
    db().payrollDisbursementItem.count({ where: { batchId: batch.id } }),
    db().payrollDisbursementItem.count({
      where: { batchId: batch.id, amount: { gt: 0 } },
    }),
    db().payrollDisbursementItem.aggregate({
      where: { batchId: batch.id },
      _sum: { amount: true },
    }),
  ])
  const { calculation, ...record } = batch
  const processing = batch.submittedAt
    ? await db().payrollXenditPayout.groupBy({
        by: ["status"],
        where: { item: { batchId: batch.id } },
        _count: true,
      })
    : null
  const progress = processing?.reduce(
    (counts, group) => {
      const status = payrollPayoutInternalStatus(group.status)
      const bucket =
        status === "SUCCEEDED"
          ? "succeeded"
          : status === "FAILED" || status === "REVERSED"
            ? "failed"
            : "pending"
      counts[bucket] += group._count
      return counts
    },
    { succeeded: 0, failed: 0, pending: 0 },
  )
  const allocation =
    batch.status === "CANCELLED"
      ? []
      : await db().payrollDisbursementItem.findMany({
          where: { batchId: batch.id },
          select: { payrollItemId: true, amount: true },
        })
  const { balances } = await payableBalances(
    db(),
    calculation.runId,
    allocation,
  )
  const sum = (
    key: "approved" | "paid" | "outstanding" | "available" | "activeAllocation",
  ) =>
    balances
      .reduce(
        (total, balance) => total.plus(balance[key]),
        new Prisma.Decimal(0),
      )
      .toFixed(2)
  res.json({
    settlement: {
      approved: sum("approved"),
      paid: sum("paid"),
      outstanding: sum("outstanding"),
      available: sum("available"),
      allocated: sum("activeAllocation"),
      stale:
        batch.status !== "CANCELLED" &&
        balances.some(
          ({ outstanding, activeAllocation, inconsistent }) =>
            inconsistent || !outstanding.eq(activeAllocation),
        ),
    },
    ...record,
    ...(progress && {
      processing: {
        ...progress,
        status: progress.pending
          ? "PROCESSING"
          : !progress.failed
            ? "COMPLETED"
            : progress.succeeded
              ? "PARTIALLY_COMPLETED"
              : "FAILED",
      },
    }),
    runId: calculation.runId,
    runReference: calculation.run.reference,
    revision: calculation.revision,
    period: calculation.run.period.cutoffLabel,
    frequency: calculation.run.period.configuration.frequency,
    employeeCount,
    blockedCount,
    totalNet: total._sum.amount?.toFixed(2) ?? "0.00",
    proposedAmount: "0.00",
    items: itemsPage.rows.map(payoutItemView),
    itemsPage: {
      ...itemsPage,
      sort,
      search,
      status,
    },
    simulatorEnabled: simulatorEnabled(),
    xenditSandboxEnabled: Boolean(payrollXenditConfig()),
    xenditDispatchPaused: payrollNewDispatchPaused(),
    provider: livePayrollDisbursements,
    history: historyWithActorNames,
  })
})

disbursementsRouter.post("/disbursements", manage, async (req, res) => {
  const runId: unknown = req.body?.runId
  if (!isRecordId(runId)) fail(400, "Invalid payroll run reference")
  const auth = req.auth!
  const batch = await db().$transaction(async (tx) => {
    await lockPayrollPaymentRun(tx, runId)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848227, hashtext(${runId}))`
    const { revision, balances } = await payableBalances(tx, runId)
    const existing = await tx.payrollDisbursementBatch.findUnique({
      where: { calculationId: revision.id },
      include,
    })
    if (existing && existing.status !== "CANCELLED") {
      assertCurrentAllocation(existing.items, balances)
      return existing
    }
    if (!balances.some(({ available }) => available.gt(0)))
      fail(409, "No outstanding payroll is available for a batch")
    const items = balances.filter(
      ({ available, approved }) => available.gt(0) || approved.isZero(),
    )
    if (existing) {
      const simulated = await tx.payrollDisbursementItem.findFirst({
        where: {
          batchId: existing.id,
          OR: [{ attempt: { isNot: null } }, { xenditPayout: { isNot: null } }],
        },
        select: { id: true },
      })
      if (simulated)
        fail(
          409,
          "This cancelled batch has simulation history and needs reconciliation review",
        )
      const allocated = new Map(
        balances.map(({ id, available }) => [id, available]),
      )
      for (const item of existing.items)
        await tx.payrollDisbursementItem.update({
          where: { id: item.id },
          data: {
            amount: allocated.get(item.payrollItemId) ?? new Prisma.Decimal(0),
          },
        })
      await tx.payrollDisbursementItem.createMany({
        data: items
          .filter(
            ({ id }) =>
              !existing.items.some(({ payrollItemId }) => payrollItemId === id),
          )
          .map(({ id, available }) => ({
            batchId: existing.id,
            payrollItemId: id,
            amount: available,
          })),
      })
    }
    const created = existing
      ? await tx.payrollDisbursementBatch.update({
          where: { id: existing.id },
          data: { status: "DRAFT" },
          include,
        })
      : await tx.payrollDisbursementBatch.create({
          data: {
            calculationId: revision.id,
            createdBy: auth.user.id,
            items: {
              create: items.map(({ id, available }) => ({
                payrollItemId: id,
                amount: available,
              })),
            },
          },
          include,
        })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "PAYROLL_DOCUMENT_ACTIVITY",
      subjectType: "PAYROLL_RUN",
      origin: "PAYROLL_MANAGEMENT",
      subjectId: runId,
      changedFields: [],
      changes: {
        activity: "DISBURSEMENT_PREPARED",
        calculationId: revision.id,
        batchId: created.id,
      },
    })
    return created
  })
  res.json(view(batch))
})

disbursementsRouter.get(
  "/disbursements/:id/bank-batch-candidates",
  manage,
  async (req, res) => {
    res.set("Cache-Control", "private, no-store")
    res.json(await listPayrollBankCandidates(String(req.params.id)))
  },
)

disbursementsRouter.post(
  "/disbursements/:id/bank-batches",
  manage,
  async (req, res) => {
    const result = await preparePayrollBankBatch(
      req.auth!,
      String(req.params.id),
      req.body,
    )
    res.status(result.replayed ? 200 : 201).json(result.batch)
  },
)

disbursementsRouter.get(
  "/disbursements/:id/items/:itemId/bank-allocations",
  read,
  async (req, res) => {
    const itemId = req.params.itemId
    if (!isRecordId(itemId)) fail(400, "Invalid payout item reference")
    res.json(await readPayrollBankAllocations(String(req.params.id), itemId))
  },
)

disbursementsRouter.post(
  "/disbursements/:id/bank-instructions/:instructionId/release",
  manage,
  async (req, res) => {
    const instructionId = req.params.instructionId
    if (!isRecordId(instructionId))
      fail(400, "Invalid bank instruction reference")
    res.json(
      await releasePayrollBankAllocation(
        req.auth!,
        String(req.params.id),
        instructionId,
        req.body,
      ),
    )
  },
)

for (const action of ["validate", "cancel"] as const) {
  disbursementsRouter.post(
    "/disbursements/:id/" + action,
    manage,
    async (req, res) => {
      const id = String(req.params.id)
      const auth = req.auth!
      const result = await db().$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${id}))`
        const batch = await tx.payrollDisbursementBatch.findUnique({
          where: { id },
          include,
        })
        if (!batch) fail(404, "Disbursement batch not found")
        await lockPayrollPaymentRun(tx, batch.calculation.runId)
        if (action === "validate" && batch.status !== "CANCELLED") {
          const { balances } = await payableBalances(
            tx,
            batch.calculation.runId,
          )
          assertCurrentAllocation(batch.items, balances)
        }
        if (action === "cancel" && batch.status !== "CANCELLED") {
          const submitted = await tx.payrollXenditPayout.findFirst({
            where: { item: { batchId: id } },
            select: { id: true },
          })
          const bankBatch = await tx.payrollBankTransferBatch.findFirst({
            where: { batchId: id },
            select: { id: true },
          })
          if (bankBatch)
            fail(
              409,
              "A batch with bank preparation history cannot be cancelled",
            )
          if (submitted)
            fail(
              409,
              "A batch with provider payout activity cannot be cancelled.",
            )
        }
        const status = action === "cancel" ? "CANCELLED" : "BLOCKED"
        if (batch.status === status) return batch
        if (batch.status === "CANCELLED") fail(409, "The batch was cancelled")
        const updated = await tx.payrollDisbursementBatch.update({
          where: { id },
          data: { status },
          include,
        })
        await writeWorkforceManagementChange(
          tx,
          createManagementOperation(auth),
          {
            action: "PAYROLL_DOCUMENT_ACTIVITY",
            subjectType: "PAYROLL_RUN",
            origin: "PAYROLL_MANAGEMENT",
            subjectId: batch.calculation.runId,
            changedFields: [],
            changes: {
              activity:
                action === "cancel"
                  ? "DISBURSEMENT_CANCELLED"
                  : "DISBURSEMENT_VALIDATED",
              calculationId: batch.calculationId,
              batchId: id,
            },
          },
        )
        return updated
      })
      res.json(view(result))
    },
  )
}

disbursementsRouter.post(
  "/disbursements/:id/submit",
  manage,
  async (req, res) => {
    const config = payrollXenditConfig()
    if (!config) fail(403, "Xendit sandbox payroll is disabled")
    const id = String(req.params.id)
    const auth = req.auth!
    const submittedAt = await db().$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${id}))`
      const batch = await tx.payrollDisbursementBatch.findUnique({
        where: { id },
        include,
      })
      if (!batch) fail(404, "Disbursement batch not found")
      if (batch.submittedAt) return batch.submittedAt
      if (payrollNewDispatchPaused())
        fail(409, "New Xendit test dispatch is paused")
      if (batch.status !== "BLOCKED" || batch.currency !== "PHP")
        fail(409, "Validate the PHP batch before submitting")
      const runId = batch.calculation.runId
      await lockPayrollPaymentRun(tx, runId)
      const { revision, balances } = await payableBalances(tx, runId)
      if (revision.id !== batch.calculationId)
        fail(409, "Payroll revision changed")
      assertCurrentAllocation(batch.items, balances)
      const items = batch.items.filter((item) => item.amount.gt(0))
      if (
        !items.length ||
        items.some((item) => item.attempt || item.xenditPayout)
      )
        fail(409, "Batch has no payable items or already has payout activity")
      const now = new Date()
      for (const employeeId of [
        ...new Set(items.map((item) => item.payrollItem.employeeId)),
      ].sort())
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${employeeId}))`
      for (const item of items) {
        await requirePayrollAllocationCapacity(
          tx,
          item.payrollItemId,
          item.amount,
        )
        const employeeId = item.payrollItem.employeeId
        const destination = await tx.payrollEmployeeDestination.findFirst({
          where: {
            employeeId,
            status: "APPROVED",
            environment: "XENDIT_TEST",
            channel: { in: ["PH_BPI", "PH_GCASH"] },
          },
        })
        if (!destination)
          fail(409, "Each employee needs an approved Xendit test destination")
        const attemptId = randomUUID()
        const requestPayload = JSON.stringify(
          buildPayrollAttemptRequest(
            config,
            attemptId,
            destination.channel,
            item.amount,
          ),
        )
        await tx.payrollXenditPayout.create({
          data: {
            itemId: item.id,
            requestHash: payrollPayoutRequestHash(config, item.amount),
            attempts: {
              create: {
                id: attemptId,
                destinationId: destination.id,
                amount: item.amount,
                requestedBy: auth.user.id,
                requestPayload,
                nextDispatchAt: now,
                requestHash: payrollAttemptPayloadHash(
                  config,
                  destination.id,
                  requestPayload,
                ),
              },
            },
          },
        })
      }
      await tx.payrollDisbursementBatch.update({
        where: { id },
        data: { submittedAt: now },
      })
      await writeWorkforceManagementChange(
        tx,
        createManagementOperation(auth),
        {
          action: "PAYROLL_DOCUMENT_ACTIVITY",
          subjectType: "PAYROLL_RUN",
          origin: "PAYROLL_MANAGEMENT",
          subjectId: runId,
          changedFields: [],
          changes: {
            activity: "DISBURSEMENT_BATCH_SUBMITTED",
            batchId: id,
            calculationId: revision.id,
          },
        },
      )
      return now
    })
    res.status(202).json({ id, submittedAt })
  },
)

disbursementsRouter.param(
  "itemId",
  recordIdParam("Invalid payout item reference"),
)

disbursementsRouter.post(
  "/disbursements/:id/items/:itemId/xendit-test",
  manage,
  async (req, res) => {
    const config = payrollXenditConfig()
    if (!config) fail(403, "Xendit sandbox payroll is disabled")
    const id = String(req.params.id)
    const itemId = String(req.params.itemId)
    if (req.body?.retry !== undefined && req.body.retry !== true)
      fail(400, "Invalid payout retry request")
    const residual = req.body?.residual as unknown
    if (
      residual !== undefined &&
      (!isPlainObject(residual) ||
        !isUuidV4(residual.requestId) ||
        typeof residual.expectedAmount !== "string" ||
        !/^\d{1,12}\.\d{2}$/.test(residual.expectedAmount) ||
        req.body?.retry !== undefined ||
        req.body?.resume !== undefined)
    )
      fail(400, "Provide a residual request ID and the reviewed PHP balance")
    const residualRequest = residual as
      { requestId: string; expectedAmount: string } | undefined
    if (
      req.body?.resume !== undefined &&
      (req.body.resume !== true || req.body.retry)
    )
      fail(400, "Invalid payout resume request")
    const result = await db().$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${id}))`
      const item = await tx.payrollDisbursementItem.findFirst({
        where: { id: itemId, batchId: id },
        include: {
          xenditPayout: {
            include: {
              attempts: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
            },
          },
          payrollItem: { select: { employeeId: true } },
          attempt: { select: { id: true } },
          batch: { include: { calculation: { select: { runId: true } } } },
        },
      })
      if (!item) fail(404, "Payout item not found")
      if (item.attempt)
        fail(409, "This payout already has local simulation history")
      const previous = item.xenditPayout?.attempts[0]
      if (residualRequest) {
        const existing = await tx.payrollXenditAttempt.findUnique({
          where: { id: residualRequest.requestId },
        })
        if (existing) {
          if (
            existing.payoutId !== item.xenditPayout?.id ||
            existing.requestedBy !== req.auth!.user.id ||
            !existing.amount.lt(item.amount) ||
            !existing.amount.eq(residualRequest.expectedAmount)
          )
            fail(409, "The residual request ID was already used")
          return { kind: "residualReplay" as const, attempt: existing }
        }
        if (!previous || payrollNewDispatchPaused())
          fail(
            409,
            "Residual dispatch requires an existing payout and enabled dispatch",
          )
      }
      if (previous && (req.body?.retry || req.body?.resume))
        await requirePayrollProviderReviewCleared(
          tx,
          item.xenditPayout!.attempts,
        )
      if (item.xenditPayout && !previous)
        fail(
          409,
          "The original payout attempt is unavailable and requires Finance investigation",
        )
      if (previous && !req.body?.retry && !residualRequest)
        return { kind: "existing" as const, attempt: previous }
      if (req.body?.resume)
        fail(409, "There is no existing payout attempt to resume")
      if (
        previous &&
        !residualRequest &&
        (!canRetryPayrollPayout(previous.status, previous.failureCode) ||
          !previous.providerId ||
          item.xenditPayout!.attempts.some(
            (attempt) => attempt.status !== "FAILED",
          ))
      )
        fail(409, "The previous payout is not eligible for a new attempt")
      if (!previous && req.body?.retry)
        fail(409, "There is no failed payout to retry")
      if (!previous && payrollNewDispatchPaused())
        fail(409, "New Xendit test dispatch is paused")
      if (req.body?.retry && (item.xenditPayout?.attempts.length ?? 0) >= 2)
        fail(409, "This payout has reached its scheduled retry limit")
      await lockPayrollPaymentRun(tx, item.batch.calculation.runId)
      const { balances } = await payableBalances(
        tx,
        item.batch.calculation.runId,
      )
      const dispatchAmount = residualRequest
        ? await eligibleResidualPayout(tx, item.xenditPayout!.id)
        : item.amount
      if (
        !balances
          .find(({ id }) => id === item.payrollItemId)
          ?.outstanding.eq(dispatchAmount) ||
        (residualRequest && !dispatchAmount.eq(residualRequest.expectedAmount))
      )
        fail(
          409,
          "This batch no longer matches the outstanding balance. Cancel it and prepare it again.",
        )
      if (
        item.batch.status !== "BLOCKED" ||
        item.batch.currency !== "PHP" ||
        !item.amount.gt(0)
      )
        fail(409, "Validate the batch before a positive PHP sandbox payout")
      await requirePayrollAllocationCapacity(
        tx,
        item.payrollItemId,
        dispatchAmount,
      )
      const { revision } = await approvedRevision(
        tx,
        item.batch.calculation.runId,
      )
      if (revision.id !== item.batch.calculationId)
        fail(409, "Only the approved payroll revision can be sent to Xendit")
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(848242, hashtext(${item.payrollItem.employeeId}))`
      const destination = await tx.payrollEmployeeDestination.findFirst({
        where: {
          employeeId: item.payrollItem.employeeId,
          status: "APPROVED",
          environment: "XENDIT_TEST",
          channel: { in: ["PH_GCASH", "PH_BPI"] },
        },
      })
      if (!destination)
        fail(409, "An approved test payout destination is required")
      const payout =
        item.xenditPayout ??
        (await tx.payrollXenditPayout.create({
          data: {
            itemId,
            requestHash: payrollPayoutRequestHash(config, item.amount),
          },
        }))
      const attemptId = residualRequest?.requestId ?? randomUUID()
      const requestPayload = JSON.stringify(
        buildPayrollAttemptRequest(
          config,
          attemptId,
          destination.channel,
          dispatchAmount,
        ),
      )
      const attempt = await tx.payrollXenditAttempt.create({
        data: {
          id: attemptId,
          payoutId: payout.id,
          destinationId: destination.id,
          amount: dispatchAmount,
          requestedBy: req.auth!.user.id,
          requestPayload,
          ...(residualRequest
            ? { nextDispatchAt: new Date() }
            : previous && {
                nextDispatchAt: new Date(Date.now() + payrollRetryDelayMs()),
              }),
          requestHash: payrollAttemptPayloadHash(
            config,
            destination.id,
            requestPayload,
          ),
        },
      })
      await tx.payrollXenditPayout.update({
        where: { id: payout.id },
        data: {
          status: "SUBMITTING",
          providerId: null,
          providerUpdatedAt: null,
        },
      })
      await writeWorkforceManagementChange(
        tx,
        createManagementOperation(req.auth!),
        {
          action: "PAYROLL_DOCUMENT_ACTIVITY",
          subjectType: "PAYROLL_RUN",
          origin: "PAYROLL_MANAGEMENT",
          subjectId: item.batch.calculation.runId,
          changedFields: [],
          changes: {
            activity: residualRequest
              ? "DISBURSEMENT_XENDIT_RESIDUAL_AUTHORIZED"
              : previous
                ? "DISBURSEMENT_XENDIT_RETRY_SCHEDULED"
                : "DISBURSEMENT_XENDIT_SANDBOX_REQUESTED",
            ...(residualRequest
              ? {
                  previousAttemptId: previous!.id,
                  residualAttemptId: attempt.id,
                }
              : previous && {
                  previousAttemptId: previous.id,
                  retryAttemptId: attempt.id,
                }),
            calculationId: item.batch.calculationId,
            batchId: id,
          },
        },
      )
      return { kind: "new" as const, attempt }
    })
    if (
      result.kind === "residualReplay" ||
      (result.kind === "new" && result.attempt.nextDispatchAt)
    )
      return res.status(202).json({
        id,
        payout: {
          id: result.attempt.id,
          status: result.attempt.status,
          nextDispatchAt: result.attempt.nextDispatchAt,
        },
      })
    if (result.kind === "existing")
      return res.json({
        id,
        payout: result.attempt.providerId
          ? await refreshAttempt(
              config,
              result.attempt.id,
              result.attempt.providerId,
            )
          : req.body?.resume
            ? await sendPayrollAttempt(config, result.attempt.id)
            : {
                id: result.attempt.id,
                providerId: null,
                status: result.attempt.status,
                failureCode: result.attempt.failureCode,
              },
      })
    return res.json({
      id,
      payout: await sendPayrollAttempt(config, result.attempt.id),
    })
  },
)

for (const action of ["destination", "simulate"] as const) {
  disbursementsRouter.post(
    "/disbursements/:id/items/:itemId/" + action,
    manage,
    async (req, res) => {
      if (!simulatorEnabled()) fail(403, "Local payroll simulation is disabled")
      const id = String(req.params.id)
      const itemId = String(req.params.itemId)
      const auth = req.auth!
      const result = await db().$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(848228, hashtext(${id}))`
        const batch = await tx.payrollDisbursementBatch.findUnique({
          where: { id },
          include,
        })
        const item = batch?.items.find((entry) => entry.id === itemId)
        if (!batch || !item) fail(404, "Payout item not found")
        await lockPayrollPaymentRun(tx, batch.calculation.runId)
        if (batch.status !== "CANCELLED") {
          const { balances } = await payableBalances(
            tx,
            batch.calculation.runId,
          )
          assertCurrentAllocation(batch.items, balances)
        }
        if (item.amount.isZero())
          fail(409, "Zero net pay does not require a payout")
        if (action === "destination") {
          const kind = req.body?.kind as PayrollSandboxDestinationKind
          if (!Object.values(PayrollSandboxDestinationKind).includes(kind))
            fail(400, "Select a test destination type")
          const { institutionName, holderName, testReference, currency } =
            req.body
          if (
            Object.keys(req.body).some(
              (key) =>
                ![
                  "kind",
                  "institutionName",
                  "holderName",
                  "testReference",
                  "currency",
                ].includes(key),
            )
          )
            fail(400, "Enter only simulated destination details")
          const legacy =
            institutionName === undefined &&
            holderName === undefined &&
            testReference === undefined &&
            currency === undefined
          if (
            !legacy &&
            (typeof institutionName !== "string" ||
              !/^[\p{L}][\p{L} .&'-]{0,59}$/u.test(institutionName.trim()) ||
              typeof holderName !== "string" ||
              !/^Test [\p{L}][\p{L} .'-]{0,54}$/iu.test(holderName.trim()) ||
              typeof testReference !== "string" ||
              !/^\d{4}$/.test(testReference) ||
              currency !== "PHP")
          )
            fail(
              400,
              "Enter a simulated institution, a holder beginning with Test, and four fictional digits in PHP",
            )
          if (
            item.destination?.kind === kind &&
            (legacy ||
              (item.destination.institutionName === institutionName.trim() &&
                item.destination.holderName === holderName.trim() &&
                item.destination.lastFour === testReference &&
                item.destination.currency === currency))
          )
            return view(batch, true)
          if (batch.status === "CANCELLED" || item.destination)
            fail(409, "This destination cannot be replaced")
          await tx.payrollSandboxDestination.create({
            data: {
              itemId,
              kind,
              lastFour: legacy
                ? String(randomInt(10000)).padStart(4, "0")
                : testReference,
              institutionName: legacy ? null : institutionName.trim(),
              holderName: legacy ? null : holderName.trim(),
              currency: "PHP",
              createdBy: auth.user.id,
            },
          })
        } else {
          const outcome = req.body?.outcome as PayrollSimulationOutcome
          const key: unknown = req.body?.idempotencyKey
          if (!Object.values(PayrollSimulationOutcome).includes(outcome))
            fail(400, "Select a simulation outcome")
          if (!isUuidV4(key)) fail(400, "A UUID v4 idempotency key is required")
          const idempotencyKey = key.toLowerCase()
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(848229, hashtext(${idempotencyKey}))`
          const existing = await tx.payrollTransferAttempt.findUnique({
            where: { idempotencyKey },
          })
          if (existing) {
            if (existing.itemId !== itemId || existing.outcome !== outcome)
              fail(409, "The idempotency key belongs to a different simulation")
            return view(batch, true)
          }
          if (
            batch.status === "CANCELLED" ||
            item.attempt ||
            item.xenditPayout ||
            !item.destination
          )
            fail(409, "This item cannot be simulated")
          await tx.payrollTransferAttempt.create({
            data: { itemId, idempotencyKey, outcome, createdBy: auth.user.id },
          })
        }
        await writeWorkforceManagementChange(
          tx,
          createManagementOperation(auth),
          {
            action: "PAYROLL_DOCUMENT_ACTIVITY",
            subjectType: "PAYROLL_RUN",
            origin: "PAYROLL_MANAGEMENT",
            subjectId: batch.calculation.runId,
            changedFields: [],
            changes: {
              activity:
                action === "destination"
                  ? "DISBURSEMENT_TEST_DESTINATION"
                  : "DISBURSEMENT_SIMULATED",
              calculationId: batch.calculationId,
              batchId: id,
            },
          },
        )
        return view(
          await tx.payrollDisbursementBatch.findUniqueOrThrow({
            where: { id },
            include,
          }),
          true,
        )
      })
      res.json(result)
    },
  )
}
