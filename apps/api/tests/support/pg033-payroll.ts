import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import type { PrismaClient, Role } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { startPgliteApp } from "./pglite-app.js"

export const embeddedGuard = "pg033-owned-pglite-only"
export const marker = "Synthetic <span id='pg033-marker'>Payroll</span>"
export const fixtureTime = new Date("2026-01-01T00:00:00.000Z")

export function requireEmbeddedGuard() {
  assert.equal(
    process.env.DATABASE_URL,
    embeddedGuard,
    "Missing runtime datasource guard",
  )
  assert.equal(
    process.env.DIRECT_URL,
    embeddedGuard,
    "Missing tooling datasource guard",
  )
}

export async function payrollFixture(t: TestContext) {
  const savedDatabaseUrl = process.env.DATABASE_URL
  const savedDirectUrl = process.env.DIRECT_URL
  t.after(() => {
    if (savedDatabaseUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = savedDatabaseUrl
    if (savedDirectUrl === undefined) delete process.env.DIRECT_URL
    else process.env.DIRECT_URL = savedDirectUrl
  })
  if (process.env.DATABASE_URL === undefined)
    process.env.DATABASE_URL = embeddedGuard
  if (process.env.DIRECT_URL === undefined)
    process.env.DIRECT_URL = embeddedGuard
  requireEmbeddedGuard()
  const fixture = await startPgliteApp(t)
  await bindEmbedded(fixture.prisma)
  return fixture
}

export async function bindEmbedded(prisma: PrismaClient) {
  const target = process.env.DATABASE_URL ?? ""
  assert.match(
    target,
    /^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/,
  )
  assert.equal(process.env.DIRECT_URL, undefined)
  process.env.DIRECT_URL = target
  const [identity] = await prisma.$queryRaw<
    { db: string; actor: string }[]
  >`SELECT current_database() AS db, current_user AS actor`
  assert.deepEqual(identity, { db: "postgres", actor: "postgres" })
}

export async function payrollActor(
  prisma: PrismaClient,
  key: string,
  role: Role,
) {
  const user = await prisma.user.create({
    data: {
      id: `pg033-${key}`,
      role,
      email: `${key}@pg033.example.test`,
      fullName: `Synthetic ${key}`,
      passwordHash: "synthetic-only",
    },
  })
  const { token, refreshToken } = await issueSession(user)
  return {
    user,
    token,
    refreshToken,
    headers: { Authorization: `Bearer ${token}` },
  }
}

export async function payrollRows(
  prisma: PrismaClient,
  createdById: string,
  year = 2026,
) {
  const monthly = await prisma.payrollConfiguration.create({
    data: {
      frequency: "MONTHLY",
      effectiveFrom: new Date(Date.UTC(year, 0, 1)),
      createdById,
      changeReason: "PG-033 synthetic fixture",
    },
  })
  const semi = await prisma.payrollConfiguration.create({
    data: {
      frequency: "SEMI_MONTHLY",
      firstCutoffDay: 15,
      effectiveFrom: new Date(Date.UTC(year - 1, 0, 1)),
      effectiveTo: new Date(Date.UTC(year - 1, 11, 31)),
      createdById,
      changeReason: "PG-033 synthetic fixture",
    },
  })
  const employee = await prisma.employee.create({
    data: {
      employeeId: "PG033-EMP-001",
      fullName: marker,
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      startDate: fixtureTime,
    },
  })
  return async function seed(
    index: number,
    options: {
      frequency?: "MONTHLY" | "SEMI_MONTHLY"
      status?:
        "DRAFT" | "CALCULATED" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED"
      authorId?: string
      revisions?: number
      eligibility?: "complete" | "blocked" | "review" | "zero"
      cutoff?: string
    } = {},
  ) {
    const id = `pg033-run-${String(index).padStart(2, "0")}`
    const status = options.status ?? "PENDING_APPROVAL"
    const revisionCount = options.revisions ?? (status === "DRAFT" ? 0 : 1)
    const date = new Date(Date.UTC(year, 0, index))
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId:
          options.frequency === "SEMI_MONTHLY" ? semi.id : monthly.id,
        createdById,
        startDate: date,
        endDate: date,
        cutoffLabel: options.cutoff ?? `PG033 cutoff ${index}`,
      },
    })
    await prisma.payrollRun.create({
      data: {
        id,
        periodId: period.id,
        createdById,
        status: status === "APPROVED" ? "PENDING_APPROVAL" : status,
        calculationCount: revisionCount,
        createdAt: fixtureTime,
      },
    })
    const revisions: { id: string; item: string }[] = []
    for (let revision = 1; revision <= revisionCount; revision++) {
      const calculationId = `${id}-revision-${revision}`
      const itemId = `${calculationId}-item`
      const eligibility = options.eligibility ?? "complete"
      await prisma.payrollRunCalculation.create({
        data: {
          id: calculationId,
          runId: id,
          revision,
          createdById: options.authorId ?? createdById,
          status:
            eligibility === "blocked"
              ? "BLOCKED"
              : eligibility === "review"
                ? "REVIEW_REQUIRED"
                : "COMPLETE",
          calculatedItemCount: eligibility === "complete" ? 1 : 0,
          blockedItemCount: eligibility === "blocked" ? 1 : 0,
          reviewItemCount: eligibility === "review" ? 1 : 0,
          grossTotal: "42500.00",
          deductionsTotal: "1000.00",
          netTotal: "41500.00",
          inputSnapshot: {},
          items: {
            create: {
              id: itemId,
              employeeId: employee.id,
              employeeNumberSnapshot: employee.employeeId,
              employeeNameSnapshot:
                index === 1
                  ? marker
                  : `Synthetic employee ${index} revision ${revision}`,
              employmentTypeSnapshot: "FULL_TIME",
              status: "CALCULATED",
              grossAmount: "42500.00",
              deductionsAmount: "1000.00",
              netAmount: "41500.00",
              compensationSnapshot: [],
              attendanceSnapshot: {},
              warnings: [],
              blocks: [],
            },
          },
        },
      })
      if (status !== "CALCULATED") {
        await prisma.payrollApprovalEvent.create({
          data: {
            calculationId,
            action:
              revision === 1 ? "PAYROLL_SUBMITTED" : "PAYROLL_RESUBMITTED",
            actorId: createdById,
            actorName: "Synthetic preparer",
            createdAt: fixtureTime,
          },
        })
      }
      if (status === "REJECTED" || status === "APPROVED") {
        await prisma.payrollApprovalEvent.create({
          data: {
            calculationId,
            action:
              status === "REJECTED" ? "PAYROLL_REJECTED" : "PAYROLL_APPROVED",
            actorId: createdById,
            actorName: "Synthetic preparer",
            reason:
              status === "REJECTED" ? "Synthetic amount needs review" : null,
            createdAt: new Date("2026-01-02"),
          },
        })
      }
      revisions.push({ id: calculationId, item: itemId })
    }
    if (status === "APPROVED")
      await prisma.payrollRun.update({ where: { id }, data: { status } })
    return {
      id,
      revisions,
      revision: revisions.at(-1)!,
      cutoff: period.cutoffLabel,
    }
  }
}

