import assert from "node:assert/strict"
import { test } from "node:test"
import {
  Role,
  WorkforceManagementAction,
} from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  compensationState,
  embedded as pg034Embedded,
  startCompensation,
} from "../../support/pg034-compensation.js"
import {
  embeddedGuard,
  payrollFixture,
  payrollRequest,
  payrollRows,
  payrollSnapshot,
} from "../../support/pg033-payroll.js"

function startApprovalEvidence(t: Parameters<typeof startPgliteApp>[0]) {
  if (
    process.env.DATABASE_URL === embeddedGuard ||
    process.env.DIRECT_URL === embeddedGuard
  )
    return payrollFixture(t)
  return startPgliteApp(t)
}

test(
  "Payroll Phase 3 period and run reads enforce the existing Payroll role split",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startApprovalEvidence(t)

    async function actor(
      key: string,
      role: Role,
      options: { active?: boolean; deleted?: boolean } = {},
    ) {
      const user = await prisma.user.create({
        data: {
          id: `payroll-phase3-${key}`,
          role,
          email: `${key}@payroll-phase3.test`,
          passwordHash: "not-a-real-password-hash",
          isActive: options.active ?? true,
          accountDeletedAt: options.deleted
            ? new Date("2026-11-15T00:00:00.000Z")
            : null,
        },
      })
      return {
        user,
        headers: {
          Authorization: `Bearer ${(await issueSession(user)).token}`,
        },
      }
    }

    const admin = await actor("admin", Role.ADMIN)
    const superadmin = await actor("superadmin", Role.SUPERADMIN)
    const staff = await actor("staff", Role.STAFF)
    const client = await actor("client", Role.USER)
    const inactiveAdmin = await actor("inactive-admin", Role.ADMIN, {
      active: false,
    })
    const deletedSuperadmin = await actor(
      "deleted-superadmin",
      Role.SUPERADMIN,
      { deleted: true },
    )

    for (const path of [
      "/payroll/periods",
      "/payroll/runs",
      "/payroll/approvals",
    ]) {
      for (const user of [admin, superadmin]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 200, `${path} should be readable`)
      }
      for (const user of [staff, client]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 403, `${path} should deny this role`)
      }
      for (const user of [inactiveAdmin, deletedSuperadmin]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(response.status, 401, `${path} should deny this account`)
      }
      const anonymous = await fetch(`${base}${path}`)
      assert.equal(anonymous.status, 401, `${path} should require a session`)
    }

    // PG-033-F001-A002-T002 preserves the existing status loop and expands exact read boundaries.
    const expired = await actor("expired", Role.ADMIN)
    const revoked = await actor("revoked", Role.ADMIN)
    await prisma.session.updateMany({
      where: { userId: expired.user.id },
      data: { expiresAt: new Date("2020-01-01") },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const seed = await payrollRows(prisma, admin.user.id)
    const row = await seed(1)
    const before = await payrollSnapshot(prisma)
    const paths = [
      "/runs",
      "/periods?year=2026",
      "/approvals",
      `/runs/${row.id}`,
      `/runs/${row.id}/approval-history`,
      `/runs/${row.id}/items?calculationId=${row.revision.id}`,
      `/runs/${row.id}/items/${row.revision.item}`,
    ]
    for (const path of paths) {
      for (const allowed of [admin, superadmin]) {
        const response = await payrollRequest(base, allowed.headers, path)
        assert.equal(response.status, 200)
        assert.match(JSON.stringify(response.json), new RegExp(row.id))
      }
      for (const denied of [staff, client])
        assert.deepEqual(await payrollRequest(base, denied.headers, path), {
          status: 403,
          json: { error: "Insufficient permissions" },
        })
      for (const denied of [inactiveAdmin, deletedSuperadmin, expired, revoked])
        assert.deepEqual(await payrollRequest(base, denied.headers, path), {
          status: 401,
          json: { error: "Invalid or expired session" },
        })
      assert.deepEqual(await payrollRequest(base, {}, path), {
        status: 401,
        json: { error: "Authentication required" },
      })
    }
    assert.deepEqual(await payrollSnapshot(prisma), before)

    // PG-039-F002-A011-T011 extends the original role split to period routes.
    const pg039PeriodState = await prisma.payrollPeriod.findMany({
      orderBy: { id: "asc" },
    })
    const pg039Checks = []
    for (const path of ["/periods?year=2026", "/periods/current"]) {
      for (const allowed of [admin, superadmin]) {
        const actual = await payrollRequest(base, allowed.headers, path)
        pg039Checks.push({ actual, expected: 200 })
      }
      for (const denied of [staff, client]) {
        const actual = await payrollRequest(base, denied.headers, path)
        pg039Checks.push({
          actual,
          expected: 403,
          error: "Insufficient permissions",
        })
      }
      for (const denied of [
        inactiveAdmin,
        deletedSuperadmin,
        expired,
        revoked,
      ]) {
        const actual = await payrollRequest(base, denied.headers, path)
        pg039Checks.push({
          actual,
          expected: 401,
          error: "Invalid or expired session",
        })
      }
      pg039Checks.push({
        actual: await payrollRequest(base, {}, path),
        expected: 401,
        error: "Authentication required",
      })
    }
    assert.deepEqual(await payrollSnapshot(prisma), before)
    assert.deepEqual(
      await prisma.payrollPeriod.findMany({ orderBy: { id: "asc" } }),
      pg039PeriodState,
    )
    for (const { actual, expected, error } of pg039Checks) {
      assert.equal(actual.status, expected)
      if (error) assert.deepEqual(actual.json, { error })
    }
    const periodsPage = await payrollRequest(
      base,
      admin.headers,
      "/periods?year=2026",
    )
    assert.equal(periodsPage.status, 200)
    const periodPageBody = periodsPage.json as {
      rows: Record<string, unknown>[]
      total: number
      page: number
      pageSize: number
    }
    assert.deepEqual(Object.keys(periodPageBody).sort(), [
      "page",
      "pageSize",
      "rows",
      "total",
    ])
    assert.equal(periodPageBody.total, 1)
    assert.deepEqual(Object.keys(periodPageBody.rows[0]!).sort(), [
      "configuration",
      "configurationId",
      "createdAt",
      "createdBy",
      "currency",
      "cutoffLabel",
      "endDate",
      "firstCutoffDay",
      "frequency",
      "id",
      "run",
      "startDate",
      "status",
    ])
    const periodConfiguration =
      await prisma.payrollConfiguration.findUniqueOrThrow({
        where: {
          id: periodPageBody.rows[0]!.configurationId as string,
        },
      })
    const expectedConfiguration = {
      id: periodConfiguration.id,
      frequency: periodConfiguration.frequency,
      firstCutoffDay: periodConfiguration.firstCutoffDay,
      currency: "PHP",
      effectiveFrom: periodConfiguration.effectiveFrom
        .toISOString()
        .slice(0, 10),
      effectiveTo:
        periodConfiguration.effectiveTo?.toISOString().slice(0, 10) ?? null,
    }
    assert.deepEqual(
      periodPageBody.rows[0]!.configuration,
      expectedConfiguration,
    )
    assert.deepEqual(await payrollSnapshot(prisma), before)
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2023-12-31T16:15:00Z"),
    })
    try {
      const emptyReader = await actor("pg039-no-schedule", Role.ADMIN)
      assert.deepEqual(
        await payrollRequest(base, emptyReader.headers, "/periods/current"),
        {
          status: 200,
          json: { today: "2024-01-01", candidate: null, period: null },
        },
      )
      t.mock.timers.setTime(new Date("2026-11-30T16:15:00Z").getTime())
      const currentReaders = [
        await actor("pg039-current-admin", Role.ADMIN),
        await actor("pg039-current-superadmin", Role.SUPERADMIN),
      ]
      const config = await prisma.payrollConfiguration.findFirstOrThrow({
        where: { frequency: "MONTHLY" },
      })
      const period = await prisma.payrollPeriod.create({
        data: {
          configurationId: config.id,
          createdById: admin.user.id,
          startDate: new Date("2026-12-01"),
          endDate: new Date("2026-12-31"),
          cutoffLabel: "2026-12",
        },
      })
      const draft = await prisma.payrollRun.create({
        data: { periodId: period.id, createdById: admin.user.id },
      })
      const expectedCandidate = {
        configurationId: config.id,
        frequency: "MONTHLY",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
        cutoffLabel: "2026-12",
      }
      const currentBaseline = await payrollSnapshot(prisma)
      const results = await Promise.all(
        currentReaders.map(({ headers }) =>
          payrollRequest(base, headers, "/periods/current"),
        ),
      )
      assert.deepEqual(await payrollSnapshot(prisma), currentBaseline)
      for (const result of results) {
        const current = result.json as {
          today: string
          candidate: unknown
          period: {
            id: string
            status: string
            run: { id: string; status: string; latestCalculation: unknown }
            configuration: unknown
          }
        }
        assert.equal(result.status, 200)
        assert.deepEqual(Object.keys(current).sort(), [
          "candidate",
          "period",
          "today",
        ])
        assert.equal(current.today, "2026-12-01")
        assert.deepEqual(current.candidate, expectedCandidate)
        assert.deepEqual(Object.keys(current.period).sort(), [
          "configuration",
          "configurationId",
          "createdAt",
          "createdBy",
          "currency",
          "cutoffLabel",
          "endDate",
          "firstCutoffDay",
          "frequency",
          "id",
          "run",
          "startDate",
          "status",
        ])
        assert.deepEqual(current.period.configuration, expectedConfiguration)
        assert.equal(current.period.id, period.id)
        assert.equal(current.period.status, "OPEN")
        assert.deepEqual(current.period.run, {
          id: draft.id,
          status: "DRAFT",
          latestCalculation: null,
          createdAt: draft.createdAt.toISOString(),
        })
        assert.deepEqual(Object.keys(current.period.run).sort(), [
          "createdAt",
          "id",
          "latestCalculation",
          "status",
        ])
      }
    } finally {
      t.mock.timers.reset()
    }
  },
)

