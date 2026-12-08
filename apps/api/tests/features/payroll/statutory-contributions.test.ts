import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  monthlyStatutoryShares,
  statutoryAllocation,
} from "../../../src/features/payroll/payroll-statutory-contributions.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { payrollActor, payrollRequest } from "../../support/pg033-payroll.js"

const decimal = (value: string) => new Prisma.Decimal(value)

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
        include: { items: { include: { components: true } } },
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
