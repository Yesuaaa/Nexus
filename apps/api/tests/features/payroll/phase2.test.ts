import assert from "node:assert/strict"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  callCompensation,
  compensationState as captureCompensationState,
  embedded,
  historyPath,
  revision,
  seedVersion,
  startCompensation,
  writePath,
} from "../../support/pg034-compensation.js"

const startMappedCompensation = (t: Parameters<typeof startPgliteApp>[0]) =>
  process.env.DATABASE_URL === embedded || process.env.DIRECT_URL === embedded
    ? startCompensation(t)
    : startPgliteApp(t)

function manilaToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  )
  return `${values.year}-${values.month}-${values.day}`
}

test(
  "Payroll Phase 2 endpoints enforce the Payroll read and manage roles",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startMappedCompensation(t)
    async function actor(
      key: string,
      role: Role,
      options: { active?: boolean; deleted?: boolean } = {},
    ) {
      const user = await prisma.user.create({
        data: {
          id: `payroll-${key}`,
          role,
          email: `${key}@payroll.test`,
          passwordHash: "not-a-real-password-hash",
          isActive: options.active ?? true,
          accountDeletedAt: options.deleted
            ? new Date("2026-11-15T00:00:00.000Z")
            : null,
        },
      })
      return {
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
      {
        deleted: true,
      },
    )

    const employee = await prisma.employee.create({
      data: {
        employeeId: "PAY-ROLE-001",
        fullName: "Payroll Role Test",
      },
    })
    const readable = [
      "/payroll/compensation",
      `/payroll/compensation/${employee.id}`,
      `/payroll/compensation/${employee.id}/history`,
      "/payroll/settings",
      "/payroll/settings/history",
    ]

    for (const path of readable) {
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
        assert.equal(
          response.status,
          403,
          `${path} should deny workforce roles`,
        )
      }
      for (const user of [inactiveAdmin, deletedSuperadmin]) {
        const response = await fetch(`${base}${path}`, {
          headers: user.headers,
        })
        assert.equal(
          response.status,
          401,
          `${path} should deny inactive accounts`,
        )
      }
      const anonymous = await fetch(`${base}${path}`)
      assert.equal(anonymous.status, 401, `${path} should require a session`)
    }

    const token = admin.headers.Authorization.slice("Bearer ".length)
    const [header, payload, signature] = token.split(".")
    assert.ok(header && payload && signature)
    const alteredSignature = `${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`
    const invalidBearer = await fetch(`${base}/payroll/compensation`, {
      headers: {
        Authorization: `Bearer ${header}.${payload}.${alteredSignature}`,
      },
    })
    assert.equal(invalidBearer.status, 401)
    assert.deepEqual(await invalidBearer.json(), {
      error: "Invalid or expired session",
      code: "INVALID_ACCESS_TOKEN",
    })

    const writeRequests = [
      ["/payroll/compensation/no-employee/versions", { payType: "MONTHLY" }],
      ["/payroll/settings/versions", { frequency: "MONTHLY" }],
    ] as const
    const beforeDeniedWrites = {
      compensationVersions: await prisma.employeeCompensation.count(),
      configurations: await prisma.payrollConfiguration.count(),
      auditRecords: await prisma.workforceManagementChange.count(),
    }
    for (const [path, body] of writeRequests) {
      for (const user of [superadmin, staff, client]) {
        const response = await fetch(`${base}${path}`, {
          method: "POST",
          headers: { ...user.headers, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        assert.equal(
          response.status,
          403,
          `${path} should require payroll manage`,
        )
        assert.deepEqual(await response.json(), {
          error: "Insufficient permissions",
        })
      }
      for (const user of [inactiveAdmin, deletedSuperadmin]) {
        const response = await fetch(`${base}${path}`, {
          method: "POST",
          headers: { ...user.headers, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
        assert.equal(
          response.status,
          401,
          `${path} should deny invalid sessions`,
        )
        assert.deepEqual(await response.json(), {
          error: "Invalid or expired session",
        })
      }
      const anonymous = await fetch(`${base}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      assert.equal(anonymous.status, 401, `${path} should require a session`)
      assert.deepEqual(await anonymous.json(), {
        error: "Authentication required",
      })
    }
    assert.deepEqual(
      {
        compensationVersions: await prisma.employeeCompensation.count(),
        configurations: await prisma.payrollConfiguration.count(),
        auditRecords: await prisma.workforceManagementChange.count(),
      },
      beforeDeniedWrites,
    )

    // PG-034-F002-A002-T005 extends the original permission matrix.
    const creator = await prisma.user.findUniqueOrThrow({
      where: { id: "payroll-admin" },
    })
    await seedVersion(prisma, employee.id, creator.id, "2020-01-01")
    const expired = await actor("expired", Role.ADMIN)
    const revoked = await actor("revoked", Role.ADMIN)
    await prisma.session.updateMany({
      where: { userId: "payroll-expired" },
      data: { expiresAt: new Date("2020-01-01") },
    })
    await prisma.session.deleteMany({ where: { userId: "payroll-revoked" } })
    const before = await captureCompensationState(prisma)
    for (const path of ["", "/" + employee.id, historyPath(employee.id)]) {
      for (const allowed of [admin, superadmin]) {
        const result = await callCompensation(base, allowed.headers, path)
        assert.equal(result.status, 200)
        assert.match(JSON.stringify(result.json), /72500\.10/)
      }
      for (const [headers, status, message] of [
        [staff.headers, 403, "Insufficient permissions"],
        [client.headers, 403, "Insufficient permissions"],
        ...[inactiveAdmin, deletedSuperadmin, expired, revoked].map(
          ({ headers }) =>
            [headers, 401, "Invalid or expired session"] as const,
        ),
        [{}, 401, "Authentication required"],
      ] as const) {
        assert.deepEqual(await callCompensation(base, headers, path), {
          status,
          json: { error: message },
        })
      }
    }
    for (const [headers, status, message] of [
      ...[superadmin, staff, client].map(
        ({ headers }) => [headers, 403, "Insufficient permissions"] as const,
      ),
      ...[inactiveAdmin, deletedSuperadmin, expired, revoked].map(
        ({ headers }) => [headers, 401, "Invalid or expired session"] as const,
      ),
      [{}, 401, "Authentication required"],
    ] as const)
      assert.deepEqual(
        await callCompensation(base, headers, writePath(employee.id), revision),
        { status, json: { error: message } },
      )
    assert.deepEqual(await captureCompensationState(prisma), before)
  },
)

test(
  "Payroll compensation and settings retain exact, effective-dated history",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startMappedCompensation(t)
    const adminUser = await prisma.user.create({
      data: {
        id: "payroll-phase2-admin",
        role: Role.ADMIN,
        email: "phase2-admin@payroll.test",
        passwordHash: "not-a-real-password-hash",
      },
    })
    const superadminUser = await prisma.user.create({
      data: {
        id: "payroll-phase2-superadmin",
        role: Role.SUPERADMIN,
        email: "phase2-superadmin@payroll.test",
        passwordHash: "not-a-real-password-hash",
      },
    })
    const adminToken = (await issueSession(adminUser)).token
    const superadminToken = (await issueSession(superadminUser)).token
    const department = await prisma.department.create({
      data: { name: "Payroll Phase 2 Department" },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PAY-COMP-001",
        fullName: "Compensation History Test",
        departmentId: department.id,
      },
    })
    const request = (path: string, token = adminToken, body?: unknown) =>
      fetch(`${base}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })

    const initial = {
      payType: "MONTHLY",
      baseRate: "72500.10",
      currency: "PHP",
      effectiveFrom: manilaToday(),
      changeReason: "Initial compensation setup",
      components: [
        {
          type: "ALLOWANCE",
          name: "Transport",
          amount: "1250.05",
        },
        {
          type: "RECURRING_DEDUCTION",
          name: "Equipment plan",
          amount: "200.01",
        },
      ],
    }
    assert.equal(
      (await request("/payroll/compensation/no-such-employee")).status,
      404,
    )
    assert.equal(
      (
        await request(
          "/payroll/compensation/no-such-employee/versions",
          adminToken,
          initial,
        )
      ).status,
      404,
    )
    for (const invalid of [
      { ...initial, baseRate: "72500.105" },
      { ...initial, baseRate: "1e5" },
      { ...initial, baseRate: "-1.00" },
      { ...initial, baseRate: "0.00" },
      { ...initial, baseRate: "Infinity" },
      { ...initial, baseRate: "NaN" },
      { ...initial, baseRate: "10,000.00" },
      { ...initial, baseRate: "10000000000.00" },
      { ...initial, effectiveFrom: "2026-02-30" },
      { ...initial, currency: "USD" },
      {
        ...initial,
        components: [{ type: "ALLOWANCE", name: "Bad", amount: "-1.00" }],
      },
    ]) {
      const response = await request(
        `/payroll/compensation/${employee.id}/versions`,
        adminToken,
        invalid,
      )
      assert.equal(response.status, 400, await response.text())
    }

    const firstResponse = await request(
      `/payroll/compensation/${employee.id}/versions`,
      adminToken,
      initial,
    )
    const firstResponseBody = await firstResponse.text()
    assert.equal(firstResponse.status, 201, firstResponseBody)
    // PAY-API-002: rejected revisions preserve valid compensation and its audit trail.
    const compensationState = async () =>
      (
        await prisma.employeeCompensation.findMany({
          where: { employeeId: employee.id },
          orderBy: { effectiveFrom: "asc" },
          include: { components: { orderBy: { id: "asc" } } },
        })
      ).map(
        ({
          id,
          payType,
          baseRate,
          currency,
          effectiveFrom,
          effectiveTo,
          components,
        }) => ({
          id,
          payType,
          baseRate: baseRate.toFixed(2),
          currency,
          effectiveFrom: effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: effectiveTo?.toISOString().slice(0, 10) ?? null,
          components: components.map(
            ({ id: componentId, type, name, amount }) => ({
              id: componentId,
              type,
              name,
              amount: amount.toFixed(2),
            }),
          ),
        }),
      )
    const validStateBeforeRejectedRevision = await compensationState()
    const auditCountBeforeRejectedRevision =
      await prisma.workforceManagementChange.count({
        where: { subjectType: "COMPENSATION", subjectId: employee.id },
      })
    const invalidRevision = await request(
      `/payroll/compensation/${employee.id}/versions`,
      adminToken,
      { ...initial, effectiveFrom: "2099-03-01", baseRate: "72500.101" },
    )
    assert.equal(invalidRevision.status, 400)
    assert.deepEqual(
      await compensationState(),
      validStateBeforeRejectedRevision,
    )
    assert.equal(
      await prisma.workforceManagementChange.count({
        where: { subjectType: "COMPENSATION", subjectId: employee.id },
      }),
      auditCountBeforeRejectedRevision,
    )
    await prisma.employee.createMany({
      data: Array.from({ length: 21 }, (_, index) => {
        const number = String(index + 1).padStart(2, "0")
        return {
          employeeId: `PAY-PAGE-${number}`,
          fullName: `Directory Employee ${number}`,
          departmentId: department.id,
        }
      }),
    })
    async function directory(params: Record<string, string>) {
      const response = await request(
        "/payroll/compensation?" + new URLSearchParams(params),
      )
      assert.equal(response.status, 200)
      return (await response.json()) as {
        total: number
        page: number
        pageSize: number
        rows: {
          employee: { employeeId: string }
          configurationStatus: string
        }[]
      }
    }
    const pages = await Promise.all(
      [1, 2, 3].map((page) => directory({ page: String(page) })),
    )
    assert.deepEqual(
      pages.map(({ total, pageSize, rows }) => [total, pageSize, rows.length]),
      [
        [22, 10, 10],
        [22, 10, 10],
        [22, 10, 2],
      ],
    )
    assert.deepEqual(
      pages.flatMap(({ rows }) =>
        rows.map(({ employee }) => employee.employeeId),
      ),
      [
        "PAY-COMP-001",
        ...Array.from(
          { length: 21 },
          (_, index) => `PAY-PAGE-${String(index + 1).padStart(2, "0")}`,
        ),
      ],
    )
    assert.equal((await directory({ departmentId: department.id })).total, 22)
    assert.equal((await directory({ status: "NOT_CONFIGURED" })).total, 21)
    assert.equal(
      (await directory({ search: "PAY-PAGE-21", status: "NOT_CONFIGURED" }))
        .total,
      1,
    )
    const configured = await directory({
      search: "Compensation History",
      departmentId: department.id,
      payType: "MONTHLY",
      status: "CONFIGURED",
    })
    assert.equal(configured.total, 1)
    assert.equal(configured.rows[0]?.employee.employeeId, "PAY-COMP-001")
    assert.equal((await directory({ payType: "HOURLY" })).total, 0)
    assert.equal((await request("/payroll/compensation?page=0")).status, 400)
    const first = JSON.parse(firstResponseBody) as {
      compensation: {
        id: string
        baseRate: string
        effectiveFrom: string
        effectiveTo: string | null
        components: { amount: string }[]
      }
    }
    assert.equal(first.compensation.baseRate, "72500.10")
    assert.equal(first.compensation.effectiveTo, null)
    assert.deepEqual(
      first.compensation.components.map((component) => component.amount),
      ["1250.05", "200.01"],
    )

    const futureInput = {
      ...initial,
      payType: "DAILY",
      baseRate: "3456.78",
      effectiveFrom: "2099-04-01",
      changeReason: "Future rate revision",
      components: [],
    }
    const beforeFuture = await captureCompensationState(prisma)
    const futureResponse = await request(
      `/payroll/compensation/${employee.id}/versions`,
      adminToken,
      futureInput,
    )
    assert.equal(
      futureResponse.status,
      201,
      await futureResponse.clone().text(),
    )
    const future = (await futureResponse.json()) as {
      compensation: { id: string; baseRate: string }
    }
    assert.equal(future.compensation.baseRate, "3456.78")

    const repeatedFutureSubmission = await request(
      `/payroll/compensation/${employee.id}/versions`,
      adminToken,
      futureInput,
    )
    assert.equal(repeatedFutureSubmission.status, 409)

    const duplicateDate = await request(
      `/payroll/compensation/${employee.id}/versions`,
      adminToken,
      {
        ...initial,
        effectiveFrom: "2099-04-01",
        changeReason: "Duplicate effective date",
        components: [],
      },
    )
    assert.equal(duplicateDate.status, 409)

    const historyResponse = await request(
      `/payroll/compensation/${employee.id}/history`,
    )
    assert.equal(historyResponse.status, 200)
    const history = (await historyResponse.json()) as {
      rows: { id: string; baseRate: string; effectiveFrom: string }[]
    }
    assert.equal(history.rows.length, 2)
    assert.equal(history.rows[0].baseRate, "3456.78")
    assert.equal(history.rows[1].baseRate, "72500.10")
    assert.equal(history.rows[1].effectiveFrom, manilaToday())

    const details = await request(`/payroll/compensation/${employee.id}`)
    assert.equal(details.status, 200)
    const detailBody = (await details.json()) as {
      current: { baseRate: string } | null
      future: { baseRate: string } | null
    }
    assert.equal(detailBody.current?.baseRate, "72500.10")
    assert.equal(detailBody.future?.baseRate, "3456.78")

    const list = await request(
      "/payroll/compensation?search=PAY-COMP-001&departmentId=" +
        encodeURIComponent(department.id),
    )
    assert.equal(list.status, 200)
    const listBody = (await list.json()) as {
      rows: {
        compensation: { baseRate: string } | null
        configurationStatus: string
      }[]
    }
    assert.equal(listBody.rows.length, 1)
    assert.equal(listBody.rows[0].compensation?.baseRate, "72500.10")
    assert.equal(listBody.rows[0].configurationStatus, "CONFIGURED")

    const unrelatedEmployees = await request("/employees?search=PAY-COMP-001")
    assert.equal(unrelatedEmployees.status, 200)
    const employeeResponseBody = await unrelatedEmployees.text()
    assert.ok(!employeeResponseBody.includes("72500.10"))
    assert.ok(!employeeResponseBody.includes("1250.05"))
    assert.ok(!employeeResponseBody.includes("baseRate"))

    const compensationAudit = await prisma.workforceManagementChange.findMany({
      where: {
        subjectType: "COMPENSATION",
        subjectId: employee.id,
      },
    })
    assert.equal(compensationAudit.length, 2)
    const compensationAuditJson = JSON.stringify(compensationAudit)
    assert.ok(compensationAuditJson.includes(first.compensation.id))
    assert.ok(compensationAuditJson.includes(future.compensation.id))
    assert.ok(compensationAuditJson.includes("Initial compensation setup"))
    assert.ok(!compensationAuditJson.includes("72500.10"))
    assert.ok(!compensationAuditJson.includes("1250.05"))

    // PG-034-F007-A003-T021 independently accounts for the accepted and rejected revision effects.
    const afterFuture = await captureCompensationState(prisma)
    const old = afterFuture.versions.find(
      ({ id }) => id === first.compensation.id,
    )!
    const prior = beforeFuture.versions.find(({ id }) => id === old.id)!
    const saved = afterFuture.versions.find(
      ({ id }) => id === future.compensation.id,
    )!
    assert.deepEqual(
      { ...old, effectiveTo: prior.effectiveTo, updatedAt: prior.updatedAt },
      prior,
    )
    assert.equal(old.effectiveTo?.toISOString().slice(0, 10), "2099-03-31")
    assert.equal(saved.employeeId, employee.id)
    assert.equal(saved.createdById, prior.createdById)
    assert.equal(saved.baseRate.toFixed(2), "3456.78")
    assert.equal(saved.effectiveFrom.toISOString().slice(0, 10), "2099-04-01")
    assert.equal(saved.effectiveTo, null)
    assert.deepEqual(saved.components, [])
    assert.deepEqual(
      old.components.map(({ calculationType }) => calculationType),
      ["FIXED", "FIXED"],
    )
    for (const [previousVersionId, versionId, reason] of [
      [null, first.compensation.id, "Initial compensation setup"],
      [first.compensation.id, future.compensation.id, "Future rate revision"],
    ] as const) {
      const observed = compensationAudit.find(
        ({ changes }) =>
          (changes as { versionId?: string }).versionId === versionId,
      )
      assert.equal(observed?.actorAccountId, prior.createdById)
      assert.equal(observed?.actorRoleAtTime, "ADMIN")
      assert.equal(observed?.origin, "PAYROLL_MANAGEMENT")
      assert.equal(observed?.action, "VERSION_CREATED")
      assert.deepEqual(observed?.changes, {
        previousVersionId,
        versionId,
        reason,
      })
    }
    assert.deepEqual(
      afterFuture.versions.filter(
        ({ employeeId }) => employeeId !== employee.id,
      ),
      beforeFuture.versions.filter(
        ({ employeeId }) => employeeId !== employee.id,
      ),
    )
    for (const layer of [
      "employees",
      "departments",
      "runs",
      "calculations",
      "items",
      "itemComponents",
      "payslips",
      "batches",
      "transfers",
    ] as const)
      assert.deepEqual(afterFuture[layer], beforeFuture[layer])

    // PG-034-F003-A002-T008 adds independent ordering and literal filter boundaries.
    const tied = await prisma.employee.createManyAndReturn({
      data: [
        {
          id: "pg034-order-z",
          employeeId: "PG034-Z_%",
          fullName: "PG034 Tie",
          status: "INACTIVE",
          departmentId: department.id,
        },
        {
          id: "pg034-order-a",
          employeeId: "PG034-A_%",
          fullName: "PG034 Tie",
          departmentId: department.id,
        },
        {
          id: "pg034-order-b",
          employeeId: "PG034-Axy",
          fullName: "PG034 Tie",
          departmentId: department.id,
        },
      ],
    })
    assert.equal(tied.length, 3)
    const directoryBefore = await captureCompensationState(prisma)
    const tieQuery = {
      search: "PG034 Tie",
      departmentId: department.id,
      status: "NOT_CONFIGURED",
    }
    const sorted = await directory(tieQuery)
    assert.deepEqual(
      sorted.rows.map(({ employee }) => employee.employeeId),
      ["PG034-A_%", "PG034-Axy", "PG034-Z_%"],
    )
    const far = await directory({ ...tieQuery, page: "100000" })
    assert.deepEqual(far, { rows: [], total: 3, page: 100000, pageSize: 10 })
    const literal = await directory({ search: "_%" })
    assert.deepEqual(
      literal.rows.map(({ employee }) => employee.employeeId),
      ["PG034-A_%", "PG034-Z_%"],
    )
    assert.deepEqual(await captureCompensationState(prisma), directoryBefore)

    const invalidSchedule = await request(
      "/payroll/settings/versions",
      adminToken,
      {
        frequency: "SEMI_MONTHLY",
        firstCutoffDay: 31,
        effectiveFrom: manilaToday(),
        currency: "PHP",
        changeReason: "Bad cutoff",
      },
    )
    assert.equal(invalidSchedule.status, 400)

    const baseline = await request("/payroll/settings/readiness")
    assert.equal(baseline.status, 200)
    const readiness = (await baseline.json()) as {
      capabilities: { id: string; state: string; reason: string }[]
    }
    assert.equal(
      readiness.capabilities.find(({ id }) => id === "calculation")?.reason,
      "NO_EFFECTIVE_SCHEDULE",
    )
    assert.equal(
      readiness.capabilities.find(({ id }) => id === "approval")?.state,
      "READY",
    )
    const monthly = await request("/payroll/settings/versions", adminToken, {
      expectedLatestId: null,
      frequency: "MONTHLY",
      firstCutoffDay: null,
      effectiveFrom: manilaToday(),
      currency: "PHP",
      changeReason: "Initial monthly schedule",
    })
    assert.equal(monthly.status, 201, await monthly.clone().text())
    const monthlyBody = (await monthly.json()) as {
      configuration: {
        id: string
        frequency: string
        periods: { startDay: number }[]
      }
    }
    assert.equal(monthlyBody.configuration.frequency, "MONTHLY")
    assert.equal(monthlyBody.configuration.periods[0].startDay, 1)

    const scheduleResponses = await Promise.all(
      ["2099-04-01", "2099-05-01"].map((effectiveFrom) =>
        request("/payroll/settings/versions", adminToken, {
          frequency: "SEMI_MONTHLY",
          firstCutoffDay: 15,
          effectiveFrom,
          currency: "PHP",
          changeReason: `Future semi-monthly schedule ${effectiveFrom}`,
          expectedLatestId: monthlyBody.configuration.id,
        }),
      ),
    )
    assert.deepEqual(
      scheduleResponses.map(({ status }) => status).sort(),
      [201, 409],
    )
    const semiMonthly = scheduleResponses.find(({ status }) => status === 201)!
    assert.equal(semiMonthly.status, 201, await semiMonthly.clone().text())
    const semiMonthlyBody = (await semiMonthly.json()) as {
      configuration: {
        effectiveFrom: string
        periods: { startDay: number; endDay: number | string }[]
      }
    }
    assert.deepEqual(semiMonthlyBody.configuration.periods, [
      { startDay: 1, endDay: 15 },
      { startDay: 16, endDay: "LAST_DAY" },
    ])

    const settings = await request("/payroll/settings")
    assert.equal(settings.status, 200)
    const { capabilities } = (await settings.json()) as {
      capabilities: Record<string, unknown>
    }
    assert.deepEqual(capabilities, {
      simulatorEnabled:
        process.env.NODE_ENV === "development" &&
        process.env.PAYROLL_LOCAL_SIMULATOR === "true",
      liveDisbursementsEnabled: false,
      sandboxDestinationKinds: ["TEST_BANK", "TEST_EWALLET"],
    })
    const settingsHistory = await request("/payroll/settings/history")
    assert.equal(settingsHistory.status, 200)
    const settingsBody = (await settingsHistory.json()) as {
      rows: { frequency: string; effectiveTo: string | null }[]
    }
    assert.equal(settingsBody.rows.length, 2)
    assert.equal(settingsBody.rows[0].frequency, "SEMI_MONTHLY")
    assert.equal(settingsBody.rows[1].frequency, "MONTHLY")
    const expectedEnd =
      semiMonthlyBody.configuration.effectiveFrom === "2099-04-01"
        ? "2099-03-31"
        : "2099-04-30"
    assert.equal(settingsBody.rows[1].effectiveTo, expectedEnd)

    const configAudit = await prisma.workforceManagementChange.findMany({
      where: { subjectType: "PAYROLL_CONFIGURATION" },
    })
    assert.equal(configAudit.length, 2)
    assert.ok(
      JSON.stringify(configAudit).includes(
        `Future semi-monthly schedule ${semiMonthlyBody.configuration.effectiveFrom}`,
      ),
    )

    const superadminWrite = await request(
      `/payroll/compensation/${employee.id}/versions`,
      superadminToken,
      initial,
    )
    assert.equal(superadminWrite.status, 403)
  },
)

test(
  "simultaneous Payroll revisions cannot create overlapping compensation intervals",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const user = await prisma.user.create({
      data: {
        id: "payroll-concurrent-admin",
        role: Role.ADMIN,
        email: "concurrent-admin@payroll.test",
        passwordHash: "not-a-real-password-hash",
      },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PAY-CONCURRENT-001",
        fullName: "Concurrent Revision Test",
      },
    })
    const token = (await issueSession(user)).token
    const create = (effectiveFrom: string) =>
      fetch(`${base}/payroll/compensation/${employee.id}/versions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          payType: "MONTHLY",
          baseRate: "50000.00",
          currency: "PHP",
          effectiveFrom,
          changeReason: "Concurrent revision race",
          components: [],
        }),
      })
    const initial = await create("2026-01-01")
    assert.equal(initial.status, 201, await initial.clone().text())
    const [first, second] = await Promise.all([
      create("2099-01-01"),
      create("2100-01-01"),
    ])
    assert.ok([201, 409].includes(first.status))
    assert.ok([201, 409].includes(second.status))
    assert.ok(first.status === 201 || second.status === 201)

    const versions = await prisma.employeeCompensation.findMany({
      where: { employeeId: employee.id },
      orderBy: { effectiveFrom: "asc" },
    })
    assert.ok(versions.length >= 2)
    for (let index = 0; index < versions.length - 1; index++) {
      const priorEnd = versions[index].effectiveTo
      assert.ok(priorEnd)
      assert.ok(priorEnd < versions[index + 1].effectiveFrom)
    }
  },
)