test(
  "Admin can generate periods, create and recalculate a draft run with immutable revisions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } =
      process.env.DATABASE_URL === pg034Embedded ||
      process.env.DIRECT_URL === pg034Embedded
        ? await startCompensation(t)
        : await startApprovalEvidence(t)
    const admin = await actor(prisma, "phase3-run-admin", Role.ADMIN)
    const superadmin = await actor(
      prisma,
      "phase3-run-superadmin",
      Role.SUPERADMIN,
    )
    const staff = await actor(prisma, "phase3-run-staff", Role.STAFF)
    const client = await actor(prisma, "phase3-run-client", Role.USER)

    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Phase 3 route fixture",
      },
    })

    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    assert.equal(generatedResponse.status, 201)
    const generated = (await generatedResponse.json()) as {
      year: number
      createdCount: number
      total: number
      rows: { id: string; startDate: string; endDate: string }[]
    }
    assert.equal(generated.year, 2026)
    assert.equal(generated.createdCount, 12)
    assert.equal(generated.total, 12)

    const duplicateGeneration = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    assert.equal(duplicateGeneration.status, 201)
    assert.equal(
      ((await duplicateGeneration.json()) as { createdCount: number })
        .createdCount,
      0,
    )

    const invalidYear = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 1899 }),
    })
    assert.equal(invalidYear.status, 400)

    const periodsResponse = await fetch(`${base}/payroll/periods?year=2026`, {
      headers: admin.headers,
    })
    assert.equal(periodsResponse.status, 200)
    assert.equal(
      ((await periodsResponse.json()) as { total: number }).total,
      12,
    )

    const november = generated.rows.find(
      (period) => period.startDate === "2026-11-01",
    )
    assert.ok(november)
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    assert.equal(runResponse.status, 201)
    const run = (await runResponse.json()) as {
      id: string
      status: string
      reference: string
    }
    assert.equal(run.status, "DRAFT")
    const uncalculatedSubmission = await fetch(
      `${base}/payroll/runs/${run.id}/submit`,
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId: "missing-calculation" }),
      },
    )
    assert.equal(uncalculatedSubmission.status, 409)

    const duplicateBefore = await payrollSnapshot(prisma)
    const duplicateRun = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    assert.deepEqual(
      {
        status: duplicateRun.status,
        json: await duplicateRun.json(),
      },
      {
        status: 409,
        json: { error: "A payroll run already exists for this period" },
      },
    )
    assert.deepEqual(await payrollSnapshot(prisma), duplicateBefore)
    const initialRunAudit = await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
    })
    assert.equal(initialRunAudit.length, 1)
    assert.deepEqual(
      {
        action: initialRunAudit[0]?.action,
        actorAccountId: initialRunAudit[0]?.actorAccountId,
        actorRoleAtTime: initialRunAudit[0]?.actorRoleAtTime,
        origin: initialRunAudit[0]?.origin,
        changes: initialRunAudit[0]?.changes,
      },
      {
        action: WorkforceManagementAction.PAYROLL_RUN_CREATED,
        actorAccountId: admin.user.id,
        actorRoleAtTime: "ADMIN",
        origin: "PAYROLL_MANAGEMENT",
        changes: { periodId: november.id, runReference: run.reference },
      },
    )
    assert.match(initialRunAudit[0]?.operationId ?? "", /^[0-9a-f-]{36}$/)

    // PG-039-F003-A016-T016: exercise strict recognized generation inputs.
    const periodCheckpoint = await prisma.payrollPeriod.findMany({
      orderBy: { startDate: "asc" },
    })
    const generationAttempts = await Promise.all(
      [
        [],
        { year: "2026" },
        { year: 2026.5 },
        { year: 1899 },
        { year: 10000 },
        { year: 2026, actorId: superadmin.user.id },
      ].map((payload) =>
        payrollRequest(base, admin.headers, "/periods", payload),
      ),
    )
    const afterGenerationDenials = await prisma.payrollPeriod.findMany({
      orderBy: { startDate: "asc" },
    })
    assert.deepEqual(afterGenerationDenials, periodCheckpoint)
    assert.deepEqual(
      generationAttempts.map(({ status }) => status),
      Array(6).fill(400),
    )
    assert.deepEqual(
      periodCheckpoint.map(({ id }) => id),
      generated.rows.map(({ id }) => id),
    )
    assert.equal(generated.rows[1]?.startDate, "2026-02-01")
    assert.equal(generated.rows[1]?.endDate, "2026-02-28")

    // PG-039-F003-A017-T017: invalid create input and exact persisted draft.
    const draftCheckpoint = await payrollSnapshot(prisma)
    const invalidDrafts = await Promise.all(
      [
        [],
        {},
        { periodId: 1 },
        { periodId: "" },
        { periodId: "x".repeat(81) },
        { periodId: november.id, actorId: superadmin.user.id },
      ].map((payload) => payrollRequest(base, admin.headers, "/runs", payload)),
    )
    const absentPeriod = await payrollRequest(base, admin.headers, "/runs", {
      periodId: "pg039-missing-period",
    })
    assert.deepEqual(await payrollSnapshot(prisma), draftCheckpoint)
    assert.deepEqual(
      invalidDrafts.map(({ status }) => status),
      Array(6).fill(400),
    )
    assert.equal(absentPeriod.status, 404)
    assert.deepEqual(
      draftCheckpoint.runs.map(
        ({ id, periodId, status, calculationCount, createdById }) => ({
          id,
          periodId,
          status,
          calculationCount,
          createdById,
        }),
      ),
      [
        {
          id: run.id,
          periodId: november.id,
          status: "DRAFT",
          calculationCount: 0,
          createdById: admin.user.id,
        },
      ],
    )

    // PG-039-F002-A013-T013: validate recognized filters and stable read scope.
    const invalidQueries = [
      "page=0",
      "page=-1",
      "page=1.5",
      "page=1&page=2",
      "status=DRAFT&status=APPROVED",
      "status=UNKNOWN",
      "frequency=MONTHLY&frequency=SEMI_MONTHLY",
      "frequency=WEEKLY",
      "search=a&search=b",
      `search=${"x".repeat(101)}`,
    ]
    const filterResults = await Promise.all(
      invalidQueries.map((query) =>
        payrollRequest(base, admin.headers, "/runs?" + query),
      ),
    )
    const maxSearch = await payrollRequest(
      base,
      superadmin.headers,
      "/runs?search=" + "x".repeat(100),
    )
    assert.deepEqual(await payrollSnapshot(prisma), draftCheckpoint)
    for (const actual of filterResults)
      assert.deepEqual(actual, {
        status: 400,
        json: { error: "Invalid payroll run filters" },
      })
    assert.deepEqual(maxSearch, {
      status: 200,
      json: { rows: [], total: 0, page: 1, pageSize: 10 },
    })
    const filterPeriods = periodCheckpoint.filter(
      ({ id }) => id !== november.id,
    )
    const fixtureRuns: string[] = []
    try {
      for (const [index, period] of filterPeriods.entries()) {
        const literal = ["%", "_", "\\"][index] ?? "lookalike"
        const id = "pg039-filter-" + String(index).padStart(2, "0")
        await prisma.payrollPeriod.update({
          where: { id: period.id },
          data: { cutoffLabel: "PG039 query " + literal },
        })
        await prisma.payrollRun.create({
          data: {
            id,
            periodId: period.id,
            createdById: admin.user.id,
            createdAt: new Date("2026-01-01"),
          },
        })
        fixtureRuns.push(id)
      }
      const fixtureBefore = await payrollSnapshot(prisma)
      async function pageOf(query: string, page: number) {
        const search = new URLSearchParams({
          search: query,
          status: "DRAFT",
          frequency: "MONTHLY",
          page: String(page),
        })
        const result = await payrollRequest(
          base,
          superadmin.headers,
          "/runs?" + search,
        )
        return {
          status: result.status,
          ...(result.json as { rows: { id: string }[]; total: number }),
        }
      }
      const match = await Promise.all(
        ["%", "_", "\\"].map((literal) => pageOf("pg039 QUERY " + literal, 1)),
      )
      const firstPage = await pageOf("PG039 query", 1)
      const secondPage = await pageOf("PG039 query", 2)
      assert.deepEqual(await payrollSnapshot(prisma), fixtureBefore)
      for (const [index, actual] of match.entries()) {
        assert.deepEqual(
          [actual.status, actual.total, actual.rows.map(({ id }) => id)],
          [200, 1, [fixtureRuns[index]]],
        )
      }
      const descending = [...fixtureRuns].reverse()
      assert.deepEqual(
        [firstPage.status, firstPage.total, firstPage.rows.map(({ id }) => id)],
        [200, 11, descending.slice(0, 10)],
      )
      assert.deepEqual(
        [
          secondPage.status,
          secondPage.total,
          secondPage.rows.map(({ id }) => id),
        ],
        [200, 11, descending.slice(10)],
      )
    } finally {
      await prisma.payrollRun.deleteMany({ where: { id: { in: fixtureRuns } } })
      for (const { id, cutoffLabel } of filterPeriods)
        await prisma.payrollPeriod.update({
          where: { id },
          data: { cutoffLabel },
        })
    }

    const selectionPeriods = periodCheckpoint
      .filter(({ startDate }) =>
        ["2026-01-01", "2026-02-01"].includes(
          startDate.toISOString().slice(0, 10),
        ),
      )
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    const selectedRuns: string[] = []
    for (const selectedPeriod of selectionPeriods) {
      const response = await payrollRequest(base, admin.headers, "/runs", {
        periodId: selectedPeriod.id,
      })
      assert.equal(response.status, 201)
      selectedRuns.push((response.json as { id: string }).id)
    }
    assert.notEqual(selectedRuns[0], selectedRuns[1])
    const persistedSelections = await prisma.payrollRun.findMany({
      where: { id: { in: selectedRuns } },
      orderBy: { period: { startDate: "asc" } },
      include: { period: true },
    })
    assert.deepEqual(
      persistedSelections.map(({ id, periodId, createdById, status }) => ({
        id,
        periodId,
        createdById,
        status,
      })),
      selectionPeriods.map((period) => ({
        id: selectedRuns[selectionPeriods.indexOf(period)],
        periodId: period.id,
        createdById: admin.user.id,
        status: "DRAFT",
      })),
    )
    const selectionAudits = await prisma.workforceManagementChange.findMany({
      where: {
        subjectType: "PAYROLL_RUN",
        subjectId: { in: selectedRuns },
      },
      orderBy: { subjectId: "asc" },
    })
    assert.equal(selectionAudits.length, 2)
    for (const audit of selectionAudits) {
      assert.equal(audit.action, WorkforceManagementAction.PAYROLL_RUN_CREATED)
      assert.equal(audit.actorAccountId, admin.user.id)
      assert.equal(audit.origin, "PAYROLL_MANAGEMENT")
      assert.match(audit.operationId, /^[0-9a-f-]{36}$/)
      assert.deepEqual(audit.changes, {
        periodId: persistedSelections.find(({ id }) => id === audit.subjectId)
          ?.periodId,
        runReference: persistedSelections.find(
          ({ id }) => id === audit.subjectId,
        )?.reference,
      })
    }

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-EMP-01",
        fullName: "Payroll Test Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Phase 3 calculation fixture",
        components: {
          create: [
            {
              type: "ALLOWANCE",
              name: "Internet",
              amount: "500.00",
              calculationType: "FIXED",
            },
          ],
        },
      },
    })
    const sourceCompensation =
      await prisma.employeeCompensation.findFirstOrThrow({
        where: { employeeId: employee.id },
        include: { components: true },
      })

    const calculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(calculatedResponse.status, 200)
    const calculated = (await calculatedResponse.json()) as {
      status: string
      latestCalculation: {
        id: string
        revision: number
        status: string
        grossTotal: string
      }
    }
    assert.equal(calculated.status, "CALCULATED")
    assert.equal(calculated.latestCalculation.revision, 1)
    assert.equal(calculated.latestCalculation.status, "COMPLETE")
    assert.equal(calculated.latestCalculation.grossTotal, "25500.00")
    const persistedCalculation =
      await prisma.payrollRunCalculation.findUniqueOrThrow({
        where: { id: calculated.latestCalculation.id },
        include: {
          items: {
            include: { components: true },
          },
        },
      })
    const sourcePeriod = await prisma.payrollPeriod.findUniqueOrThrow({
      where: { id: november.id },
      include: { configuration: true },
    })
    assert.deepEqual(
      {
        runId: persistedCalculation.runId,
        revision: persistedCalculation.revision,
        status: persistedCalculation.status,
        createdById: persistedCalculation.createdById,
        calculatedItemCount: persistedCalculation.calculatedItemCount,
        reviewItemCount: persistedCalculation.reviewItemCount,
        blockedItemCount: persistedCalculation.blockedItemCount,
        grossTotal: persistedCalculation.grossTotal.toFixed(2),
        inputSnapshot: persistedCalculation.inputSnapshot,
      },
      {
        runId: run.id,
        revision: 1,
        status: "COMPLETE",
        createdById: admin.user.id,
        calculatedItemCount: 1,
        reviewItemCount: 0,
        blockedItemCount: 0,
        grossTotal: "25500.00",
        inputSnapshot: {
          algorithmVersion: "conservative-1",
          period: {
            id: sourcePeriod.id,
            startDate: "2026-11-01",
            endDate: "2026-11-30",
            configurationId: sourcePeriod.configurationId,
            frequency: "MONTHLY",
            firstCutoffDay: null,
            currency: "PHP",
          },
          employeeCount: 1,
          totalsIncludeOnly:
            "CALCULATED items; review and blocked results are excluded",
        },
      },
    )
    assert.deepEqual(
      persistedCalculation.items.map(({ employeeId, status }) => ({
        employeeId,
        status,
      })),
      [{ employeeId: employee.id, status: "CALCULATED" }],
    )
    assert.deepEqual(persistedCalculation.items[0]?.compensationSnapshot, [
      {
        id: sourceCompensation.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        components: [
          {
            id: sourceCompensation.components[0]?.id,
            type: "ALLOWANCE",
            name: "Internet",
            amount: "500.00",
            calculationType: "FIXED",
          },
        ],
      },
    ])
    assert.deepEqual(
      persistedCalculation.items[0]?.components.map(
        ({ componentType, status, sourceId, name, amount }) => ({
          componentType,
          status,
          sourceId,
          name,
          amount: amount?.toFixed(2) ?? null,
        }),
      ),
      [
        {
          componentType: "BASE_EARNING",
          status: "CALCULATED",
          sourceId: sourceCompensation.id,
          name: "Monthly base pay",
          amount: "25000.00",
        },
        {
          componentType: "ALLOWANCE",
          status: "CALCULATED",
          sourceId: sourceCompensation.components[0]?.id,
          name: "Internet",
          amount: "500.00",
        },
      ],
    )
    assert.deepEqual(persistedCalculation.items[0]?.attendanceSnapshot, {
      policyMissing: true,
      expectedWorkdays: [],
      workdays: [],
      overtimeAdjustments: [],
    })
    const calculateAudit =
      await prisma.workforceManagementChange.findFirstOrThrow({
        where: {
          subjectType: "PAYROLL_RUN",
          subjectId: run.id,
          action: WorkforceManagementAction.PAYROLL_CALCULATED,
        },
      })
    assert.equal(calculateAudit.actorAccountId, admin.user.id)
    assert.equal(calculateAudit.actorRoleAtTime, "ADMIN")
    assert.equal(calculateAudit.origin, "PAYROLL_MANAGEMENT")
    assert.match(calculateAudit.operationId, /^[0-9a-f-]{36}$/)
    assert.deepEqual(calculateAudit.changes, {
      calculationId: persistedCalculation.id,
      previousCalculationId: null,
      revision: 1,
    })

    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    assert.equal(itemsResponse.status, 200)
    const items = (await itemsResponse.json()) as {
      total: number
      rows: {
        id: string
        employeeName: string
        grossAmount: string
        compensationSnapshot: { id: string; baseRate: string }[]
        components: {
          componentType: string
          status: string
          sourceId: string | null
          name: string
          amount: string | null
        }[]
      }[]
    }
    assert.equal(items.total, 1)
    assert.equal(items.rows[0]?.employeeName, "Payroll Test Employee")
    assert.equal(items.rows[0]?.grossAmount, "25500.00")
    assert.equal(items.rows[0]?.compensationSnapshot[0]?.baseRate, "25000.00")
    assert.deepEqual(
      items.rows[0]?.components.map(
        ({ componentType, status, sourceId, name, amount }) => ({
          componentType,
          status,
          sourceId,
          name,
          amount,
        }),
      ),
      [
        {
          componentType: "BASE_EARNING",
          status: "CALCULATED",
          sourceId: sourceCompensation.id,
          name: "Monthly base pay",
          amount: "25000.00",
        },
        {
          componentType: "ALLOWANCE",
          status: "CALCULATED",
          sourceId: sourceCompensation.components[0]?.id,
          name: "Internet",
          amount: "500.00",
        },
      ],
    )

    const itemResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items/${items.rows[0]!.id}`,
      { headers: admin.headers },
    )
    assert.equal(itemResponse.status, 200)

    // PG-039-F002-A014-T014 checks exact parent and revision scoping.
    const parentBefore = await payrollSnapshot(prisma)
    const foreignRunId = "pg039-missing-run"
    const scopes = await Promise.all([
      payrollRequest(
        base,
        superadmin.headers,
        `/runs/${run.id}/items?calculationId=pg039-missing-revision`,
      ),
      payrollRequest(
        base,
        superadmin.headers,
        `/runs/${foreignRunId}/items/${items.rows[0]!.id}`,
      ),
      payrollRequest(
        base,
        admin.headers,
        `/runs/${run.id}/items?calculationId=invalid%20revision`,
      ),
      payrollRequest(base, admin.headers, "/runs/invalid%20run"),
    ])
    assert.deepEqual(await payrollSnapshot(prisma), parentBefore)
    assert.deepEqual(
      scopes.map(({ status }) => status),
      [404, 404, 400, 400],
    )
    assert.deepEqual(scopes[0]?.json, {
      error: "Payroll calculation revision not found",
    })
    assert.deepEqual(scopes[1]?.json, { error: "Payroll run item not found" })

    // PG-034-F008-A002-T023 observes immutable calculation inputs independently.
    const pg034Before = await compensationState(prisma)
    const futureCompensationInput = {
      payType: "MONTHLY",
      baseRate: "30000.00",
      currency: "PHP",
      effectiveFrom: "2099-01-01",
      changeReason: "Future compensation must preserve historical payroll",
      components: [],
    }
    const createFutureCompensation = () =>
      fetch(`${base}/payroll/compensation/${employee.id}/versions`, {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify(futureCompensationInput),
      })
    const futureCompensation = await createFutureCompensation()
    assert.equal(
      futureCompensation.status,
      201,
      await futureCompensation.text(),
    )
    assert.equal((await createFutureCompensation()).status, 409)
    assert.equal(
      await prisma.employeeCompensation.count({
        where: { employeeId: employee.id },
      }),
      2,
      "retrying the committed effective-date update must not create a duplicate version",
    )
    const pg034After = await compensationState(prisma)
    for (const boundary of [
      "employees",
      "runs",
      "calculations",
      "items",
      "itemComponents",
      "payslips",
      "batches",
      "transfers",
    ] as const)
      assert.deepEqual(pg034After[boundary], pg034Before[boundary])
    assert.equal(
      pg034Before.items
        .find(({ id }) => id === items.rows[0]?.id)
        ?.grossAmount?.toFixed(2),
      "25500.00",
    )
    const originalCompensation = pg034Before.versions.find(
      ({ employeeId }) => employeeId === employee.id,
    )
    assert.equal(
      items.rows[0]?.compensationSnapshot[0]?.id,
      originalCompensation?.id,
    )
    await prisma.employee.update({
      where: { id: employee.id },
      data: { fullName: "Updated Payroll Test Employee" },
    })
    const recalculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(recalculatedResponse.status, 200)
    const recalculated = (await recalculatedResponse.json()) as {
      calculationCount: number
      calculationHistory: { revision: number; id: string }[]
    }
    assert.equal(recalculated.calculationCount, 2)
    const historicalItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items`,
      { headers: admin.headers },
    )
    assert.equal(historicalItemsResponse.status, 200)
    const historicalItems = (await historicalItemsResponse.json()) as {
      rows: {
        grossAmount: string
        compensationSnapshot: { baseRate: string }[]
      }[]
    }
    assert.equal(historicalItems.rows[0]?.grossAmount, "25500.00")
    assert.equal(
      historicalItems.rows[0]?.compensationSnapshot[0]?.baseRate,
      "25000.00",
    )
    assert.deepEqual(
      recalculated.calculationHistory.map(({ revision }) => revision),
      [2, 1],
    )

    const latestItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items`,
      { headers: admin.headers },
    )
    const latestItems = (await latestItemsResponse.json()) as {
      rows: { employeeName: string }[]
    }
    assert.equal(
      latestItems.rows[0]?.employeeName,
      "Updated Payroll Test Employee",
    )

    const firstRevisionItemsResponse = await fetch(
      `${base}/payroll/runs/${run.id}/items?calculationId=${recalculated.calculationHistory[1]!.id}`,
      { headers: admin.headers },
    )
    const firstRevisionItems = (await firstRevisionItemsResponse.json()) as {
      rows: { employeeName: string }[]
    }
    assert.equal(
      firstRevisionItems.rows[0]?.employeeName,
      "Payroll Test Employee",
    )

    const superadminRead = await fetch(`${base}/payroll/runs/${run.id}`, {
      headers: superadmin.headers,
    })
    assert.equal(superadminRead.status, 200)
    const superadminCalculate = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: superadmin.headers },
    )
    assert.equal(superadminCalculate.status, 403)
    for (const user of [staff, client]) {
      const read = await fetch(`${base}/payroll/runs/${run.id}`, {
        headers: user.headers,
      })
      assert.equal(read.status, 403)
      const mutate = await fetch(`${base}/payroll/runs`, {
        method: "POST",
        headers: { ...user.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ periodId: november.id }),
      })
      assert.equal(mutate.status, 403)
    }

    const reviewer = await actor(prisma, "phase4-reviewer", Role.ADMIN)
    const calculator = await actor(prisma, "phase4-calculator", Role.ADMIN)
    const approvalRequest = (
      user: typeof admin,
      action: "submit" | "approve" | "reject",
      calculationId: string,
      reason?: string,
      extra?: object,
    ) =>
      fetch(`${base}/payroll/runs/${run.id}/${action}`, {
        method: "POST",
        headers: { ...user.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId, reason, ...extra }),
      })
    const secondId = recalculated.calculationHistory[0]!.id
    assert.equal(
      (
        await approvalRequest(
          reviewer,
          "submit",
          recalculated.calculationHistory[1]!.id,
        )
      ).status,
      409,
    )
    const authored = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: calculator.headers,
    })
    assert.equal(authored.status, 200)
    const authoredId = (
      (await authored.json()) as { latestCalculation: { id: string } }
    ).latestCalculation.id
    assert.equal(
      (await approvalRequest(reviewer, "submit", secondId)).status,
      409,
    )
    const submission = await approvalRequest(
      reviewer,
      "submit",
      authoredId,
      undefined,
      {
        actorId: admin.user.id,
        status: "APPROVED",
      },
    )
    assert.equal(submission.status, 200, await submission.text())
    assert.equal(
      (await approvalRequest(reviewer, "submit", authoredId)).status,
      409,
    )
    const readApprovalState = async () => ({
      run: await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }),
      revisions: await prisma.payrollRunCalculation.findMany({
        where: { runId: run.id },
        orderBy: { revision: "asc" },
        include: {
          items: {
            orderBy: { id: "asc" },
            include: { components: { orderBy: { id: "asc" } } },
          },
        },
      }),
      events: await prisma.payrollApprovalEvent.findMany({
        where: { calculation: { runId: run.id } },
        orderBy: { id: "asc" },
      }),
      audit: await prisma.workforceManagementChange.findMany({
        where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
        orderBy: { id: "asc" },
      }),
    })
    const beforeDeniedApproval = await readApprovalState()
    const originalNodeEnv = process.env.NODE_ENV
    const originalSimulator = process.env.PAYROLL_LOCAL_SIMULATOR
    try {
      process.env.NODE_ENV = "development"
      for (const enabled of ["true", "false"]) {
        process.env.PAYROLL_LOCAL_SIMULATOR = enabled
        for (const user of [admin, calculator]) {
          const denied = await approvalRequest(user, "approve", authoredId)
          assert.equal(denied.status, 403, `Simulator setting: ${enabled}`)
          assert.deepEqual(await readApprovalState(), beforeDeniedApproval)
        }
      }
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = originalNodeEnv
      if (originalSimulator === undefined)
        delete process.env.PAYROLL_LOCAL_SIMULATOR
      else process.env.PAYROLL_LOCAL_SIMULATOR = originalSimulator
    }
    for (const denied of [superadmin, staff, client]) {
      assert.equal(
        (await approvalRequest(denied, "approve", authoredId)).status,
        403,
      )
      assert.equal(
        (await approvalRequest(denied, "reject", authoredId, "Check totals"))
          .status,
        403,
      )
    }
    assert.deepEqual(await readApprovalState(), beforeDeniedApproval)

    // PG-033-F004-A003-T012 checks operation guards through actual sessions.
    const inactive = await actor(prisma, "pg033-inactive-decider", Role.ADMIN)
    const revoked = await actor(prisma, "pg033-revoked-decider", Role.ADMIN)
    await prisma.user.update({
      where: { id: inactive.user.id },
      data: { isActive: false },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const actorCases = [
      ...[superadmin, staff, client].map(({ headers }) => ({
        headers,
        status: 403,
        error: "Insufficient permissions",
      })),
      ...[inactive, revoked].map(({ headers }) => ({
        headers,
        status: 401,
        error: "Invalid or expired session",
      })),
      { headers: {}, status: 401, error: "Authentication required" },
    ]
    const deniedBaseline = await payrollSnapshot(prisma)
    for (const { headers, status, error } of actorCases) {
      for (const action of ["submit", "approve", "reject"] as const) {
        assert.deepEqual(
          await payrollRequest(base, headers, `/runs/${run.id}/${action}`, {
            calculationId: authoredId,
            reason: "Synthetic review",
          }),
          { status, json: { error } },
        )
      }
    }
    assert.deepEqual(await payrollSnapshot(prisma), deniedBaseline)
    assert.equal(
      (await approvalRequest(reviewer, "reject", authoredId, " ")).status,
      400,
    )
    const calculate = () =>
      fetch(`${base}/payroll/runs/${run.id}/calculate`, {
        method: "POST",
        headers: admin.headers,
      })
    // PG-039-F004-A019-T019 observes denial state independently of HTTP status.
    const blockedCalculationBefore = await payrollSnapshot(prisma)
    assert.equal(
      (await prisma.payrollRun.findUniqueOrThrow({ where: { id: run.id } }))
        .status,
      "PENDING_APPROVAL",
    )
    const pendingCalculation = await calculate()
    assert.equal(pendingCalculation.status, 409)
    assert.deepEqual(await pendingCalculation.json(), {
      error: "Pending or approved payroll runs cannot be recalculated",
    })
    const missingCalculation = await payrollRequest(
      base,
      admin.headers,
      "/runs/pg039-missing-run/calculate",
      {},
    )
    const blockedCalculationAfter = await payrollSnapshot(prisma)
    assert.deepEqual(blockedCalculationAfter, blockedCalculationBefore)
    assert.equal(missingCalculation.status, 404)
    assert.deepEqual(missingCalculation.json, {
      error: "Payroll run not found",
    })

    // PG-039-F005-A026-T026 keeps 5/500 bounds distinct from workflow state.
    const decisionBoundaryBefore = await payrollSnapshot(prisma)
    const invalidDecisionResponses = await Promise.all(
      [" abcd ", " " + "x".repeat(501) + " "].map((reason) =>
        approvalRequest(reviewer, "reject", authoredId, reason),
      ),
    )
    const invalidDecisionBody = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/reject`,
      {
        calculationId: 1,
        reason: "Valid synthetic reason",
      },
    )
    assert.deepEqual(await payrollSnapshot(prisma), decisionBoundaryBefore)
    assert.deepEqual(
      invalidDecisionResponses.map(({ status }) => status),
      [400, 400],
    )
    assert.deepEqual(invalidDecisionBody, {
      status: 400,
      json: { error: "A valid calculation revision is required" },
    })
    assert.equal(
      (await approvalRequest(reviewer, "reject", authoredId, "Check totals"))
        .status,
      200,
    )
    const rejectedState = await readApprovalState()
    assert.equal(
      rejectedState.events.find(
        ({ calculationId, action }) =>
          calculationId === authoredId && action === "PAYROLL_SUBMITTED",
      )?.actorId,
      reviewer.user.id,
    )
    const siblingPeriod = await prisma.payrollPeriod.create({
      data: {
        configurationId: sourcePeriod.configurationId,
        startDate: new Date("2027-01-01"),
        endDate: new Date("2027-01-31"),
        cutoffLabel: "Sibling payroll run for wrong-parent guard",
        createdById: admin.user.id,
      },
    })
    const sibling = await prisma.payrollRun.create({
      data: {
        periodId: siblingPeriod.id,
        createdById: admin.user.id,
      },
    })
    const deferredFinancial = await payrollSnapshot(prisma)
    // PG-039-F005-A025-T025 adds a real sibling before recalculation.
    const wrongParent = await payrollRequest(
      base,
      admin.headers,
      `/runs/${sibling.id}/submit`,
      {
        calculationId: authoredId,
      },
    )
    assert.deepEqual(await payrollSnapshot(prisma), deferredFinancial)
    assert.equal(wrongParent.status, 409)
    assert.equal(
      (await approvalRequest(reviewer, "submit", authoredId)).status,
      409,
    )
    const revised = await calculate()
    assert.equal(revised.status, 200)
    const revisedId = (
      (await revised.json()) as { latestCalculation: { id: string } }
    ).latestCalculation.id
    assert.equal(
      (await approvalRequest(admin, "submit", revisedId)).status,
      200,
    )
    const forged = await payrollRequest(
      base,
      reviewer.headers,
      `/runs/${run.id}/approve`,
      {
        calculationId: authoredId,
        actorId: admin.user.id,
        status: "APPROVED",
      },
    )
    assert.deepEqual(forged, {
      status: 409,
      json: {
        error:
          "The payroll calculation changed; refresh and review the current revision",
      },
    })
    const beforeStaleApproval = await readApprovalState()
    assert.equal(beforeStaleApproval.run.status, "PENDING_APPROVAL")
    assert.equal(
      (await approvalRequest(reviewer, "approve", authoredId)).status,
      409,
    )
    assert.deepEqual(await readApprovalState(), beforeStaleApproval)
    const competing = await Promise.all([
      approvalRequest(reviewer, "approve", revisedId),
      approvalRequest(calculator, "approve", revisedId),
    ])
    assert.deepEqual(competing.map(({ status }) => status).sort(), [200, 409])
    const approvedState = await readApprovalState()

    // PG-039-F004-A020-T020 keeps previous item/components immutable across revision.
    const finalFinancial = await payrollSnapshot(prisma)
    const previousItems = deferredFinancial.items.filter(
      ({ calculationId }) => calculationId === authoredId,
    )
    const previousIds = previousItems.map(({ id }) => id)
    assert.ok(previousIds.length > 0)
    assert.deepEqual(
      finalFinancial.items.filter(
        ({ calculationId }) => calculationId === authoredId,
      ),
      previousItems,
    )
    assert.deepEqual(
      finalFinancial.components.filter(({ itemId }) =>
        previousIds.includes(itemId),
      ),
      deferredFinancial.components.filter(({ itemId }) =>
        previousIds.includes(itemId),
      ),
    )
    assert.deepEqual(finalFinancial.payslips, deferredFinancial.payslips)
    assert.deepEqual(finalFinancial.batches, deferredFinancial.batches)

    // PG-033-F005-A003-T015 verifies decision attribution, revision and independent financial rows.
    const decisionsByAction = Object.fromEntries(
      approvedState.events.map((event) => [event.action, event]),
    )
    const approvedBy =
      competing[0]!.status === 200 ? reviewer.user.id : calculator.user.id
    for (const [action, calculationId, actorId] of [
      ["PAYROLL_SUBMITTED", authoredId, reviewer.user.id],
      ["PAYROLL_REJECTED", authoredId, reviewer.user.id],
      ["PAYROLL_RESUBMITTED", revisedId, admin.user.id],
      ["PAYROLL_APPROVED", revisedId, approvedBy],
    ] as const) {
      assert.equal(decisionsByAction[action]?.calculationId, calculationId)
      assert.equal(decisionsByAction[action]?.actorId, actorId)
      const audit = approvedState.audit.find((event) => event.action === action)
      assert.equal(audit?.actorAccountId, actorId)
      assert.equal(audit?.actorRoleAtTime, "ADMIN")
      assert.equal(audit?.origin, "PAYROLL_MANAGEMENT")
      assert.match(audit?.operationId ?? "", /^[0-9a-f-]{36}$/)
      assert.equal(
        (audit?.changes as { calculationId?: string }).calculationId,
        calculationId,
      )
    }
    const returnedPriorRevision = approvedState.events.find(
      ({ action, calculationId }) =>
        action === "PAYROLL_RETURNED_FOR_REVISION" &&
        calculationId === authoredId,
    )
    assert.deepEqual(
      returnedPriorRevision && {
        action: returnedPriorRevision.action,
        calculationId: returnedPriorRevision.calculationId,
        actorId: returnedPriorRevision.actorId,
      },
      {
        action: "PAYROLL_RETURNED_FOR_REVISION",
        calculationId: authoredId,
        actorId: admin.user.id,
      },
    )
    const returnedAudit = approvedState.audit.find(
      ({ action }) => action === "PAYROLL_RETURNED_FOR_REVISION",
    )
    assert.equal(returnedAudit?.actorAccountId, admin.user.id)
    assert.equal(returnedAudit?.actorRoleAtTime, "ADMIN")
    assert.equal(returnedAudit?.origin, "PAYROLL_MANAGEMENT")
    assert.match(returnedAudit?.operationId ?? "", /^[0-9a-f-]{36}$/)
    assert.deepEqual(returnedAudit?.changes, {
      calculationId: authoredId,
    })
    assert.equal(approvedState.run.status, "APPROVED")
    assert.deepEqual(
      approvedState.revisions.find(({ id }) => id === authoredId),
      rejectedState.revisions.find(({ id }) => id === authoredId),
    )
    const currentFinancial = await payrollSnapshot(prisma)
    assert.deepEqual(
      currentFinancial.runs.find(({ id }) => id === sibling.id),
      sibling,
    )
    assert.deepEqual(currentFinancial.payslips, deferredFinancial.payslips)
    assert.deepEqual(currentFinancial.batches, deferredFinancial.batches)
    assert.deepEqual(currentFinancial.transfers, deferredFinancial.transfers)
    assert.equal(
      (await approvalRequest(reviewer, "approve", revisedId)).status,
      409,
    )
    assert.equal(
      (await approvalRequest(reviewer, "reject", revisedId, "Check totals"))
        .status,
      409,
    )
    const approvedCalculation = await calculate()
    assert.equal(approvedCalculation.status, 409)
    assert.deepEqual(await approvedCalculation.json(), {
      error: "Pending or approved payroll runs cannot be recalculated",
    })
    assert.deepEqual(await readApprovalState(), approvedState)
    const queue = await fetch(`${base}/payroll/approvals`, {
      headers: superadmin.headers,
    })
    assert.equal(queue.status, 200)
    assert.equal(((await queue.json()) as { total: number }).total, 1)
    const history = await fetch(
      `${base}/payroll/runs/${run.id}/approval-history`,
      { headers: superadmin.headers },
    )
    assert.equal(history.status, 200)
    const events = (await history.json()) as {
      action: string
      calculationId: string
      reason: string | null
    }[]
    assert.equal(events.length, 5)
    assert.equal(
      events.find(({ action }) => action === "PAYROLL_REJECTED")?.reason,
      "Check totals",
    )
    assert.equal(
      events.find(({ action }) => action === "PAYROLL_APPROVED")?.calculationId,
      revisedId,
    )
    const december = generated.rows.find(
      ({ startDate }) => startDate === "2026-12-01",
    )!
    const concurrentRun = await prisma.payrollRun.create({
      data: { periodId: december.id, createdById: admin.user.id },
    })
    const concurrentCalculation = await fetch(
      `${base}/payroll/runs/${concurrentRun.id}/calculate`,
      {
        method: "POST",
        headers: admin.headers,
      },
    )
    assert.equal(concurrentCalculation.status, 200)
    const concurrentId = (
      (await concurrentCalculation.json()) as {
        latestCalculation: { id: string }
      }
    ).latestCalculation.id
    const decide = (action: "submit" | "approve" | "reject") =>
      fetch(`${base}/payroll/runs/${concurrentRun.id}/${action}`, {
        method: "POST",
        headers: { ...reviewer.headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          calculationId: concurrentId,
          reason: action === "reject" ? "Check totals" : undefined,
        }),
      })
    assert.equal((await decide("submit")).status, 200)
    const conflicting = await Promise.all([decide("approve"), decide("reject")])
    assert.deepEqual(conflicting.map(({ status }) => status).sort(), [200, 409])
    const decisions = await prisma.payrollApprovalEvent.findMany({
      where: {
        calculationId: concurrentId,
        action: { in: ["PAYROLL_APPROVED", "PAYROLL_REJECTED"] },
      },
    })
    assert.equal(decisions.length, 1)
    const decidedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: concurrentRun.id },
    })
    assert.equal(
      decidedRun.status,
      decisions[0]!.action === "PAYROLL_APPROVED" ? "APPROVED" : "REJECTED",
    )
    const payrollEvents = await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
      orderBy: { createdAt: "asc" },
    })
    assert.deepEqual(
      payrollEvents.map(({ action }) => action),
      [
        WorkforceManagementAction.PAYROLL_RUN_CREATED,
        WorkforceManagementAction.PAYROLL_CALCULATED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_SUBMITTED,
        WorkforceManagementAction.PAYROLL_REJECTED,
        WorkforceManagementAction.PAYROLL_RECALCULATED,
        WorkforceManagementAction.PAYROLL_RETURNED_FOR_REVISION,
        WorkforceManagementAction.PAYROLL_RESUBMITTED,
        WorkforceManagementAction.PAYROLL_APPROVED,
      ],
    )
    for (const event of payrollEvents) {
      const changes = event.changes as Record<string, unknown>
      assert.equal(Object.hasOwn(changes, "grossTotal"), false)
      assert.equal(Object.hasOwn(changes, "baseRate"), false)
      assert.equal(Object.hasOwn(changes, "amount"), false)
    }

    // T014 reads prior/current and a genuinely foreign revision after prior assertions settle.
    const scopedBefore = await payrollSnapshot(prisma)
    const itemPage = (runId: string, search = "") =>
      payrollRequest(base, superadmin.headers, `/runs/${runId}/items${search}`)
    const [priorItems, currentItems, emptyItems, foreignRevision, foreignItem] =
      await Promise.all([
        itemPage(run.id, `?calculationId=${authoredId}&search=phase3-emp-01`),
        itemPage(run.id),
        itemPage(sibling.id),
        itemPage(run.id, `?calculationId=${concurrentId}`),
        payrollRequest(
          base,
          superadmin.headers,
          `/runs/${concurrentRun.id}/items/${items.rows[0]!.id}`,
        ),
      ])
    assert.deepEqual(await payrollSnapshot(prisma), scopedBefore)
    for (const [response, revisionId] of [
      [priorItems, authoredId],
      [currentItems, revisedId],
    ] as const) {
      const parsed = response.json as {
        calculationId: string
        rows: { id: string }[]
        total: number
        page: number
        pageSize: number
      }
      assert.equal(response.status, 200)
      assert.equal(parsed.calculationId, revisionId)
      assert.deepEqual([parsed.total, parsed.page, parsed.pageSize], [1, 1, 10])
      assert.deepEqual(
        parsed.rows.map(({ id }) => id),
        scopedBefore.items
          .filter(({ calculationId }) => calculationId === revisionId)
          .map(({ id }) => id),
      )
    }
    assert.deepEqual(emptyItems, {
      status: 200,
      json: { rows: [], total: 0, page: 1, pageSize: 10, calculationId: null },
    })
    assert.deepEqual(foreignRevision, {
      status: 404,
      json: { error: "Payroll calculation revision not found" },
    })
    assert.deepEqual(foreignItem, {
      status: 404,
      json: { error: "Payroll run item not found" },
    })

    // T026 independently reaches legal rejection lengths on two submitted runs.
    for (const [month, length] of [
      ["07", 5],
      ["08", 500],
    ] as const) {
      const fixture = generated.rows.find(
        ({ startDate }) => startDate === `2026-${month}-01`,
      )!
      const created = await payrollRequest(base, admin.headers, "/runs", {
        periodId: fixture.id,
      })
      assert.equal(created.status, 201, JSON.stringify(created.json))
      const { id: reviewedId } = created.json as { id: string }
      const calculated = await payrollRequest(
        base,
        admin.headers,
        `/runs/${reviewedId}/calculate`,
        {},
      )
      assert.equal(calculated.status, 200)
      const {
        latestCalculation: { id: calculationId },
      } = calculated.json as { latestCalculation: { id: string } }
      const submitted = await payrollRequest(
        base,
        admin.headers,
        `/runs/${reviewedId}/submit`,
        { calculationId },
      )
      assert.equal(submitted.status, 200)
      const reason = "R".repeat(length)
      const rejected = await payrollRequest(
        base,
        reviewer.headers,
        `/runs/${reviewedId}/reject`,
        {
          calculationId,
          reason: " " + reason + " ",
        },
      )
      const saved = await prisma.payrollRun.findUniqueOrThrow({
        where: { id: reviewedId },
      })
      const review = await prisma.payrollApprovalEvent.findMany({
        where: { calculationId, action: "PAYROLL_REJECTED" },
      })
      assert.equal(rejected.status, 200)
      assert.equal(saved.status, "REJECTED")
      assert.deepEqual(
        review.map(({ reason, actorId }) => ({ reason, actorId })),
        [{ reason, actorId: reviewer.user.id }],
      )
    }

    // PG-039-F005-A025-T025 preserves the complete-count gate on submission.
    const march = generated.rows.find(
      ({ startDate }) => startDate === "2026-03-01",
    )!
    const incompleteEmployee = await prisma.employee.create({
      data: {
        employeeId: "PG039-T025-INCOMPLETE",
        fullName: "Synthetic incomplete March employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2026-03-01T00:00:00.000Z"),
      },
    })
    const incompleteRunResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: march.id }),
    })
    assert.equal(incompleteRunResponse.status, 201)
    const incompleteRun = (await incompleteRunResponse.json()) as {
      id: string
    }
    const incompleteCalculation = await fetch(
      `${base}/payroll/runs/${incompleteRun.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(incompleteCalculation.status, 200)
    const incompleteBody = (await incompleteCalculation.json()) as {
      status: string
      latestCalculation: {
        id: string
        status: string
        calculatedItemCount: number
        reviewItemCount: number
        blockedItemCount: number
      }
    }
    assert.deepEqual(
      [
        incompleteBody.status,
        incompleteBody.latestCalculation.status,
        incompleteBody.latestCalculation.calculatedItemCount,
        incompleteBody.latestCalculation.reviewItemCount,
        incompleteBody.latestCalculation.blockedItemCount,
      ],
      ["CALCULATED", "REVIEW_REQUIRED", 1, 0, 1],
    )
    const incompleteBeforeSubmit = await payrollSnapshot(prisma)
    const incompleteSubmit = await payrollRequest(
      base,
      admin.headers,
      `/runs/${incompleteRun.id}/submit`,
      { calculationId: incompleteBody.latestCalculation.id },
    )
    assert.deepEqual(incompleteSubmit, {
      status: 409,
      json: {
        error: "Resolve all employee calculation issues before approval",
      },
    })
    assert.deepEqual(await payrollSnapshot(prisma), incompleteBeforeSubmit)
    await prisma.employee.update({
      where: { id: incompleteEmployee.id },
      data: { startDate: new Date("2027-01-01T00:00:00.000Z") },
    })

    // PG-039-F004-A019-T019 checks null start dates and the exact period cutoff.
    const may = generated.rows.find(
      ({ startDate }) => startDate === "2026-05-01",
    )!
    const nullStartEmployee = await prisma.employee.create({
      data: {
        employeeId: "PG039-T019-NULL-START",
        fullName: "Synthetic null start employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: null,
      },
    })
    const afterCutoffEmployee = await prisma.employee.create({
      data: {
        employeeId: "PG039-T019-AFTER-CUTOFF",
        fullName: "Synthetic after cutoff employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2026-06-01T00:00:00.000Z"),
      },
    })
    for (const [employeeId, rate, reason] of [
      [nullStartEmployee.id, "3000.00", "null start fixture"],
      [afterCutoffEmployee.id, "4500.00", "after cutoff fixture"],
    ] as const)
      await prisma.employeeCompensation.create({
        data: {
          employeeId,
          payType: "MONTHLY",
          baseRate: rate,
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          createdById: admin.user.id,
          changeReason: `PG-039 ${reason}`,
        },
      })
    const cutoffRunResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: may.id }),
    })
    assert.equal(cutoffRunResponse.status, 201)
    const cutoffRun = (await cutoffRunResponse.json()) as { id: string }
    const cutoffCalculation = await fetch(
      `${base}/payroll/runs/${cutoffRun.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(cutoffCalculation.status, 200)
    const cutoffBody = (await cutoffCalculation.json()) as {
      latestCalculation: {
        status: string
        grossTotal: string
        calculatedItemCount: number
      }
    }
    assert.deepEqual(
      [
        cutoffBody.latestCalculation.status,
        cutoffBody.latestCalculation.grossTotal,
        cutoffBody.latestCalculation.calculatedItemCount,
      ],
      ["REVIEW_REQUIRED", "25500.00", 1],
    )
    const cutoffItemsResponse = await fetch(
      `${base}/payroll/runs/${cutoffRun.id}/items`,
      { headers: admin.headers },
    )
    assert.equal(cutoffItemsResponse.status, 200)
    const cutoffItems = (await cutoffItemsResponse.json()) as {
      total: number
      rows: {
        employeeId: string
        employeeName: string
        grossAmount: string | null
        status: string
      }[]
    }
    assert.deepEqual(
      Object.fromEntries(
        cutoffItems.rows.map(({ employeeId, employeeName, grossAmount }) => [
          employeeName,
          { employeeId, grossAmount },
        ]),
      ),
      {
        "Updated Payroll Test Employee": {
          employeeId: employee.id,
          grossAmount: "25500.00",
        },
        "Synthetic null start employee": {
          employeeId: nullStartEmployee.id,
          grossAmount: null,
        },
      },
    )
    assert.equal(cutoffItems.total, 2)
    assert.equal(
      cutoffItems.rows.find(
        ({ employeeId }) => employeeId === nullStartEmployee.id,
      )?.status,
      "BLOCKED",
    )
    assert.equal(
      cutoffItems.rows.some(({ employeeId }) =>
        [afterCutoffEmployee.id, incompleteEmployee.id].includes(employeeId),
      ),
      false,
    )

    // PG-039-F002-A014-T014 verifies independent API page ordering with 11 persisted items.
    await prisma.employee.update({
      where: { id: nullStartEmployee.id },
      data: { startDate: new Date("2026-01-01T00:00:00.000Z") },
    })
    const april = generated.rows.find(
      ({ startDate }) => startDate === "2026-04-01",
    )!
    const pageEmployees = []
    for (let index = 1; index <= 9; index += 1) {
      const suffix = String(index).padStart(2, "0")
      const pageEmployee = await prisma.employee.create({
        data: {
          employeeId: `PG039-T014-${suffix}`,
          fullName: `A PG039 T014 ${suffix}`,
          employmentType: "FULL_TIME",
          status: "ACTIVE",
          startDate: new Date("2025-01-01T00:00:00.000Z"),
        },
      })
      await prisma.employeeCompensation.create({
        data: {
          employeeId: pageEmployee.id,
          payType: "MONTHLY",
          baseRate: "1000.00",
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
          createdById: admin.user.id,
          changeReason: "PG-039 independent item page fixture",
        },
      })
      pageEmployees.push(pageEmployee)
    }
    const pageRunResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: april.id }),
    })
    assert.equal(pageRunResponse.status, 201)
    const pageRun = (await pageRunResponse.json()) as { id: string }
    const pageCalculationResponse = await fetch(
      `${base}/payroll/runs/${pageRun.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(pageCalculationResponse.status, 200)
    const pageCalculation = (await pageCalculationResponse.json()) as {
      latestCalculation: {
        id: string
        status: string
        calculatedItemCount: number
      }
    }
    assert.deepEqual(
      [
        pageCalculation.latestCalculation.status,
        pageCalculation.latestCalculation.calculatedItemCount,
      ],
      ["COMPLETE", 11],
    )
    const pageSnapshot = await payrollSnapshot(prisma)
    const fetchPagedItems = async (page: number, search = "") =>
      payrollRequest(
        base,
        superadmin.headers,
        `/runs/${pageRun.id}/items?calculationId=${pageCalculation.latestCalculation.id}&page=${page}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
      )
    const pageOne = await fetchPagedItems(1)
    const pageTwo = await fetchPagedItems(2)
    const matchingItem = await fetchPagedItems(1, "a pg039 t014 09")
    assert.deepEqual(await payrollSnapshot(prisma), pageSnapshot)
    assert.deepEqual(
      [pageOne.status, pageTwo.status, matchingItem.status],
      [200, 200, 200],
    )
    const pageOneBody = pageOne.json as {
      rows: { employeeId: string; employeeName: string }[]
      total: number
      page: number
      pageSize: number
      calculationId: string
    }
    const pageTwoBody = pageTwo.json as typeof pageOneBody
    assert.deepEqual(
      {
        total: pageOneBody.total,
        page: pageOneBody.page,
        pageSize: pageOneBody.pageSize,
        calculationId: pageOneBody.calculationId,
        names: pageOneBody.rows.map(({ employeeName }) => employeeName),
      },
      {
        total: 11,
        page: 1,
        pageSize: 10,
        calculationId: pageCalculation.latestCalculation.id,
        names: [
          ...pageEmployees.map(({ fullName }) => fullName),
          "Synthetic null start employee",
        ],
      },
    )
    assert.deepEqual(
      {
        total: pageTwoBody.total,
        page: pageTwoBody.page,
        pageSize: pageTwoBody.pageSize,
        names: pageTwoBody.rows.map(({ employeeName }) => employeeName),
      },
      {
        total: 11,
        page: 2,
        pageSize: 10,
        names: ["Updated Payroll Test Employee"],
      },
    )
    assert.deepEqual(
      (
        matchingItem.json as {
          rows: { employeeId: string; employeeName: string }[]
        }
      ).rows.map(({ employeeId, employeeName }) => ({
        employeeId,
        employeeName,
      })),
      [{ employeeId: pageEmployees[8]!.id, employeeName: "A PG039 T014 09" }],
    )

    // PG-039-F003-A016-T016 reaches monthly leap-day replay, inclusive semi-monthly bounds and legal overlap.
    const periodsSnapshot = async () => ({
      periods: await prisma.payrollPeriod.findMany({ orderBy: { id: "asc" } }),
      audit: await prisma.workforceManagementChange.findMany({
        where: { subjectType: "PAYROLL_PERIOD" },
        orderBy: { id: "asc" },
      }),
    })
    const generation = (year: number) =>
      payrollRequest(base, admin.headers, "/periods", { year })
    const readGeneration = (result: Awaited<ReturnType<typeof generation>>) => {
      assert.equal(result.status, 201)
      return result.json as {
        year: number
        createdCount: number
        total: number
        rows: { id: string; startDate: string; endDate: string }[]
      }
    }
    const leap = readGeneration(await generation(2028))
    assert.deepEqual([leap.year, leap.createdCount, leap.total], [2028, 12, 12])
    assert.deepEqual(
      leap.rows.map(({ startDate, endDate }) => [startDate, endDate]),
      [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map((day, index) => {
        const month = String(index + 1).padStart(2, "0")
        return [`2028-${month}-01`, `2028-${month}-${day}`]
      }),
    )
    const leapCheckpoint = await periodsSnapshot()
    const replay = readGeneration(await generation(2028))
    assert.deepEqual(replay, { ...leap, createdCount: 0 })
    assert.deepEqual(await periodsSnapshot(), leapCheckpoint)
    const activeMonthly = await prisma.payrollConfiguration.findFirstOrThrow({
      where: { frequency: "MONTHLY", effectiveTo: null },
    })
    await prisma.payrollConfiguration.update({
      where: { id: activeMonthly.id },
      data: { effectiveTo: new Date("2031-12-31") },
    })
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 15,
        effectiveFrom: new Date("2032-02-10"),
        effectiveTo: new Date("2032-03-20"),
        createdById: admin.user.id,
        changeReason: "PG-039 clipped date coverage",
      },
    })
    const semi = readGeneration(await generation(2032))
    assert.deepEqual([semi.year, semi.createdCount, semi.total], [2032, 4, 4])
    assert.deepEqual(
      semi.rows.map(({ startDate, endDate }) => [startDate, endDate]),
      [
        ["2032-02-10", "2032-02-15"],
        ["2032-02-16", "2032-02-29"],
        ["2032-03-01", "2032-03-15"],
        ["2032-03-16", "2032-03-20"],
      ],
    )
    const beforeScheduleDenials = await periodsSnapshot()
    for (const year of [1900, 9999])
      assert.deepEqual(await generation(year), {
        status: 409,
        json: { error: "No payroll schedule covers the selected year" },
      })
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom: new Date("2032-03-10"),
        effectiveTo: new Date("2032-04-10"),
        createdById: admin.user.id,
        changeReason: "PG-039 legal overlapping fixture",
      },
    })
    assert.deepEqual(await generation(2032), {
      status: 409,
      json: { error: "Payroll schedules overlap within the selected year" },
    })
    assert.deepEqual(await periodsSnapshot(), beforeScheduleDenials)
  },
)

