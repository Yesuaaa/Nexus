import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  monthlyStatutoryShares,
  statutoryAllocation,
  applyStatutoryContributions,
  revalidateStatutoryApproval,
} from "../../../src/features/payroll/payroll-statutory-contributions.js"
import type { PayrollEmployeeCalculationResult } from "../../../src/features/payroll/payroll-calculator.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

const decimal = (value: string) => new Prisma.Decimal(value)

for (const payType of ["HOURLY", "DAILY"] as const) {
  test(`${payType.toLowerCase()} statutory basis without supported review remains blocked`, async () => {
    const month = new Date("2026-01-01T00:00:00.000Z")
    const tx = {
      payrollStatutoryBasis: {
        findMany: async () => [
          {
            employeeId: "synthetic-employee",
            month,
            sss: decimal("30000"),
            philhealth: decimal("30000"),
            pagibig: decimal("10000"),
          },
        ],
      },
      employee: { findUnique: async () => ({ employmentType: "FULL_TIME" }) },
      payrollEmploymentPeriod: {
        findMany: async () => [
          {
            startDate: month,
            lastEmployedDate: null,
            verifiedAt: month,
            verifiedById: "reviewer",
          },
        ],
      },
      employeeCompensation: {
        findMany: async () => [
          {
            id: "hourly-version",
            payType,
            currency: "PHP",
            effectiveFrom: month,
            effectiveTo: null,
            baseRate: decimal("100"),
          },
        ],
      },
    } as unknown as Prisma.TransactionClient
    const run = {
      transitionTargetRunId: null,
      period: {
        startDate: month,
        endDate: new Date("2026-01-31T00:00:00.000Z"),
        configuration: {
          id: "monthly",
          frequency: "MONTHLY" as const,
          firstCutoffDay: null,
          effectiveFrom: month,
          effectiveTo: null,
        },
      },
    }
    const result = {
      employee: { id: "synthetic-employee" },
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as unknown as PayrollEmployeeCalculationResult
    await applyStatutoryContributions(tx, run, [result])
    assert.equal(result.status, "BLOCKED")
    assert.equal(result.grossAmount, null)
    assert.equal(result.netAmount, null)
    assert.match(
      result.blocks[0]!.message,
      payType === "HOURLY"
        ? /Hourly contributions require reviewed agency bases/
        : /Review statutory eligibility/,
    )
    if (payType === "HOURLY") {
      const staleTx = {
        ...tx,
        payrollStatutoryBasis: {
          findMany: async () => [
            {
              employeeId: "synthetic-employee",
              month,
              sss: decimal("30000"),
              philhealth: decimal("30000"),
              pagibig: decimal("10000"),
              hourlyCompensationId: "superseded-version",
              hourlyBasisEvidence: "Synthetic prior review",
            },
          ],
        },
      } as unknown as Prisma.TransactionClient
      const stale = {
        ...result,
        status: "CALCULATED",
        grossAmount: "30000.00",
        netAmount: "30000.00",
        deductionsAmount: "0.00",
        blocks: [],
      } as PayrollEmployeeCalculationResult
      await applyStatutoryContributions(staleTx, run, [stale])
      assert.equal(stale.status, "BLOCKED")
      assert.equal(stale.netAmount, null)
    }
  })
}

test(
  "reviewed hourly monthly agency bases require explicit evidence and retain contribution checks",
  { timeout: 120_000 },
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-12-11T08:00:00Z"),
    })
    const { prisma, base, db } = await startPgliteApp(t)
    const author = await payrollActor(
      prisma,
      "hourly-statutory-author",
      "ADMIN",
    )
    const reviewer = await payrollActor(
      prisma,
      "hourly-statutory-reviewer",
      "ADMIN",
    )
    const employee = await prisma.employee.create({
      data: {
        employeeId: "SYN-HOURLY-STAT",
        fullName: "Synthetic Hourly",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const compensation = `/compensation/${employee.id}`
    const post = async (path: string, body: object, status: number) => {
      const response = await payrollRequest(base, author.headers, path, body)
      assert.equal(response.status, status, JSON.stringify(response.json))
      return response
    }
    await post(
      `${compensation}/employment-periods`,
      {
        startDate: "2026-01-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    await post(
      `${compensation}/versions`,
      {
        payType: "HOURLY",
        baseRate: "100.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic hourly pay",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const salary = await prisma.employeeCompensation.findFirstOrThrow({
      where: { employeeId: employee.id, payType: "HOURLY" },
    })
    const evidence = {
      compensationId: salary.id,
      reference: "Synthetic reviewed agency bases",
      confirmedPhilhealthBasicExcludesPremiums: true,
      confirmedSssActualRemuneration: true,
      confirmedPagibigFundSalary: true,
    }
    const input = {
      month: "2026-01-01",
      sss: "30000.00",
      philhealth: "30000.00",
      pagibig: "10000.00",
      confirmedStandardPrivateEmployee: true,
      evidenceReference: "Synthetic monthly payroll record",
      hourlyEvidence: evidence,
    }
    await post(
      `${compensation}/statutory-bases`,
      {
        ...input,
        hourlyEvidence: { ...evidence, confirmedSssActualRemuneration: false },
      },
      400,
    )
    await post(
      `${compensation}/statutory-bases`,
      {
        ...input,
        hourlyEvidence: { ...evidence, compensationId: "wrong-version" },
      },
      409,
    )
    await post(
      `${compensation}/statutory-bases`,
      { ...input, month: "2026-12-01" },
      409,
    )
    await assert.rejects(
      db.query(
        `INSERT INTO "PayrollStatutoryBasis" (id, "employeeId", month, revision, sss, philhealth, pagibig, "evidenceReference", "createdById", "hourlyCompensationId") VALUES ('invalid-hourly-basis', $1, '2026-01-01', 999, 1, 1, 1, 'synthetic', $2, $3)`,
        [employee.id, author.user.id, salary.id],
      ),
      { code: "23514" },
    )
    await post(`${compensation}/statutory-bases`, input, 201)
    const basis = await prisma.payrollStatutoryBasis.findFirstOrThrow({
      where: { employeeId: employee.id },
    })
    assert.equal(basis.hourlyCompensationId, salary.id)
    assert.equal(basis.hourlyBasisEvidence, evidence.reference)
    await assert.rejects(
      db.query('DELETE FROM "EmployeeCompensation" WHERE id = $1', [salary.id]),
      { code: "23503" },
    )
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-01-01"),
        createdById: author.user.id,
        changeReason: "Synthetic monthly schedule",
      },
    })
    const run = {
      transitionTargetRunId: null,
      period: {
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-31"),
        configuration: {
          id: configuration.id,
          frequency: "MONTHLY" as const,
          firstCutoffDay: null,
          effectiveFrom: new Date("2026-01-01"),
          effectiveTo: null,
        },
      },
    }
    const approvalTx = {
      payrollRunItem: {
        findMany: async () => [{ employeeId: employee.id, components: [] }],
      },
      payrollStatutoryBasis: { findMany: async () => [basis] },
    } as unknown as Prisma.TransactionClient
    await assert.rejects(
      revalidateStatutoryApproval(
        approvalTx,
        run,
        "synthetic-calculation",
        true,
        author.user.id,
      ),
      /independent administrator/,
    )
    await assert.rejects(
      revalidateStatutoryApproval(
        approvalTx,
        run,
        "synthetic-calculation",
        true,
      ),
      /independent administrator/,
    )
    const result = {
      employee: { id: employee.id },
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as unknown as PayrollEmployeeCalculationResult
    await prisma.$transaction((tx) =>
      applyStatutoryContributions(tx, run, [result]),
    )
    assert.equal(result.status, "CALCULATED")
    assert.equal(result.deductionsAmount, "2450.00")
    assert.equal(result.netAmount, "27550.00")
    assert.equal(
      result.components.filter((line) => line.componentType === "DEDUCTION")
        .length,
      3,
    )
    assert.equal(result.components[0]!.metadata.hourlyCompensationId, salary.id)
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        startDate: run.period.startDate,
        endDate: run.period.endDate,
        cutoffLabel: "Synthetic hourly month",
        createdById: author.user.id,
      },
    })
    const payrollRun = await prisma.payrollRun.create({
      data: {
        periodId: period.id,
        createdById: author.user.id,
        status: "CALCULATED",
        calculationCount: 1,
      },
    })
    const calculation = await prisma.payrollRunCalculation.create({
      data: {
        runId: payrollRun.id,
        revision: 1,
        status: "COMPLETE",
        createdById: author.user.id,
        calculatedItemCount: 1,
        grossTotal: "30000.00",
        deductionsTotal: result.deductionsAmount!,
        netTotal: result.netAmount!,
        inputSnapshot: {},
        items: {
          create: {
            employeeId: employee.id,
            employeeNumberSnapshot: employee.employeeId,
            employeeNameSnapshot: employee.fullName,
            employmentTypeSnapshot: "FULL_TIME",
            status: "CALCULATED",
            grossAmount: result.grossAmount,
            deductionsAmount: result.deductionsAmount,
            netAmount: result.netAmount,
            compensationSnapshot: [],
            attendanceSnapshot: {},
            warnings: [],
            blocks: [],
            components: {
              create: result.components.map((line) => ({
                componentType: line.componentType,
                status: line.status,
                sourceId: line.sourceId,
                name: line.name,
                amount: line.amount,
                metadata: line.metadata,
              })),
            },
          },
        },
      },
    })
    await prisma.$transaction((tx) =>
      revalidateStatutoryApproval(
        tx,
        run,
        calculation.id,
        true,
        reviewer.user.id,
      ),
    )
    assert.equal(
      await prisma.payrollStatutoryObligation.count({
        where: { employeeId: employee.id },
      }),
      3,
    )
    assert.equal(
      await prisma.payrollStatutoryClaim.count({
        where: { obligation: { employeeId: employee.id } },
      }),
      6,
    )
    const semi = {
      ...run,
      period: {
        ...run.period,
        endDate: new Date("2026-01-15"),
        configuration: {
          ...run.period.configuration,
          frequency: "SEMI_MONTHLY" as const,
          firstCutoffDay: 15,
        },
      },
    }
    const blocked = {
      ...result,
      status: "CALCULATED",
      grossAmount: "30000.00",
      netAmount: "30000.00",
      deductionsAmount: "0.00",
      components: [],
      blocks: [],
    } as PayrollEmployeeCalculationResult
    await prisma.$transaction((tx) =>
      applyStatutoryContributions(tx, semi, [blocked]),
    )
    assert.equal(blocked.status, "BLOCKED")
  },
)