export async function payrollSnapshot(prisma: PrismaClient) {
  return {
    runs: await prisma.payrollRun.findMany({ orderBy: { id: "asc" } }),
    calculations: await prisma.payrollRunCalculation.findMany({
      orderBy: { id: "asc" },
    }),
    items: await prisma.payrollRunItem.findMany({ orderBy: { id: "asc" } }),
    components: await prisma.payrollRunItemComponent.findMany({
      orderBy: { id: "asc" },
    }),
    events: await prisma.payrollApprovalEvent.findMany({
      orderBy: { id: "asc" },
    }),
    audit: await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_RUN" },
      orderBy: { id: "asc" },
    }),
    payslips: await prisma.payrollPayslip.findMany({ orderBy: { id: "asc" } }),
    batches: await prisma.payrollDisbursementBatch.findMany({
      orderBy: { id: "asc" },
    }),
    transfers: await prisma.payrollTransferAttempt.findMany({
      orderBy: { id: "asc" },
    }),
  }
}

export async function payrollRequest(
  base: string,
  headers: Record<string, string>,
  path: string,
  body?: object,
) {
  const options = new Headers(headers)
  if (body) options.set("Content-Type", "application/json")
  const response = await fetch(`${base}/payroll${path}`, {
    method: body ? "POST" : "GET",
    headers: options,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json: unknown = await response.json()
  return { status: response.status, json }
}