test(
  "payroll migration declares uniqueness, money, range, and foreign-key constraints",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-integrity-admin", Role.ADMIN)
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Persistence integrity fixture",
      },
    })
    const periodInput = {
      configurationId: configuration.id,
      startDate: new Date("2026-01-01T00:00:00.000Z"),
      endDate: new Date("2026-01-31T00:00:00.000Z"),
      cutoffLabel: "2026-01",
      createdById: admin.user.id,
    }
    const period = await prisma.payrollPeriod.create({ data: periodInput })
    const runInput = { periodId: period.id, createdById: admin.user.id }
    const run = await prisma.payrollRun.create({ data: runInput })
    const calculationInput = {
      runId: run.id,
      revision: 1,
      status: "BLOCKED" as const,
      createdById: admin.user.id,
      inputSnapshot: {},
    }
    const calculation = await prisma.payrollRunCalculation.create({
      data: calculationInput,
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-INTEGRITY-EMP",
        fullName: "Payroll Integrity Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
      },
    })
    const itemInput = {
      calculationId: calculation.id,
      employeeId: employee.id,
      employeeNumberSnapshot: employee.employeeId,
      employeeNameSnapshot: employee.fullName,
      employmentTypeSnapshot: employee.employmentType,
      status: "BLOCKED" as const,
      compensationSnapshot: [],
      attendanceSnapshot: {},
      warnings: [],
      blocks: [],
    }
    await prisma.payrollRunItem.create({ data: itemInput })
    const uniqueIndexes = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN (
        'payroll_period_configuration_boundary_uq',
        'payroll_run_period_uq',
        'payroll_run_calculation_revision_uq',
        'payroll_run_item_calculation_employee_uq'
      )`
    assert.deepEqual(
      uniqueIndexes.map(({ indexname }) => indexname).sort(),
      [
        "payroll_period_configuration_boundary_uq",
        "payroll_run_period_uq",
        "payroll_run_calculation_revision_uq",
        "payroll_run_item_calculation_employee_uq",
      ].sort(),
    )
    const integrityConstraints = await prisma.$queryRaw<
      { conname: string }[]
    >`SELECT conname::text AS conname FROM pg_constraint WHERE conname IN (
      'payroll_period_date_order',
      'payroll_run_calculation_totals_nonnegative',
      'PayrollPeriod_configurationId_fkey',
      'PayrollRun_periodId_fkey',
      'PayrollRunCalculation_runId_fkey',
      'PayrollRunItem_calculationId_fkey',
      'PayrollRunItem_employeeId_fkey'
    )`
    assert.deepEqual(
      integrityConstraints.map(({ conname }) => conname).sort(),
      [
        "PayrollPeriod_configurationId_fkey",
        "PayrollRunCalculation_runId_fkey",
        "PayrollRunItem_calculationId_fkey",
        "PayrollRunItem_employeeId_fkey",
        "PayrollRun_periodId_fkey",
        "payroll_period_date_order",
        "payroll_run_calculation_totals_nonnegative",
      ].sort(),
    )
    const moneyColumns = await prisma.$queryRaw<
      {
        table_name: string
        column_name: string
        numeric_precision: number
        numeric_scale: number
      }[]
    >`SELECT table_name, column_name, numeric_precision, numeric_scale
       FROM information_schema.columns
       WHERE table_name IN ('PayrollRunCalculation', 'PayrollRunItem')
         AND column_name IN ('grossTotal', 'grossAmount')
       ORDER BY table_name, column_name`
    assert.deepEqual(moneyColumns, [
      {
        table_name: "PayrollRunCalculation",
        column_name: "grossTotal",
        numeric_precision: 14,
        numeric_scale: 2,
      },
      {
        table_name: "PayrollRunItem",
        column_name: "grossAmount",
        numeric_precision: 14,
        numeric_scale: 2,
      },
    ])
    const storedAmount = await prisma.payrollRunCalculation.findUniqueOrThrow({
      where: { id: calculation.id },
      select: { grossTotal: true },
    })
    assert.equal(storedAmount.grossTotal.toFixed(2), "0.00")
  },
)

test(
  "run totals include complete employees and exclude review or blocked amounts",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-totals-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Known totals fixture",
      },
    })
    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    const generated = (await generatedResponse.json()) as {
      rows: { id: string; startDate: string }[]
    }
    const november = generated.rows.find(
      ({ startDate }) => startDate === "2026-11-01",
    )
    assert.ok(november)
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: november.id }),
    })
    const run = (await runResponse.json()) as { id: string }

    const completeEmployee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-KNOWN-EMP",
        fullName: "Known Payroll Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: completeEmployee.id,
        payType: "MONTHLY",
        baseRate: "10000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Known calculation fixture",
      },
    })

    const blockedEmployee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-BLOCKED-EMP",
        fullName: "Blocked Payroll Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    for (const [effectiveFrom, effectiveTo, baseRate] of [
      ["2026-01-01", "2026-11-15", "12000.00"],
      ["2026-11-16", null, "13000.00"],
    ] as const)
      await prisma.employeeCompensation.create({
        data: {
          employeeId: blockedEmployee.id,
          payType: "MONTHLY",
          baseRate,
          currency: "PHP",
          effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`),
          effectiveTo: effectiveTo
            ? new Date(`${effectiveTo}T00:00:00.000Z`)
            : null,
          createdById: admin.user.id,
          changeReason: "Unsupported revision fixture",
        },
      })

    const calculatedResponse = await fetch(
      `${base}/payroll/runs/${run.id}/calculate`,
      { method: "POST", headers: admin.headers },
    )
    assert.equal(calculatedResponse.status, 200)
    const calculated = (await calculatedResponse.json()) as {
      latestCalculation: {
        status: string
        grossTotal: string
        calculatedItemCount: number
        blockedItemCount: number
      }
    }
    assert.equal(calculated.latestCalculation.status, "REVIEW_REQUIRED")
    assert.equal(calculated.latestCalculation.grossTotal, "10000.00")
    assert.equal(calculated.latestCalculation.calculatedItemCount, 1)
    assert.equal(calculated.latestCalculation.blockedItemCount, 1)
    const blockedRevision = await prisma.payrollRunCalculation.findFirstOrThrow(
      { where: { runId: run.id } },
    )
    const blockedSubmission = await fetch(
      `${base}/payroll/runs/${run.id}/submit`,
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId: blockedRevision.id }),
      },
    )
    assert.equal(blockedSubmission.status, 409)

    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    const items = (await itemsResponse.json()) as {
      rows: { status: string; grossAmount: string | null }[]
    }
    assert.deepEqual(
      items.rows.map(({ status, grossAmount }) => [status, grossAmount]),
      [
        ["BLOCKED", null],
        ["CALCULATED", "10000.00"],
      ],
    )
  },
)