test("2026 contribution amounts match the SSS brackets, PhilHealth premium and Pag-IBIG rates", () => {
  const shares = (sss: string, philhealth: string, pagibig: string) =>
    monthlyStatutoryShares({
      sss: decimal(sss),
      philhealth: decimal(philhealth),
      pagibig: decimal(pagibig),
    })
  const amounts = (...bases: [string, string, string]) =>
    shares(...bases).map(({ employee, employer }) => [
      employee.toFixed(2),
      employer.toFixed(2),
    ])
  assert.deepEqual(amounts("5249.99", "9000", "1500"), [
    ["250.00", "510.00"],
    ["250.00", "250.00"],
    ["15.00", "30.00"],
  ])
  assert.deepEqual(amounts("5250", "100000.01", "1500.01"), [
    ["275.00", "560.00"],
    ["2500.00", "2500.00"],
    ["30.00", "30.00"],
  ])
  assert.deepEqual(amounts("14749.99", "10000", "10000")[0], [
    "725.00",
    "1460.00",
  ])
  assert.deepEqual(amounts("14750", "10000", "10000")[0], ["750.00", "1530.00"])
  assert.deepEqual(amounts("26500", "27400", "27400"), [
    ["1325.00", "2680.00"],
    ["685.00", "685.00"],
    ["200.00", "200.00"],
  ])
  assert.deepEqual(amounts("50000", "10000.20", "50000"), [
    ["1750.00", "3530.00"],
    ["250.00", "250.01"],
    ["200.00", "200.00"],
  ])
  const sss = shares("50000", "10000", "50000")[0]!
  assert.equal(sss.employeeRegular, "1000.00")
  assert.equal(sss.employeeMPF, "750.00")
  assert.equal(sss.employerMPF, "1500.00")
  assert.equal(sss.employerEC, "30.00")
  assert.deepEqual(
    [0, 1, 2].map((slot) => {
      const { employee, employer } = statutoryAllocation(
        decimal("600.01"),
        decimal("1200.00"),
        slot,
      )
      return [employee.toFixed(2), employer.toFixed(2)]
    }),
    [
      ["600.01", "1200.00"],
      ["300.00", "0.00"],
      ["300.01", "1200.00"],
    ],
  )
})

