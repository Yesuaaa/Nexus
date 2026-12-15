import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import {
  Prisma,
  type PrismaClient,
  type Role,
  type PayrollRunItemStatus,
} from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { livePayrollDisbursements } from "../../src/features/payroll/payroll-xendit-payout.js"
import { startPgliteApp } from "./pglite-app.js"

export const embedded = "pg035-owned-pglite-only"
export const disbursements = "/payroll/disbursements"
export const simulationKey = "55ac1828-e12c-47a5-8e13-9ab05cf67132"
export const sortIds = { id: "asc" } as const

export async function withRejectedBankAudit<T>(
  prisma: PrismaClient,
  activity:
    | "DISBURSEMENT_FILE_EXPORTED"
    | "DISBURSEMENT_RESPONSE_IMPORTED"
    | "DISBURSEMENT_RESPONSE_REPLAYED"
    | "DISBURSEMENT_RESPONSE_REVIEWED"
    | "DISBURSEMENT_BANK_CONSUMED"
    | "DISBURSEMENT_BANK_REOPENED"
    | "DISBURSEMENT_BANK_PREPARED"
    | "DISBURSEMENT_BANK_RELEASED",
  execute: () => Promise<T>,
): Promise<T> {
  await prisma.$executeRawUnsafe(`
    CREATE FUNCTION reject_bank_audit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'Synthetic bank audit failure';
    END;
    $$
  `)
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER reject_bank_audit_fixture BEFORE INSERT ON "WorkforceManagementChange"
      FOR EACH ROW WHEN (NEW.changes->>'activity' = '${activity}')
      EXECUTE FUNCTION reject_bank_audit_fixture()
    `)
    return await execute()
  } finally {
    await prisma.$executeRaw`DROP TRIGGER IF EXISTS reject_bank_audit_fixture ON "WorkforceManagementChange"`
    await prisma.$executeRaw`DROP FUNCTION reject_bank_audit_fixture()`
  }
}

export function requireEmbedded() {
  assert.equal(
    process.env.DATABASE_URL === embedded &&
      process.env.DIRECT_URL === embedded,
    true,
    "PG-035 requires matching embedded-only guards",
  )
  assert.equal(livePayrollDisbursements.enabled, false)
}

export async function bindEmbedded(prisma: PrismaClient) {
  const socket = process.env.DATABASE_URL ?? ""
  assert.equal(
    /^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/.test(
      socket,
    ),
    true,
  )
  assert.equal(process.env.DIRECT_URL, undefined)
  process.env.DIRECT_URL = socket
  const [identity] = await prisma.$queryRaw<
    { name: string; role: string }[]
  >`SELECT current_database() AS name, current_user AS role`
  assert.deepEqual(identity, { name: "postgres", role: "postgres" })
}

export async function startDisbursements(t: TestContext) {
  const previous = [process.env.DATABASE_URL, process.env.DIRECT_URL]
  const defaultSelection = previous.every((value) => value !== embedded)
  if (defaultSelection) {
    process.env.DATABASE_URL = embedded
    process.env.DIRECT_URL = embedded
  }
  try {
    requireEmbedded()
    const fixture = await startPgliteApp(t)
    await bindEmbedded(fixture.prisma)
    return fixture
  } finally {
    if (defaultSelection)
      t.after(() => {
        for (const [key, value] of [
          ["DATABASE_URL", previous[0]],
          ["DIRECT_URL", previous[1]],
        ] as const) {
          if (value === undefined) delete process.env[key]
          else process.env[key] = value
        }
      })
  }
}

export async function actor(
  prisma: PrismaClient,
  label: string,
  role: Role = "ADMIN",
) {
  const user = await prisma.user.create({
    data: {
      id: "pg035-" + label,
      fullName: "Synthetic " + label,
      role,
      passwordHash: "fixture-only",
      email: label + "@pg035.example.test",
    },
  })
  const session = await issueSession(user)
  return {
    ...session,
    user,
    headers: { Authorization: "Bearer " + session.token },
  }
}

type SourceItem = {
  amount: string | null
  currency?: string
  status?: PayrollRunItemStatus
  name?: string
  number?: string
  currentNumber?: string
  email?: string
}

let sequence = 0
export async function sourceRun(
  prisma: PrismaClient,
  creator: string,
  approver: string,
  label: string,
  source: SourceItem[] = [{ amount: "18.05" }],
  approval: "approved" | "no-event" | "draft" | "stale" = "approved",
) {
  const day = ++sequence
  const startDate = new Date(Date.UTC(2070, 0, day * 3))
  const endDate = new Date(Date.UTC(2070, 0, day * 3 + 1))
  const config = await prisma.payrollConfiguration.upsert({
    where: { effectiveFrom: new Date("2069-01-01") },
    create: {
      frequency: "MONTHLY",
      effectiveFrom: new Date("2069-01-01"),
      createdById: creator,
      changeReason: "Synthetic disbursement fixture",
    },
    update: {},
  })
  const period = await prisma.payrollPeriod.create({
    data: {
      configurationId: config.id,
      createdById: creator,
      startDate,
      endDate,
      cutoffLabel: label,
    },
  })
  const run = await prisma.payrollRun.create({
    data: {
      id: "pg035-run-" + label,
      createdById: creator,
      calculationCount: approval === "stale" ? 2 : 1,
      periodId: period.id,
    },
  })
  const revision = await prisma.payrollRunCalculation.create({
    data: {
      id: "pg035-calculation-" + label,
      runId: run.id,
      revision: 1,
      status: "COMPLETE",
      createdById: creator,
      inputSnapshot: { synthetic: label },
      calculatedItemCount: source.length,
      netTotal: source.reduce(
        (total, item) => total.plus(item.amount ?? 0),
        new Prisma.Decimal(0),
      ),
    },
  })
  const items = []
  for (const [index, item] of source.entries()) {
    const id = "pg035-" + label + "-" + String(index + 1).padStart(3, "0")
    const employee = await prisma.employee.create({
      data: {
        id,
        employeeId: item.currentNumber ?? id,
        fullName: item.name ?? id,
        email: item.email,
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    items.push(
      await prisma.payrollRunItem.create({
        data: {
          id: id + "-obligation",
          calculationId: revision.id,
          employeeId: employee.id,
          employeeNameSnapshot: employee.fullName,
          employeeNumberSnapshot: item.number ?? employee.employeeId,
          employmentTypeSnapshot: "FULL_TIME",
          status: item.status ?? "CALCULATED",
          currency: item.currency ?? "PHP",
          grossAmount: item.amount,
          netAmount: item.amount,
          deductionsAmount: "0.00",
          compensationSnapshot: {},
          attendanceSnapshot: {},
          warnings: [],
          blocks: [],
        },
      }),
    )
  }
  if (approval === "approved" || approval === "stale")
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: revision.id,
        action: "PAYROLL_APPROVED",
        actorId: approver,
      },
    })
  if (approval !== "draft")
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "APPROVED" },
    })
  return { run, revision, items }
}

export async function seedBatch(
  prisma: PrismaClient,
  source: Awaited<ReturnType<typeof sourceRun>>,
  actorId: string,
  id: string,
  status: "DRAFT" | "BLOCKED" | "CANCELLED" = "DRAFT",
  createdAt = new Date("2070-01-01"),
) {
  return prisma.payrollDisbursementBatch.create({
    data: {
      id,
      calculationId: source.revision.id,
      status,
      createdBy: actorId,
      createdAt,
      items: {
        create: source.items.map((item, index) => ({
          id: id + "-item-" + String(index + 1).padStart(3, "0"),
          payrollItemId: item.id,
          amount: item.netAmount!,
        })),
      },
    },
    include: { items: { orderBy: sortIds } },
  })
}

export function itemAction(
  batchId: string,
  itemId: string,
  action: "destination" | "simulate",
) {
  return "/" + batchId + "/items/" + itemId + "/" + action
}

export async function call(
  base: string,
  headers: Record<string, string>,
  suffix = "",
  body?: unknown,
) {
  const response = await fetch(base + disbursements + suffix, {
    method: body === undefined ? "GET" : "POST",
    body: JSON.stringify(body),
    headers: {
      ...headers,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    signal: AbortSignal.timeout(15000),
  })
  const json = (await response.json()) as Record<string, unknown>
  return {
    status: response.status,
    json,
    cache: response.headers.get("cache-control"),
  }
}

export async function snapshot(prisma: PrismaClient) {
  return {
    runs: await prisma.payrollRun.findMany({ orderBy: sortIds }),
    calculations: await prisma.payrollRunCalculation.findMany({
      orderBy: sortIds,
    }),
    approvals: await prisma.payrollApprovalEvent.findMany({ orderBy: sortIds }),
    obligations: await prisma.payrollRunItem.findMany({
      orderBy: sortIds,
      include: { components: { orderBy: sortIds } },
    }),
    payslips: await prisma.payrollPayslip.findMany({ orderBy: sortIds }),
    batches: await prisma.payrollDisbursementBatch.findMany({
      orderBy: sortIds,
    }),
    items: await prisma.payrollDisbursementItem.findMany({ orderBy: sortIds }),
    destinations: await prisma.payrollSandboxDestination.findMany({
      orderBy: sortIds,
    }),
    attempts: await prisma.payrollTransferAttempt.findMany({
      orderBy: sortIds,
    }),
    audit: await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_RUN" },
      orderBy: sortIds,
    }),
    observations: await prisma.payrollReconciliationException.findMany({
      orderBy: [
        { calculationId: "asc" },
        { category: "asc" },
        { subjectId: "asc" },
      ],
    }),
  }
}

export function upstream(state: Awaited<ReturnType<typeof snapshot>>) {
  const { runs, calculations, approvals, obligations, payslips, observations } =
    state
  return { runs, calculations, approvals, obligations, payslips, observations }
}

export function enableSimulator(t: TestContext) {
  const node = process.env.NODE_ENV
  const flag = process.env.PAYROLL_LOCAL_SIMULATOR
  process.env.NODE_ENV = "development"
  process.env.PAYROLL_LOCAL_SIMULATOR = "true"
  assert.equal(livePayrollDisbursements.enabled, false)
  t.after(() => {
    if (node === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = node
    if (flag === undefined) delete process.env.PAYROLL_LOCAL_SIMULATOR
    else process.env.PAYROLL_LOCAL_SIMULATOR = flag
  })
}

export function payload(outcome = "FAILED", idempotencyKey = simulationKey) {
  return { outcome, idempotencyKey }
}

export function assertError(
  result: Awaited<ReturnType<typeof call>>,
  status: number,
  error: string,
) {
  assert.equal(result.status, status)
  assert.equal(result.json.error, error)
  if (process.env.NODE_ENV !== "development")
    assert.deepEqual(result.json, { error })
}

export async function testDestination(
  prisma: PrismaClient,
  itemId: string,
  createdBy: string,
) {
  return prisma.payrollSandboxDestination.create({
    data: { itemId, kind: "TEST_BANK", lastFour: "0071", createdBy },
  })
}
