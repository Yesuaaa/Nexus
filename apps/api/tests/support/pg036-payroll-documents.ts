import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import type { TestContext } from "node:test"
import type {
  PrismaClient,
  PayrollRequestStatus,
  PayrollRequestType,
  Role,
} from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { livePayrollDisbursements } from "../../src/features/payroll/payroll-xendit-payout.js"
import { isPayrollSimulatorEnabled } from "../../src/features/payroll/payroll-simulator.js"
import { startPgliteApp } from "./pglite-app.js"

export const pg036EmbeddedSentinel = "pg036-owned-embedded"
const orderBy = { id: "asc" } as const
const fixedTime = new Date("2071-04-01T00:00:00.000Z")
export const payroll = "/payroll"
export const selfPayroll = "/staff/my-payroll"

export function requirePg036Isolation() {
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
  assert.equal(livePayrollDisbursements.enabled, false)
  assert.equal(isPayrollSimulatorEnabled(), false)
}

export function requirePg036Embedded() {
  requirePg036Isolation()
  assert.equal(
    process.env.DATABASE_URL === pg036EmbeddedSentinel &&
      process.env.DIRECT_URL === pg036EmbeddedSentinel,
    true,
    "PG-036 requires two embedded-only sentinels before provisioning",
  )
}

export async function verifyPg036Embedded(prisma: PrismaClient) {
  const url = process.env.DATABASE_URL
  assert.match(
    url ?? "",
    /^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/,
  )
  assert.equal(
    process.env.DIRECT_URL,
    undefined,
    "PGlite harness must clear the unused tooling environment before attaching",
  )
  process.env.DIRECT_URL = url
  const identity = await prisma.$queryRaw<
    { db: string; actor: string }[]
  >`SELECT current_database() AS db, current_user AS actor`
  assert.deepEqual(identity, [{ db: "postgres", actor: "postgres" }])
}

