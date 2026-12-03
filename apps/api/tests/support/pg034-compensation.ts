import assert from "node:assert/strict"
import type { TestContext } from "node:test"
import type { PrismaClient, Role } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"
import { startPgliteApp } from "./pglite-app.js"

export const embedded = "pg034-owned-pglite-only"
export const compensationMarker =
  "PG034 literal <pg034-marker>Compensation</pg034-marker>"

export function requireEmbedded() {
  assert.equal(
    process.env.DATABASE_URL === embedded &&
      process.env.DIRECT_URL === embedded,
    true,
    "PG-034 requires both embedded-only guards",
  )
}

export async function bindEmbedded(prisma: PrismaClient) {
  const socket = process.env.DATABASE_URL ?? ""
  assert.match(
    socket,
    /^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/,
  )
  assert.equal(process.env.DIRECT_URL, undefined)
  process.env.DIRECT_URL = socket
  const [identity] = await prisma.$queryRaw<
    { name: string; role: string }[]
  >`SELECT current_database() AS name, current_user AS role`
  assert.deepEqual(identity, { name: "postgres", role: "postgres" })
}

export async function startCompensation(t: TestContext) {
  const runtime = process.env.DATABASE_URL
  const tooling = process.env.DIRECT_URL
  const defaultSelection = runtime !== embedded && tooling !== embedded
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
        if (runtime === undefined) delete process.env.DATABASE_URL
        else process.env.DATABASE_URL = runtime
        if (tooling === undefined) delete process.env.DIRECT_URL
        else process.env.DIRECT_URL = tooling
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
      id: "pg034-" + label,
      fullName: "Synthetic " + label,
      role,
      passwordHash: "fixture-only",
      email: label + "@pg034.example.test",
    },
  })
  const { token, refreshToken } = await issueSession(user)
  return {
    user,
    token,
    refreshToken,
    headers: { Authorization: "Bearer " + token },
  }
}

export const revision = {
  payType: "MONTHLY",
  baseRate: "72500.10",
  currency: "PHP",
  effectiveFrom: "2099-02-01",
  changeReason: "Synthetic compensation revision",
  components: [{ type: "ALLOWANCE", name: "Transport", amount: "1250.05" }],
}

export async function callCompensation(
  base: string,
  headers: Record<string, string>,
  suffix = "",
  body?: unknown,
) {
  const response = await fetch(base + "/payroll/compensation" + suffix, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...headers,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
  const json: unknown = await response.json()
  return { status: response.status, json }
}

export async function compensationState(prisma: PrismaClient) {
  return {
    employees: await prisma.employee.findMany({ orderBy: { id: "asc" } }),
    departments: await prisma.department.findMany({ orderBy: { id: "asc" } }),
    versions: await prisma.employeeCompensation.findMany({
      orderBy: { id: "asc" },
      include: { components: { orderBy: { id: "asc" } } },
    }),
    audit: await prisma.workforceManagementChange.findMany({
      where: { subjectType: "COMPENSATION" },
      orderBy: { id: "asc" },
    }),
    runs: await prisma.payrollRun.findMany({ orderBy: { id: "asc" } }),
    calculations: await prisma.payrollRunCalculation.findMany({
      orderBy: { id: "asc" },
    }),
    items: await prisma.payrollRunItem.findMany({ orderBy: { id: "asc" } }),
    itemComponents: await prisma.payrollRunItemComponent.findMany({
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

export function historyPath(id: string) {
  return "/" + id + "/history"
}
export function writePath(id: string) {
  return "/" + id + "/versions"
}

export async function seedVersion(
  prisma: PrismaClient,
  employeeId: string,
  createdById: string,
  start: string,
  end: string | null = null,
  payType: "MONTHLY" | "DAILY" | "HOURLY" = "MONTHLY",
) {
  return prisma.employeeCompensation.create({
    data: {
      employeeId,
      createdById,
      payType,
      baseRate: revision.baseRate,
      currency: "PHP",
      effectiveFrom: new Date(start),
      effectiveTo: end === null ? null : new Date(end),
      changeReason: revision.changeReason,
      components: {
        create: {
          type: "ALLOWANCE",
          name: "Transport",
          amount: "1250.05",
          calculationType: "FIXED",
        },
      },
    },
  })
}
