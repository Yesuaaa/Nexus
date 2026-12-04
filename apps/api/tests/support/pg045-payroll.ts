import assert from "node:assert/strict"
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client.js"
import {
  account,
  generatePath,
  publishPath,
  request,
} from "./pg036-payroll-documents.js"

export const self = "/api/staff/my-payroll"
export const amounts = { gross: "1050.50", deductions: "10.50", net: "1040.00" }
export const components = [
  { componentType: "BASE_EARNING", name: "Base", amount: "1000.25" },
  { componentType: "ALLOWANCE", name: "Allowance", amount: "50.25" },
  { componentType: "DEDUCTION", name: "Deduction", amount: "10.50" },
] as const

export async function actors(prisma: PrismaClient, label: string) {
  const owner = await account(prisma, label + "-owner", "STAFF")
  const foreign = await account(prisma, label + "-other", "STAFF")
  const unlinked = await account(prisma, label + "-unlinked", "STAFF")
  const admin = await account(prisma, label + "-admin", "ADMIN")
  const approver = await account(prisma, label + "-approver", "ADMIN")
  const employee = async (actor: typeof owner, suffix: string) =>
    prisma.employee.create({
      data: {
        employeeId: `PG045-${label}-${suffix}`,
        fullName: "Current synthetic " + suffix,
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        userId: actor.user.id,
        email: "PRIVATE-PG045-CONTACT",
      },
    })
  return {
    owner,
    foreign,
    unlinked,
    admin,
    approver,
    member: await employee(owner, "A"),
    other: await employee(foreign, "B"),
  }
}

export async function source(
  prisma: PrismaClient,
  fixture: Awaited<ReturnType<typeof actors>>,
  ordinal = 1,
  employeeId = fixture.member.id,
  endDate = new Date(Date.UTC(2071, 0, ordinal * 3 + 1)),
  extraComponents: Prisma.PayrollRunItemComponentUncheckedCreateWithoutItemInput[] = [],
) {
  const config = await prisma.payrollConfiguration.upsert({
    where: { effectiveFrom: new Date("2070-01-01T00:00:00Z") },
    create: {
      frequency: "MONTHLY",
      effectiveFrom: new Date("2070-01-01T00:00:00Z"),
      createdById: fixture.admin.user.id,
      changeReason: "Synthetic only",
    },
    update: {},
  })
  const period = await prisma.payrollPeriod.create({
    data: {
      configurationId: config.id,
      createdById: fixture.admin.user.id,
      cutoffLabel: `Synthetic cutoff ${ordinal}`,
      startDate: new Date(Date.UTC(2071, 0, ordinal * 3)),
      endDate,
    },
  })
  const run = await prisma.payrollRun.create({
    data: {
      createdById: fixture.admin.user.id,
      calculationCount: 1,
      periodId: period.id,
    },
  })
  const calculation = await prisma.payrollRunCalculation.create({
    data: {
      runId: run.id,
      revision: 1,
      status: "COMPLETE",
      createdById: fixture.admin.user.id,
      inputSnapshot: { synthetic: true },
      calculatedItemCount: 1,
    },
  })
  const item = await prisma.payrollRunItem.create({
    data: {
      calculationId: calculation.id,
      employeeId,
      employeeNameSnapshot: "Frozen synthetic worker",
      employeeNumberSnapshot: "SYNTHETIC-045",
      employmentTypeSnapshot: "FULL_TIME",
      status: "CALCULATED",
      currency: "PHP",
      grossAmount: amounts.gross,
      deductionsAmount: amounts.deductions,
      netAmount: amounts.net,
      compensationSnapshot: { secret: "PRIVATE-PG045-COMPENSATION" },
      attendanceSnapshot: {},
      warnings: [],
      blocks: [],
      components: {
        create: [
          ...components.map((part) => ({
            ...part,
            status: "CALCULATED" as const,
            metadata: { secret: "PRIVATE-PG045-METADATA" },
          })),
          ...extraComponents,
        ],
      },
    },
  })
  await prisma.payrollApprovalEvent.create({
    data: {
      calculationId: calculation.id,
      action: "PAYROLL_APPROVED",
      actorId: fixture.approver.user.id,
    },
  })
  await prisma.payrollRun.update({
    where: { id: run.id },
    data: { status: "APPROVED" },
  })
  return { period, run, item }
}

export async function publishFixture(
  prisma: PrismaClient,
  base: string,
  fixture: Awaited<ReturnType<typeof actors>>,
  ordinal = 1,
  published = true,
  employeeId = fixture.member.id,
  endDate?: Date,
) {
  const seeded = await source(prisma, fixture, ordinal, employeeId, endDate)
  const generated = await request(
    base,
    fixture.admin,
    generatePath(seeded.run.id),
    "POST",
  )
  assert.equal(generated.status, 200, await generated.clone().text())
  if (published) {
    const response = await request(
      base,
      fixture.admin,
      publishPath(seeded.run.id),
      "POST",
    )
    assert.equal(response.status, 200, await response.clone().text())
    assert.deepEqual(await response.json(), { total: 1, changed: 1 })
  }
  return {
    ...seeded,
    slip: await prisma.payrollPayslip.findUniqueOrThrow({
      where: { itemId: seeded.item.id },
    }),
  }
}

export function financialPdf(bytes: Uint8Array) {
  const pdf = Buffer.from(bytes).toString("latin1")
  assert.match(pdf, /^%PDF-1\.4/)
  assert.match(pdf, /\/ActualText <FEFF20B1>/)
  const values = [...pdf.matchAll(/\(([^()\r\n]*)\) Tj/g)].map((match) =>
    match[1].replace(/\\([0-7]{3})/g, (_, octal: string) =>
      String.fromCharCode(parseInt(octal, 8)),
    ),
  )
  for (const value of [
    "Frozen synthetic worker",
    "Base",
    "Allowance",
    "Deduction",
    "1,000.25",
    "50.25",
    "10.50",
    "1,050.50",
    "1,040.00",
  ]) {
    assert.ok(values.includes(value), `PDF operand ${value}`)
  }
}