export async function pg036App(t: TestContext) {
  const savedEnv = {
    NODE_ENV: process.env.NODE_ENV,
    PAYROLL_LOCAL_SIMULATOR: process.env.PAYROLL_LOCAL_SIMULATOR,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
  }
  t.after(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  if (process.env.NODE_ENV === undefined) process.env.NODE_ENV = "test"
  if (process.env.PAYROLL_LOCAL_SIMULATOR === undefined)
    process.env.PAYROLL_LOCAL_SIMULATOR = "false"
  if (process.env.DATABASE_URL === undefined)
    process.env.DATABASE_URL = pg036EmbeddedSentinel
  if (process.env.DIRECT_URL === undefined)
    process.env.DIRECT_URL = pg036EmbeddedSentinel
  requirePg036Embedded()
  const app = await startPgliteApp(t)
  await verifyPg036Embedded(app.prisma)
  return app
}

export async function account(
  prisma: PrismaClient,
  label: string,
  role: Role = "ADMIN",
  flags: { isActive?: boolean; accountDeletedAt?: Date } = {},
) {
  const user = await prisma.user.create({
    data: {
      id: "pg036-" + label,
      email: label + "@pg036.example.test",
      fullName: "Synthetic " + label,
      passwordHash: "test-only",
      role,
      ...flags,
    },
  })
  return { ...(await issueSession(user)), user }
}

export type Actor = Pick<Awaited<ReturnType<typeof account>>, "token">
export function request(
  base: string,
  actor: Actor | undefined,
  path: string,
  method = "GET",
  body?: Record<string, unknown>,
) {
  return fetch(base + path, {
    method,
    headers: {
      ...(actor ? { Authorization: "Bearer " + actor.token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  })
}

export async function json<T>(response: Response, status = 200): Promise<T> {
  const data: unknown = await response.json()
  assert.equal(response.status, status, JSON.stringify(data))
  return data as T
}

export async function error(
  response: Response,
  status: number,
  message: string,
  code?: string,
) {
  const actual = await json(response, status)
  assert.deepEqual(actual, { error: message, ...(code ? { code } : {}) })
}

let nextPeriod = 0
type ItemFixture = {
  snapshot: string
  amount: string
  number?: string
  missingBase?: boolean
  unresolved?: boolean
}

export async function seedRun(
  prisma: PrismaClient,
  creator: string,
  approver: string,
  label: string,
  items: ItemFixture[] = [{ snapshot: "Synthetic Payroll", amount: "0.10" }],
  approval: "approved" | "draft" | "stale" | "no-event" = "approved",
  history = false,
  year = 2071,
) {
  const key = "pg036-" + label.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
  const startDate = new Date(Date.UTC(year, 0, ++nextPeriod * 3))
  const endDate = new Date(Date.UTC(year, 0, nextPeriod * 3 + 1))
  const effectiveFrom = new Date(Date.UTC(year - 1, 0, 1))
  const config = await prisma.payrollConfiguration.upsert({
    where: { effectiveFrom },
    create: {
      frequency: "MONTHLY",
      effectiveFrom,
      createdById: creator,
      changeReason: "Synthetic document fixture",
    },
    update: {},
  })
  const period = await prisma.payrollPeriod.create({
    data: {
      id: key + "-period",
      configurationId: config.id,
      createdById: creator,
      cutoffLabel: label,
      startDate,
      endDate,
    },
  })
  const run = await prisma.payrollRun.create({
    data: {
      id: key + "-run",
      createdById: creator,
      calculationCount: approval === "stale" || history ? 2 : 1,
      periodId: period.id,
    },
  })
  const calculation = await prisma.payrollRunCalculation.create({
    data: {
      id: key + "-calculation",
      runId: run.id,
      revision: history ? 2 : 1,
      status: "COMPLETE",
      createdById: creator,
      inputSnapshot: { syntheticFixture: label },
      calculatedItemCount: items.length,
    },
  })
  const obligations = []
  for (const [index, value] of items.entries()) {
    const id = key + "-" + String(index + 1).padStart(2, "0")
    await prisma.employee.create({
      data: {
        id,
        employeeId: "live-" + id,
        fullName: "Current " + id,
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    const item = await prisma.payrollRunItem.create({
      data: {
        id: id + "-item",
        calculationId: calculation.id,
        employeeId: id,
        employeeNameSnapshot: value.snapshot,
        employeeNumberSnapshot: value.number ?? "frozen-" + id,
        employmentTypeSnapshot: "FULL_TIME",
        status: "CALCULATED",
        currency: "PHP",
        grossAmount: value.amount,
        deductionsAmount: "0.00",
        netAmount: value.amount,
        compensationSnapshot: { fixture: "private-source" },
        attendanceSnapshot: {},
        warnings: [],
        blocks: [],
        components: {
          create: value.missingBase
            ? []
            : [
                {
                  name: "Base earnings",
                  componentType: "BASE_EARNING",
                  status: "CALCULATED",
                  amount: value.amount,
                  metadata: { private: label },
                },
                ...(value.unresolved
                  ? [
                      {
                        name: "Synthetic unresolved deduction",
                        componentType: "DEDUCTION" as const,
                        status: "UNRESOLVED" as const,
                        metadata: {},
                      },
                    ]
                  : []),
              ],
        },
      },
    })
    obligations.push(item)
  }
  const prior = history
    ? await prisma.payrollRunCalculation.create({
        data: {
          id: key + "-previous",
          runId: run.id,
          revision: 1,
          status: "COMPLETE",
          createdById: creator,
          inputSnapshot: {},
          calculatedItemCount: 1,
          items: {
            create: {
              id: key + "-previous-item",
              employeeId: obligations[0]!.employeeId,
              employeeNameSnapshot: "Prior revision worker",
              employeeNumberSnapshot: "Earlier number",
              employmentTypeSnapshot: "FULL_TIME",
              status: "CALCULATED",
              grossAmount: "1.50",
              deductionsAmount: "0.00",
              netAmount: "1.50",
              compensationSnapshot: {},
              attendanceSnapshot: {},
              warnings: [],
              blocks: [],
            },
          },
        },
      })
    : null
  if (approval === "approved" || approval === "stale")
    await prisma.payrollApprovalEvent.create({
      data: {
        calculationId: calculation.id,
        action: "PAYROLL_APPROVED",
        actorId: approver,
      },
    })
  if (approval !== "draft")
    await prisma.payrollRun.update({
      where: { id: run.id },
      data: { status: "APPROVED" },
    })
  return { run, calculation, prior, period, items: obligations }
}

export async function seedSlip(
  prisma: PrismaClient,
  itemId: string,
  actorId: string,
  label: string,
  published = false,
  reference = label,
) {
  return prisma.payrollPayslip.create({
    data: {
      id: "pg036-slip-" + label,
      itemId,
      reference,
      generatedBy: actorId,
      generatedAt: fixedTime,
      document: Buffer.from(
        "%PDF-1.4\nPG036 synthetic stored asset " + label + "\n%%EOF\n",
      ),
      ...(published ? { publishedAt: fixedTime, publishedBy: actorId } : {}),
    },
  })
}

export function seedConcern(
  prisma: PrismaClient,
  employeeId: string,
  creator: string,
  label: string,
  options: {
    type?: PayrollRequestType
    status?: PayrollRequestStatus
    withdrawnAt?: Date
    payslipId?: string
    createdAt?: Date
    adminMessage?: string
  } = {},
) {
  const { adminMessage, ...fields } = options
  const messageTime = new Date("2020-04-01T00:00:00.000Z")
  return prisma.payrollEmployeeRequest.create({
    data: {
      id: "pg036-request-" + label,
      employeeId,
      createdBy: creator,
      type: "PAYSLIP_CORRECTION",
      createdAt: fixedTime,
      ...fields,
      ...(fields.withdrawnAt
        ? { status: "CLOSED", withdrawnBy: creator }
        : fields.status === "CLOSED" || fields.status === "RESOLVED"
          ? { resolvedAt: fixedTime }
          : {}),
      messages: {
        create: [
          {
            actorId: creator,
            isAdmin: false,
            body: "Synthetic initial " + label,
            createdAt: messageTime,
          },
          ...(adminMessage
            ? [
                {
                  actorId: creator,
                  isAdmin: true,
                  body: adminMessage,
                  createdAt: new Date(messageTime.getTime() + 1),
                },
              ]
            : []),
        ],
      },
    },
  })
}

export const generatePath = (id: string) =>
  payroll + "/runs/" + id + "/generate-payslips"
export const publishPath = (id: string) =>
  payroll + "/runs/" + id + "/publish-payslips"
export const slipPath = (id: string) => payroll + "/payslips/" + id
export const concernPath = (id: string) => payroll + "/requests/" + id
export const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex")

export async function protectedState(prisma: PrismaClient) {
  return {
    rows: await prisma.payrollRun.findMany({ orderBy }),
    revisions: await prisma.payrollRunCalculation.findMany({ orderBy }),
    items: await prisma.payrollRunItem.findMany({ orderBy }),
    components: await prisma.payrollRunItemComponent.findMany({ orderBy }),
    approvals: await prisma.payrollApprovalEvent.findMany({ orderBy }),
    payouts: await prisma.payrollDisbursementBatch.findMany({ orderBy }),
    entries: await prisma.payrollDisbursementItem.findMany({ orderBy }),
    attempts: await prisma.payrollTransferAttempt.findMany({ orderBy }),
  }
}

export async function domainState(prisma: PrismaClient) {
  const slips = await prisma.payrollPayslip.findMany({ orderBy })
  return {
    upstream: await protectedState(prisma),
    slips: slips.map(({ document, ...fields }) => ({
      ...fields,
      sha256: digest(document),
    })),
    concerns: await prisma.payrollEmployeeRequest.findMany({ orderBy }),
    messages: await prisma.payrollRequestMessage.findMany({ orderBy }),
    audit: await prisma.workforceManagementChange.findMany({ orderBy }),
  }
}

export type PageOf<T> = {
  rows: T[]
  page: number
  pageSize: number
  total: number
}
export async function windowIds(
  response: Response,
  ids: string[],
  total: number,
  page = 1,
) {
  const result = await json<PageOf<{ id: string }>>(response)
  assert.deepEqual(
    { ...result, rows: result.rows.map(({ id }) => id) },
    { rows: ids, total, page, pageSize: 10 },
  )
}

export async function assertPdf(
  response: Response,
  disposition: "inline" | "attachment",
  reference: string,
  expected: Uint8Array,
) {
  const bytes = new Uint8Array(await response.arrayBuffer())
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("content-type"), "application/pdf")
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  assert.equal(response.headers.get("x-content-type-options"), "nosniff")
  const header = response.headers.get("content-disposition") ?? ""
  const match = /^(inline|attachment); filename=(?:"([^"]+)"|([^;"]+))$/.exec(
    header,
  )
  assert.deepEqual(
    [match?.[1], match?.[2] ?? match?.[3]],
    [
      disposition,
      (disposition === "inline" ? encodeURIComponent(reference) : reference) +
        ".pdf",
    ],
  )
  assert.equal(digest(bytes), digest(expected))
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString("ascii"), "%PDF-")
}