test(
  "statutory approval stores one monthly obligation per agency and prevents duplicate claims",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base, db } = await startPgliteApp(t)
    const author = await payrollActor(prisma, "statutory-author", "ADMIN")
    const reviewer = await payrollActor(prisma, "statutory-reviewer", "ADMIN")
    const superadmin = await payrollActor(
      prisma,
      "statutory-superadmin",
      "SUPERADMIN",
    )
    const staff = await payrollActor(prisma, "statutory-staff", "STAFF")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "STAT-001",
        fullName: "Synthetic statutory employee",
        startDate: new Date("2026-01-01"),
        employmentType: "FULL_TIME",
      },
    })
    const compensation = `/compensation/${employee.id}`
    const bases = compensation + "/statutory-bases"
    async function post(
      path: string,
      body: object,
      status: number,
      headers = author.headers,
    ) {
      const result = await payrollRequest(base, headers, path, body)
      assert.equal(result.status, status, JSON.stringify(result.json))
    }
    await post(
      compensation + "/employment-periods",
      {
        startDate: "2026-01-01",
        lastEmployedDate: null,
        reason: "Synthetic verified employment",
      },
      201,
    )
    await post(
      compensation + "/versions",
      {
        payType: "MONTHLY",
        baseRate: "27400.00",
        effectiveFrom: "2026-01-01",
        changeReason: "Synthetic salary",
        currency: "PHP",
        components: [],
      },
      201,
    )
    const schedule = await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 15,
        effectiveFrom: new Date("2026-01-01"),
        effectiveTo: new Date("2026-06-30"),
        createdById: author.user.id,
        changeReason: "Synthetic payroll schedule",
      },
    })
    const monthly = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2026-07-01"),
        createdById: author.user.id,
        changeReason: "Synthetic monthly schedule",
      },
    })
    async function run(
      start: string,
      end: string,
      configurationId = schedule.id,
    ) {
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId,
          startDate: new Date(start),
          endDate: new Date(end),
          cutoffLabel: start,
          createdById: author.user.id,
        },
      })
      return prisma.payrollRun.create({
        data: { periodId: period.id, createdById: author.user.id },
      })
    }
    async function calculate(runId: string) {
      await post(`/runs/${runId}/calculate`, {}, 200)
      return prisma.payrollRunCalculation.findFirstOrThrow({
        where: { runId },
        orderBy: { revision: "desc" },
        include: {
          items: { include: { components: true, premiumEvidence: true } },
        },
      })
    }
    const input = {
      month: "2026-02-01",
      sss: "27400.00",
      philhealth: "27400.00",
      pagibig: "27400.00",
      confirmedStandardPrivateEmployee: true,
      evidenceReference: "SYNTHETIC-AUTH-001",
    }
    await post(bases, input, 403, superadmin.headers)
    await post(bases, input, 403, staff.headers)
    await post(
      bases,
      { ...input, confirmedStandardPrivateEmployee: false },
      400,
    )
    await post(bases, { ...input, month: "2027-02-01" }, 400)
    await post(bases, input, 201)
    assert.equal(
      (await payrollRequest(base, superadmin.headers, bases)).status,
      200,
    )
    assert.equal((await payrollRequest(base, staff.headers, bases)).status, 403)
    const first = await run("2026-02-01", "2026-02-15")
    const second = await run("2026-02-16", "2026-02-28")
    assert.equal((await calculate(second.id)).blockedItemCount, 1)
    const stale = await calculate(first.id)
    await post(
      bases,
      { ...input, evidenceReference: "SYNTHETIC-AUTH-002" },
      201,
    )
    await post(`/runs/${first.id}/submit`, { calculationId: stale.id }, 409)
    const current = await calculate(first.id)
    assert.equal(current.netTotal.toFixed(2), "12570.00")
    const finalItem = current.items[0]!
    const intermediate = finalItem.premiumEvidence!.evidence as {
      calculationId: string
      itemId: string
      baseCalculation: {
        grossAmount: string
        components: {
          id: string
          componentType: string
          metadata: Record<string, unknown>
        }[]
      }
    }
    assert.equal(intermediate.calculationId, current.id)
    assert.equal(intermediate.itemId, finalItem.id)
    assert.equal(intermediate.baseCalculation.grossAmount, "13700.00")
    assert.ok(
      finalItem.components.some(
        (line) =>
          line.metadata &&
          typeof line.metadata === "object" &&
          !Array.isArray(line.metadata) &&
          "statutoryAgency" in line.metadata,
      ),
    )
    assert.ok(
      intermediate.baseCalculation.components.every(
        (line) => !("statutoryAgency" in line.metadata),
      ),
    )
    assert.ok(
      intermediate.baseCalculation.components.every((line) =>
        finalItem.components.some((saved) => saved.id === line.id),
      ),
    )
    await post(`/runs/${first.id}/submit`, { calculationId: current.id }, 200)
    assert.equal(await prisma.payrollStatutoryObligation.count(), 0)
    const attempts = await Promise.all(
      [1, 2].map(() =>
        payrollRequest(base, reviewer.headers, `/runs/${first.id}/approve`, {
          calculationId: current.id,
        }),
      ),
    )
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409])
    await post(bases, input, 409)
    const final = await calculate(second.id)
    assert.equal(final.netTotal.toFixed(2), "12570.00")
    await post(`/runs/${second.id}/submit`, { calculationId: final.id }, 200)
    await post(
      `/runs/${second.id}/approve`,
      { calculationId: final.id },
      200,
      reviewer.headers,
    )
    const obligations = await prisma.payrollStatutoryObligation.findMany({
      include: {
        claims: { orderBy: { slot: "asc" }, include: { component: true } },
      },
    })
    assert.equal(obligations.length, 3)
    for (const obligation of obligations) {
      assert.deepEqual(
        obligation.claims.map(({ slot }) => slot),
        [1, 2],
      )
      const [firstClaim, secondClaim] = obligation.claims
      assert.equal(
        (firstClaim!.component.metadata as { employerShare: string })
          .employerShare,
        "0.00",
      )
      const monthlyEmployer = (
        obligation.snapshot as { monthlyEmployerShare: string }
      ).monthlyEmployerShare
      assert.equal(
        (secondClaim!.component.metadata as { employerShare: string })
          .employerShare,
        monthlyEmployer,
      )
    }
    const [obligation] = obligations
    const missing = await run("2026-03-01", "2026-03-15")
    assert.equal((await calculate(missing.id)).blockedItemCount, 1)
    await post(bases, { ...input, month: "2026-07-01" }, 201)
    const monthlyRun = await run("2026-07-01", "2026-07-31", monthly.id)
    const july = await calculate(monthlyRun.id)
    assert.equal(july.netTotal.toFixed(2), "25140.00")
    await post(`/runs/${monthlyRun.id}/submit`, { calculationId: july.id }, 200)
    await post(
      `/runs/${monthlyRun.id}/approve`,
      { calculationId: july.id },
      200,
      reviewer.headers,
    )
    assert.equal(await prisma.payrollStatutoryObligation.count(), 6)
    assert.equal(await prisma.payrollStatutoryClaim.count(), 12)
    const future = await run("2027-01-01", "2027-01-31", monthly.id)
    assert.equal((await calculate(future.id)).blockedItemCount, 1)
    await assert.rejects(
      db.query(
        'INSERT INTO "PayrollStatutoryClaim" ("obligationId", "slot", "componentId") VALUES ($1, 1, $2)',
        [obligation!.id, obligation!.claims[0]!.componentId],
      ),
      { code: "23505" },
    )
    await assert.rejects(
      db.query('DELETE FROM "PayrollStatutoryObligation" WHERE "id" = $1', [
        obligation!.id,
      ]),
      /immutable/,
    )
  },
)