test(
  "failed calculations roll back and append a payroll-safe failure event",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-failure-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Failure audit fixture",
      },
    })
    const generatedResponse = await fetch(`${base}/payroll/periods`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ year: 2026 }),
    })
    const generated = (await generatedResponse.json()) as {
      rows: { id: string }[]
    }
    const runResponse = await fetch(`${base}/payroll/runs`, {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: generated.rows[0]!.id }),
    })
    const run = (await runResponse.json()) as { id: string }

    const failed = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: admin.headers,
    })
    assert.equal(failed.status, 409)
    const persistedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    assert.equal(persistedRun.status, "DRAFT")
    assert.equal(persistedRun.calculationCount, 0)
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      0,
    )

    const failure = await prisma.workforceManagementChange.findFirstOrThrow({
      where: { subjectType: "PAYROLL_RUN", subjectId: run.id },
      orderBy: { createdAt: "desc" },
    })
    assert.equal(
      failure.action,
      WorkforceManagementAction.PAYROLL_CALCULATION_FAILED,
    )
    assert.deepEqual(failure.changedFields, [
      "attemptId",
      "revision",
      "failureCode",
    ])
    const changes = failure.changes as Record<string, unknown>
    assert.equal(changes.failureCode, "CALCULATION_INPUT_INVALID")
    assert.equal(changes.revision, 1)
    assert.equal(Object.hasOwn(changes, "baseRate"), false)
    assert.equal(Object.hasOwn(changes, "grossTotal"), false)
    assert.equal(Object.hasOwn(changes, "employeeName"), false)
    // PG-039-F004-A024-T024 checks the failure audit actor and protected writes.
    const failureSnapshot = await payrollSnapshot(prisma)
    const failureEnvelope = (await failed.json()) as { error?: string }
    assert.equal(typeof failureEnvelope.error, "string")
    assert.equal(failure.actorAccountId, admin.user.id)
    assert.match(failure.operationId, /^[a-f0-9-]{36}$/i)
    assert.deepEqual(failureSnapshot.items, [])
    assert.deepEqual(failureSnapshot.components, [])
    assert.deepEqual(failureSnapshot.events, [])
    assert.deepEqual(failureSnapshot.payslips, [])
    assert.deepEqual(failureSnapshot.batches, [])

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PG039-ROLLBACK-01",
        fullName: "Synthetic rollback employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2026-01-01"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "25000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01"),
        createdById: admin.user.id,
        changeReason: "PG-039 isolated audit failure",
      },
    })
    await prisma.$executeRaw`
      CREATE FUNCTION pg039_reject_calculation_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'PAYROLL_CALCULATED' OR
          (TG_NARGS = 1 AND NEW.action = 'PAYROLL_CALCULATION_FAILED') THEN
          RAISE EXCEPTION 'PG039 synthetic transactional audit failure';
        END IF;
        RETURN NEW;
      END;
      $$
    `
    const requestCalculation = async () => {
      const result = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
        method: "POST",
        headers: admin.headers,
        signal: AbortSignal.timeout(15000),
      })
      return { status: result.status, json: (await result.json()) as unknown }
    }
    const beforeAuditFault = await payrollSnapshot(prisma)
    let faultResponse: Awaited<ReturnType<typeof requestCalculation>>
    let afterAuditFault: typeof beforeAuditFault
    let unavailableResponse: typeof faultResponse
    let afterUnavailable: typeof beforeAuditFault
    try {
      await prisma.$executeRaw`
        CREATE TRIGGER pg039_reject_calculation_audit BEFORE INSERT ON "WorkforceManagementChange"
        FOR EACH ROW EXECUTE FUNCTION pg039_reject_calculation_audit()
      `
      faultResponse = await requestCalculation()
      afterAuditFault = await payrollSnapshot(prisma)
      await prisma.$executeRaw`
        CREATE TRIGGER pg039_reject_failure_diagnostic BEFORE INSERT ON "WorkforceManagementChange"
        FOR EACH ROW EXECUTE FUNCTION pg039_reject_calculation_audit('also-failure')
      `
      unavailableResponse = await requestCalculation()
      afterUnavailable = await payrollSnapshot(prisma)
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS pg039_reject_failure_diagnostic ON "WorkforceManagementChange"`
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS pg039_reject_calculation_audit ON "WorkforceManagementChange"`
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS pg039_reject_calculation_audit()`
    }
    const retry = await requestCalculation()
    const recovered = await payrollSnapshot(prisma)
    const { audit: beforeAudit, ...beforeProtected } = beforeAuditFault
    const { audit: afterAudit, ...afterProtected } = afterAuditFault
    assert.deepEqual(afterProtected, beforeProtected)
    const lateAudit = afterAudit.filter(
      ({ id }) => !beforeAudit.some((prior) => prior.id === id),
    )
    assert.equal(lateAudit.length, 1)
    assert.equal(lateAudit[0]?.action, "PAYROLL_CALCULATION_FAILED")
    assert.equal(lateAudit[0]?.actorAccountId, admin.user.id)
    assert.equal(
      (lateAudit[0]?.changes as { failureCode: string }).failureCode,
      "CALCULATION_FAILED",
    )
    assert.deepEqual(faultResponse, {
      status: 500,
      json: { error: "Internal server error" },
    })
    assert.deepEqual(unavailableResponse, faultResponse)
    assert.deepEqual(afterUnavailable, afterAuditFault)
    assert.equal(retry.status, 200)
    assert.deepEqual(
      recovered.calculations.map(
        ({ runId, revision, grossTotal, createdById }) => ({
          runId,
          revision,
          grossTotal: grossTotal.toFixed(2),
          createdById,
        }),
      ),
      [
        {
          runId: run.id,
          revision: 1,
          grossTotal: "25000.00",
          createdById: admin.user.id,
        },
      ],
    )
    assert.deepEqual(recovered.payslips, beforeAuditFault.payslips)
    assert.deepEqual(recovered.batches, beforeAuditFault.batches)
  },
)

test(
  "concurrent payroll generation, run creation, and calculation preserve unique revisions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "phase3-concurrent-admin", Role.ADMIN)
    await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        firstCutoffDay: null,
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Concurrency fixture",
      },
    })

    const generationResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/periods`, {
          method: "POST",
          headers: { ...admin.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ year: 2026 }),
        }),
      ),
    )
    assert.deepEqual(
      generationResponses.map(({ status }) => status),
      [201, 201],
    )
    const generations = await Promise.all(
      generationResponses.map((response) => response.json()) as Promise<{
        createdCount: number
        rows: { id: string; startDate: string }[]
      }>[],
    )
    assert.equal(
      generations.reduce((total, result) => total + result.createdCount, 0),
      12,
    )
    assert.equal(await prisma.payrollPeriod.count(), 12)
    const november = generations
      .flatMap(({ rows }) => rows)
      .find(({ startDate }) => startDate === "2026-11-01")
    assert.ok(november)

    const runResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/runs`, {
          method: "POST",
          headers: { ...admin.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ periodId: november.id }),
        }),
      ),
    )
    assert.deepEqual(
      runResponses.map(({ status }) => status).sort(),
      [201, 409],
    )
    const run = (await runResponses
      .find((response) => response.status === 201)!
      .json()) as { id: string }
    assert.equal(
      await prisma.payrollRun.count({ where: { periodId: november.id } }),
      1,
    )

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PHASE3-CONCURRENT-EMP",
        fullName: "Payroll Concurrency Employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: new Date("2025-01-01T00:00:00.000Z"),
      },
    })
    await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "18000.00",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
        createdById: admin.user.id,
        changeReason: "Concurrency calculation fixture",
      },
    })

    const calculationResponses = await Promise.all(
      Array.from({ length: 2 }, () =>
        fetch(`${base}/payroll/runs/${run.id}/calculate`, {
          method: "POST",
          headers: admin.headers,
        }),
      ),
    )
    assert.deepEqual(
      calculationResponses.map(({ status }) => status).sort(),
      [200, 409],
    )
    const persistedRun = await prisma.payrollRun.findUniqueOrThrow({
      where: { id: run.id },
    })
    assert.equal(persistedRun.calculationCount, 1)
    assert.equal(
      await prisma.payrollRunCalculation.count({ where: { runId: run.id } }),
      1,
    )
    assert.equal(
      await prisma.payrollRunItem.count({
        where: { calculation: { runId: run.id } },
      }),
      1,
    )
  },
)

test(
  "Payroll HTTP calculation reads persisted attendance, unpaid breaks and leave blockers",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await actor(prisma, "attendance-payroll-admin", Role.ADMIN)
    const configuration = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        currency: "PHP",
        effectiveFrom: new Date("2026-01-01"),
        createdById: admin.user.id,
        changeReason: "Attendance payroll integration",
      },
    })
    const period = await prisma.payrollPeriod.create({
      data: {
        configurationId: configuration.id,
        startDate: new Date("2026-11-02"),
        endDate: new Date("2026-11-02"),
        cutoffLabel: "Attendance test day",
        createdById: admin.user.id,
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "Payroll integration policy",
        timeZone: "Asia/Manila",
        overnightRequiresReview: false,
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const overnightReviewPolicy = await prisma.attendancePolicy.create({
      data: {
        name: "Payroll overnight review policy",
        timeZone: "Asia/Manila",
        overnightRequiresReview: true,
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: true,
            requiredMinutes: 480,
          })),
        },
      },
    })
    const assignmentIds = new Map<string, string>()
    const attendanceEmployeeIds = new Map<string, string>()
    const sessionInputs = new Map<
      string,
      {
        id: string
        workdayId: string
        startedAt: string
        endedAt: string | null
      }
    >()
    const overtimeInputs: {
      id: string
      status: string
      overtimeMinutes: number
    }[] = []
    const overtimeVerifier = await actor(
      prisma,
      "attendance-payroll-verifier",
      Role.ADMIN,
    )
    const overtimeHead = await actor(
      prisma,
      "attendance-payroll-head",
      Role.STAFF,
    )
    for (const [name, payType, status] of [
      ["Daily complete", "DAILY", "ACTIVE"],
      ["Hourly unpaid break", "HOURLY", "ACTIVE"],
      ["Missing attendance", "DAILY", "ACTIVE"],
      ["Open session", "HOURLY", "ACTIVE"],
      ["Overnight without review", "HOURLY", "ACTIVE"],
      ["Overnight requiring review", "HOURLY", "ACTIVE"],
      ["Leave treatment", "DAILY", "ON_LEAVE"],
    ] as const) {
      const employee = await prisma.employee.create({
        data: {
          employeeId: name.replaceAll(" ", "-"),
          fullName: name,
          employmentType: "FULL_TIME",
          status,
          startDate: new Date("2025-01-01"),
        },
      })
      attendanceEmployeeIds.set(name, employee.id)
      await prisma.employeeCompensation.create({
        data: {
          employeeId: employee.id,
          payType,
          baseRate: payType === "DAILY" ? "1000.00" : "100.00",
          currency: "PHP",
          effectiveFrom: new Date("2026-01-01"),
          createdById: admin.user.id,
          changeReason: "Attendance integration compensation",
        },
      })
      if (name === "Daily complete") {
        const cancelledAssignment =
          await prisma.attendancePolicyAssignment.create({
            data: {
              employeeId: employee.id,
              policyId: overnightReviewPolicy.id,
              effectiveFrom: new Date("2026-11-02"),
            },
          })
        await prisma.attendancePolicyAssignment.update({
          where: { id: cancelledAssignment.id },
          data: { cancelledAt: new Date("2026-10-31T01:00:00Z") },
        })
      }
      const assignment = await prisma.attendancePolicyAssignment.create({
        data: {
          employeeId: employee.id,
          policyId:
            name === "Overnight requiring review"
              ? overnightReviewPolicy.id
              : policy.id,
          effectiveFrom: new Date("2026-01-01"),
        },
      })
      assignmentIds.set(name, assignment.id)
      if (name === "Missing attendance" || name === "Leave treatment") continue
      const session = await prisma.attendanceWorkSession.create({
        data: {
          employeeId: employee.id,
          startedAt: name.startsWith("Overnight")
            ? new Date("2026-11-02T15:00:00Z")
            : new Date("2026-11-02T01:00:00Z"),
          endedAt:
            name === "Open session"
              ? null
              : name.startsWith("Overnight")
                ? new Date("2026-11-02T23:00:00Z")
                : new Date("2026-11-02T09:00:00Z"),
        },
      })
      if (name === "Hourly unpaid break") {
        await prisma.attendanceBreak.create({
          data: {
            sessionId: session.id,
            startedAt: new Date("2026-11-02T04:00:00Z"),
            endedAt: new Date("2026-11-02T05:00:00Z"),
            isPaid: false,
          },
        })
      }
      sessionInputs.set(name, {
        id: session.id,
        workdayId: session.workdayId,
        startedAt: session.startedAt.toISOString(),
        endedAt: session.endedAt?.toISOString() ?? null,
      })
      if (name === "Daily complete") {
        for (const [overtimeStatus, overtimeMinutes] of [
          ["PENDING", 15],
          ["VERIFIED", 30],
          ["APPROVED", 45],
          ["REJECTED", 60],
        ] as const) {
          const overtime = await prisma.attendanceAdjustment.create({
            data: {
              requestKey: `pg039-attendance-${overtimeStatus.toLowerCase()}`,
              employeeId: employee.id,
              sessionId: session.id,
              requestedById: admin.user.id,
              type: "OVERTIME",
              overtimeMinutes,
              proposedStartedAt: new Date("2026-11-02T08:00:00.000Z"),
              proposedEndedAt: new Date("2026-11-02T09:00:00.000Z"),
              reason: "Synthetic payroll overtime state",
              status: overtimeStatus,
              ...(overtimeStatus === "VERIFIED" || overtimeStatus === "APPROVED"
                ? {
                    verifiedById: overtimeHead.user.id,
                    verifiedAt: new Date("2026-11-02T10:00:00.000Z"),
                    verificationNote: "Synthetic verified overtime input",
                  }
                : {}),
              ...(overtimeStatus === "APPROVED" || overtimeStatus === "REJECTED"
                ? {
                    reviewedById: overtimeVerifier.user.id,
                    reviewedAt: new Date("2026-11-02T11:00:00.000Z"),
                  }
                : {}),
            },
          })
          overtimeInputs.push({
            id: overtime.id,
            status: overtime.status,
            overtimeMinutes: overtime.overtimeMinutes,
          })
        }
      }
    }
    const dailyEmployeeId = attendanceEmployeeIds.get("Daily complete")!
    const outsideCutoffDates: string[] = []
    for (const workDate of ["2026-11-01", "2026-11-03"]) {
      const outsideCutoffSession = await prisma.attendanceWorkSession.create({
        data: {
          employeeId: dailyEmployeeId,
          startedAt: new Date(`${workDate}T01:00:00.000Z`),
          endedAt: new Date(`${workDate}T09:00:00.000Z`),
        },
      })
      outsideCutoffDates.push(
        outsideCutoffSession.startedAt.toISOString().slice(0, 10),
      )
    }
    assert.deepEqual(outsideCutoffDates, ["2026-11-01", "2026-11-03"])
    const runResponse = await fetch(base + "/payroll/runs", {
      method: "POST",
      headers: { ...admin.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ periodId: period.id }),
    })
    assert.equal(runResponse.status, 201)
    const run = (await runResponse.json()) as { id: string }
    // PG-039-F004-A023-T023 observes persisted Attendance sources across calculation.
    async function attendanceSource() {
      return {
        sessions: await prisma.attendanceWorkSession.findMany({
          orderBy: { id: "asc" },
        }),
        breaks: await prisma.attendanceBreak.findMany({
          orderBy: { id: "asc" },
        }),
        assignments: await prisma.attendancePolicyAssignment.findMany({
          orderBy: { id: "asc" },
        }),
        workdays: await prisma.attendanceWorkday.findMany({
          orderBy: { id: "asc" },
        }),
        adjustments: await prisma.attendanceAdjustment.findMany({
          orderBy: { id: "asc" },
        }),
        audits: await prisma.attendanceAudit.findMany({
          orderBy: { id: "asc" },
        }),
      }
    }
    const attendanceBefore = await attendanceSource()
    const calculated = await fetch(`${base}/payroll/runs/${run.id}/calculate`, {
      method: "POST",
      headers: admin.headers,
    })
    assert.equal(calculated.status, 200, await calculated.text())
    const itemsResponse = await fetch(`${base}/payroll/runs/${run.id}/items`, {
      headers: admin.headers,
    })
    assert.equal(itemsResponse.status, 200)
    const { rows } = (await itemsResponse.json()) as {
      rows: {
        employeeName: string
        grossAmount: string | null
        status: string
        blocks: { code: string }[]
        warnings: { code: string }[]
        attendanceSnapshot: {
          policyMissing: boolean
          expectedWorkdays: {
            workDate: string
            assignmentId: string
            policyId: string
            policyName: string
            isWorkingDay: boolean
            requiredMinutes: number
          }[]
          workdays: {
            id: string
            workDate: string
            assignmentId: string
            policyId: string
            policyName: string
            timeZone: string
            isWorkingDay: boolean
            requiredMinutes: number
            unpaidBreaksEnabled: boolean
            overnightRequiresReview: boolean
            sessions: {
              id: string
              startedAt: string
              endedAt: string | null
              breaks: {
                id: string
                startedAt: string
                endedAt: string | null
                isPaid: boolean
              }[]
              pendingCorrections: string[]
            }[]
          }[]
          overtimeAdjustments: {
            id: string
            status: string
            overtimeMinutes: number
          }[]
        }
      }[]
    }
    const byName = new Map(rows.map((row) => [row.employeeName, row]))
    assert.equal(byName.get("Daily complete")?.grossAmount, "1000.00")
    assert.equal(byName.get("Hourly unpaid break")?.grossAmount, "700.00")
    assert.equal(byName.get("Missing attendance")?.status, "BLOCKED")
    assert.notEqual(byName.get("Open session")?.status, "CALCULATED")
    assert.equal(byName.get("Overnight without review")?.status, "CALCULATED")
    assert.equal(byName.get("Overnight without review")?.grossAmount, "800.00")
    assert.equal(
      byName.get("Overnight requiring review")?.status,
      "REVIEW_REQUIRED",
    )
    assert.equal(
      byName.get("Overnight requiring review")?.grossAmount,
      "800.00",
    )
    assert.ok(
      byName
        .get("Overnight requiring review")
        ?.warnings.some(({ code }) => code === "OVERNIGHT_ATTENDANCE_REVIEW"),
    )
    assert.ok(
      byName
        .get("Leave treatment")
        ?.blocks.some(({ code }) => code === "LEAVE_POLICY_UNAVAILABLE"),
    )
    for (const row of rows) {
      assert.deepEqual(
        row.attendanceSnapshot.expectedWorkdays.map(({ workDate }) => workDate),
        ["2026-11-02"],
        `${row.employeeName} expected exactly the one day inside the payroll cutoff`,
      )
      assert.ok(
        row.attendanceSnapshot.workdays.every(
          ({ workDate }) => workDate === "2026-11-02",
        ),
      )
    }
    const daily = byName.get("Daily complete")!
    assert.deepEqual(daily.attendanceSnapshot.expectedWorkdays, [
      {
        workDate: "2026-11-02",
        assignmentId: assignmentIds.get("Daily complete"),
        policyId: policy.id,
        policyName: policy.name,
        isWorkingDay: true,
        requiredMinutes: 480,
      },
    ])
    const dailySession = sessionInputs.get("Daily complete")!
    assert.deepEqual(daily.attendanceSnapshot.workdays, [
      {
        id: dailySession.workdayId,
        workDate: "2026-11-02",
        assignmentId: assignmentIds.get("Daily complete"),
        policyId: policy.id,
        policyName: policy.name,
        timeZone: "Asia/Manila",
        isWorkingDay: true,
        requiredMinutes: 480,
        unpaidBreaksEnabled: true,
        overnightRequiresReview: false,
        sessions: [
          {
            id: dailySession.id,
            startedAt: dailySession.startedAt,
            endedAt: dailySession.endedAt,
            breaks: [],
            pendingCorrections: [],
          },
        ],
      },
    ])
    assert.deepEqual(
      daily.attendanceSnapshot.overtimeAdjustments
        .map(({ id, status, overtimeMinutes }) => ({
          id,
          status,
          overtimeMinutes,
        }))
        .sort((left, right) => left.status.localeCompare(right.status)),
      [...overtimeInputs]
        .filter((row) => row.status === "APPROVED")
        .sort((left, right) => left.status.localeCompare(right.status)),
    )
    assert.deepEqual(
      daily.warnings
        .filter(({ code }) => code.startsWith("OVERTIME_"))
        .map(({ code }) => code)
        .sort(),
      ["OVERTIME_NOT_PRICED"],
    )
    assert.deepEqual(await attendanceSource(), attendanceBefore)
  },
)

async function actor(
  prisma: Awaited<ReturnType<typeof startPgliteApp>>["prisma"],
  key: string,
  role: Role,
  options: { active?: boolean; deleted?: boolean } = {},
) {
  const user = await prisma.user.create({
    data: {
      id: key,
      role,
      email: `${key}@payroll-phase3.test`,
      passwordHash: "not-a-real-password-hash",
      isActive: options.active ?? true,
      accountDeletedAt: options.deleted
        ? new Date("2026-11-15T00:00:00.000Z")
        : null,
    },
  })
  return {
    user,
    headers: {
      Authorization: `Bearer ${(await issueSession(user)).token}`,
    },
  }
}
