import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import {
  account,
  pg036App,
  request,
} from "../../support/pg036-payroll-documents.js"

const defaults = {
  revision: 0,
  showCompanyLogo: true,
  showEmployeeId: true,
  requirePublicationConfirmation: true,
  requireSimulationConfirmation: false,
}

const schedule = {
  frequency: "MONTHLY",
  firstCutoffDay: null,
  currency: "PHP",
  effectiveFrom: "2090-01-01",
  changeReason: "Synthetic schedule",
  expectedLatestId: null,
}

test(
  "[PG-040-F001-A013-T013] Readiness projects local capability state without writing",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const reader = await account(prisma, "settings-readiness", "SUPERADMIN")
    const writer = await account(prisma, "settings-readiness-writer")
    const snapshot = async () => ({
      schedules: await prisma.payrollConfiguration.findMany(),
      preferences: await prisma.payrollPreferences.findMany(),
      attempts: await prisma.payrollTransferAttempt.findMany(),
      audit: await prisma.workforceManagementChange.findMany(),
      compensation: await prisma.employeeCompensation.findMany(),
    })
    const before = await snapshot()
    const path = "/payroll/settings/readiness"
    const disabled = await request(base, reader, path)
    const oldMode = process.env.NODE_ENV
    const oldSimulator = process.env.PAYROLL_LOCAL_SIMULATOR
    let enabled: Response
    try {
      process.env.NODE_ENV = "development"
      process.env.PAYROLL_LOCAL_SIMULATOR = "true"
      enabled = await request(base, reader, path)
    } finally {
      process.env.NODE_ENV = oldMode
      process.env.PAYROLL_LOCAL_SIMULATOR = oldSimulator
    }
    const after = await snapshot()
    const capabilities = [
      [
        "calculation",
        "NOT_CONFIGURED",
        "NO_EFFECTIVE_SCHEDULE",
        "/module/payroll/compensation",
      ],
      ["approval", "READY", "APPROVAL_AVAILABLE", "/module/payroll/approvals"],
      [
        "publication",
        "READY",
        "PUBLICATION_AVAILABLE",
        "/module/payroll/payslips",
      ],
      [
        "simulation",
        "UNAVAILABLE",
        "SIMULATOR_DISABLED",
        "/module/payroll/disbursements",
      ],
      [
        "real-disbursement",
        "UNAVAILABLE",
        "LIVE_EXECUTION_DISABLED",
        "/module/payroll/disbursements",
      ],
      [
        "reconciliation",
        "READY",
        "RECONCILIATION_AVAILABLE",
        "/module/payroll/reconciliation",
      ],
    ]
    for (const [response, simulation] of [
      [disabled, false],
      [enabled, true],
    ] as const) {
      const body = (await response.json()) as {
        capabilities: {
          id: string
          state: string
          reason: string
          target: string
          label: string
          description: string
        }[]
        permissions: unknown[]
      }
      assert.equal(response.status, 200)
      assert.equal(response.headers.get("cache-control"), "private, no-store")
      assert.deepEqual(
        body.capabilities.map(({ id, state, reason, target }) => [
          id,
          state,
          reason,
          target,
        ]),
        capabilities.map((row) =>
          simulation && row[0] === "simulation"
            ? [
                "simulation",
                "READY",
                "SIMULATOR_ENABLED",
                "/module/payroll/disbursements",
              ]
            : row,
        ),
      )
      assert.ok(
        body.capabilities.every(
          ({ label, description }) =>
            label.length > 0 && description.length > 0,
        ),
      )
      assert.deepEqual(body.permissions, [
        { role: "ADMIN", read: true, manage: true },
        { role: "SUPERADMIN", read: true, manage: false },
        { role: "STAFF", read: false, manage: false },
        { role: "USER", read: false, manage: false },
      ])
    }
    assert.deepEqual(after, before)
    const effectiveFrom = new Date("2020-01-01")
    const effective = await prisma.payrollConfiguration.create({
      data: {
        frequency: "MONTHLY",
        effectiveFrom,
        createdById: writer.user.id,
        changeReason: "Synthetic effective schedule",
      },
    })
    async function calculationState(state: string, reason: string) {
      const beforeRead = await snapshot()
      const response = await request(base, reader, path)
      const body = (await response.json()) as {
        capabilities: { id: string; state: string; reason: string }[]
      }
      const afterRead = await snapshot()
      assert.deepEqual(afterRead, beforeRead)
      assert.equal(response.status, 200)
      const calculation = body.capabilities.find(
        ({ id }) => id === "calculation",
      )
      assert.deepEqual(
        [calculation?.state, calculation?.reason],
        [state, reason],
      )
    }
    await calculationState("READY", "CALCULATION_AVAILABLE")
    const employee = await prisma.employee.create({
      data: {
        employeeId: "PG040-READINESS",
        fullName: "Synthetic readiness employee",
        employmentType: "FULL_TIME",
        status: "ACTIVE",
        startDate: effectiveFrom,
      },
    })
    const compensation = await prisma.employeeCompensation.create({
      data: {
        employeeId: employee.id,
        payType: "MONTHLY",
        baseRate: "0",
        effectiveFrom,
        createdById: writer.user.id,
        changeReason: "Synthetic zero rate",
      },
    })
    await calculationState("ATTENTION_REQUIRED", "NO_EFFECTIVE_COMPENSATION")
    await prisma.employeeCompensation.update({
      where: { id: compensation.id },
      data: { baseRate: "1000" },
    })
    await calculationState("READY", "CALCULATION_AVAILABLE")
    await prisma.payrollConfiguration.update({
      where: { id: effective.id },
      data: { changeReason: "x" },
    })
    await calculationState("ATTENTION_REQUIRED", "INVALID_EFFECTIVE_SCHEDULE")
  },
)

test(
  "[PG-040-F001-A011-T011] Schedule history closes its predecessor and rejects conflicts",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "settings-lineage")
    const submit = (body: Record<string, unknown>) =>
      request(base, admin, "/payroll/settings/versions", "POST", body)
    const first = await submit(schedule)
    const firstId = (
      await prisma.payrollConfiguration.findFirstOrThrow({
        where: { effectiveFrom: new Date("2090-01-01") },
      })
    ).id
    const generated = await request(base, admin, "/payroll/periods", "POST", {
      year: 2090,
    })
    const snapshot = async () => ({
      schedules: await prisma.payrollConfiguration.findMany({
        orderBy: { effectiveFrom: "asc" },
      }),
      periods: await prisma.payrollPeriod.findMany({ orderBy: { id: "asc" } }),
      audit: await prisma.workforceManagementChange.findMany({
        orderBy: { id: "asc" },
      }),
    })
    const before = await snapshot()
    const stale = await submit({ ...schedule, effectiveFrom: "2090-02-01" })
    const same = await submit({ ...schedule, expectedLatestId: firstId })
    const crossing = await submit({
      ...schedule,
      expectedLatestId: firstId,
      effectiveFrom: "2090-01-31",
    })
    const afterDenials = await snapshot()
    const reason = "Synthetic successor schedule"
    const succeeded = await submit({
      ...schedule,
      expectedLatestId: firstId,
      effectiveFrom: "2091-01-01",
      changeReason: reason,
    })
    const after = await snapshot()
    const successor = after.schedules.find(({ effectiveFrom }) =>
      effectiveFrom.toISOString().startsWith("2091-01-01"),
    )
    assert.equal(first.status, 201)
    assert.equal(generated.status, 201)
    assert.equal(before.periods.length, 12)
    assert.ok(
      before.periods.every((period) => period.configurationId === firstId),
    )
    assert.deepEqual(
      [stale.status, same.status, crossing.status],
      [409, 409, 409],
    )
    assert.deepEqual(afterDenials, before)
    assert.equal(succeeded.status, 201)
    assert.equal(after.schedules.length, before.schedules.length + 1)
    assert.equal(
      after.schedules
        .find(({ id }) => id === firstId)
        ?.effectiveTo?.toISOString(),
      "2090-12-31T00:00:00.000Z",
    )
    assert.equal(successor?.createdById, admin.user.id)
    assert.equal(successor?.changeReason, reason)
    assert.deepEqual(after.periods, before.periods)
    const event = after.audit.find(
      ({ subjectId }) => subjectId === successor?.id,
    )
    assert.equal(after.audit.length, before.audit.length + 1)
    assert.equal(event?.actorAccountId, admin.user.id)
    assert.deepEqual(event?.changes, {
      previousVersionId: firstId,
      versionId: successor?.id,
      reason,
    })
  },
)

test(
  "[PG-040-F001-A014-T014] Audit projection filters and pages tied events",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const actor = await account(prisma, "settings-audit")
    const reader = await account(prisma, "settings-audit-reader", "SUPERADMIN")
    const when = new Date("2026-01-01T00:00:00.000Z")
    const ids = Array.from(
      { length: 11 },
      (_, index) => "pg040-audit-" + String(index).padStart(2, "0"),
    )
    for (const id of [...ids, "pg040-other-subject", "pg040-other-origin"]) {
      await prisma.workforceManagementChange.create({
        data: {
          id,
          operationId: randomUUID(),
          actorAccountId: actor.user.id,
          actorRoleAtTime: "ADMIN",
          origin:
            id === "pg040-other-origin"
              ? "EMPLOYEE_MANAGEMENT"
              : "PAYROLL_MANAGEMENT",
          action: "VERSION_CREATED",
          subjectType:
            id === "pg040-other-subject"
              ? "COMPENSATION"
              : "PAYROLL_CONFIGURATION",
          subjectId: id + "-subject",
          changedFields: ["reason"],
          changes: { reason: "Synthetic private history detail" },
          createdAt: when,
        },
      })
    }
    const snapshot = () =>
      prisma.workforceManagementChange.findMany({ orderBy: { id: "asc" } })
    const before = await snapshot()
    const path = "/payroll/settings/audit"
    const responses = await Promise.all([
      request(base, reader, path + "?subject=PAYROLL_CONFIGURATION&page=1"),
      request(base, reader, path + "?subject=PAYROLL_CONFIGURATION&page=2"),
      request(base, reader, path + "?page=0"),
      request(base, reader, path + "?subject=UNKNOWN"),
    ])
    const bodies: unknown[] = await Promise.all(
      responses.map((response) => response.json()),
    )
    const after = await snapshot()
    const projections = [...ids].reverse().map((id) => ({
      id,
      actorName: actor.user.fullName,
      actorRoleAtTime: "ADMIN",
      action: "VERSION_CREATED",
      activity: null,
      subjectType: "PAYROLL_CONFIGURATION",
      subjectId: id + "-subject",
      createdAt: when.toISOString(),
    }))
    assert.deepEqual(after, before)
    assert.deepEqual(
      responses.map(({ status }) => status),
      [200, 200, 400, 400],
    )
    assert.deepEqual(bodies[0], {
      page: 1,
      pageSize: 10,
      total: 11,
      rows: projections.slice(0, 10),
    })
    assert.deepEqual(bodies[1], {
      page: 2,
      pageSize: 10,
      total: 11,
      rows: projections.slice(10),
    })
  },
)

test(
  "[PG-040-F001-A009-T009] Settings endpoints enforce read and manage grants",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "settings-admin")
    const reader = await account(prisma, "settings-reader", "SUPERADMIN")
    const staff = await account(prisma, "settings-staff", "STAFF")
    const user = await account(prisma, "settings-user", "USER")
    const inactive = await account(prisma, "settings-inactive", "ADMIN", {
      isActive: false,
    })
    const snapshot = async () => ({
      schedules: await prisma.payrollConfiguration.findMany(),
      preferences: await prisma.payrollPreferences.findMany(),
      audit: await prisma.workforceManagementChange.findMany(),
    })
    const before = await snapshot()
    const statuses: { actual: number; expected: number; label: string }[] = []
    const denials: { actual: unknown; expected: unknown; label: string }[] = []
    const roles = [
      { label: "ADMIN", actor: admin, read: 200, write: true },
      { label: "SUPERADMIN", actor: reader, read: 200, write: false },
      { label: "STAFF", actor: staff, read: 403, write: false },
      { label: "USER", actor: user, read: 403, write: false },
      { label: "inactive", actor: inactive, read: 401, write: false },
      { label: "anonymous", actor: undefined, read: 401, write: false },
    ]
    for (const { actor, label, read, write } of roles) {
      for (const suffix of [
        "",
        "/history",
        "/readiness",
        "/audit",
        "/preferences",
      ]) {
        const response = await request(
          base,
          actor,
          "/payroll/settings" + suffix,
        )
        statuses.push({
          actual: response.status,
          expected: read,
          label: label + " GET " + suffix,
        })
        if (read !== 200)
          denials.push({
            actual: await response.json(),
            expected: {
              error:
                read === 403
                  ? "Insufficient permissions"
                  : actor
                    ? "Invalid or expired session"
                    : "Authentication required",
            },
            label: label + " GET " + suffix,
          })
      }
      if (write) continue
      for (const [suffix, method, body] of [
        ["/versions", "POST", schedule],
        ["/preferences", "PUT", { ...defaults, showCompanyLogo: false }],
      ] as const) {
        const response = await request(
          base,
          actor,
          "/payroll/settings" + suffix,
          method,
          body,
        )
        statuses.push({
          actual: response.status,
          expected: read === 401 ? 401 : 403,
          label: label + " " + method,
        })
        denials.push({
          actual: await response.json(),
          expected: {
            error:
              read !== 401
                ? "Insufficient permissions"
                : actor
                  ? "Invalid or expired session"
                  : "Authentication required",
          },
          label: label + " " + method,
        })
      }
    }
    const unchanged = await snapshot()
    const created = await request(
      base,
      admin,
      "/payroll/settings/versions",
      "POST",
      schedule,
    )
    const saved = await request(
      base,
      admin,
      "/payroll/settings/preferences",
      "PUT",
      { ...defaults, showCompanyLogo: false },
    )
    const final = await snapshot()
    assert.deepEqual(unchanged, before)
    for (const { actual, expected, label } of statuses)
      assert.equal(actual, expected, label)
    for (const { actual, expected, label } of denials)
      assert.deepEqual(actual, expected, label)
    assert.equal(created.status, 201)
    assert.equal(saved.status, 200)
    assert.equal(final.schedules.length, before.schedules.length + 1)
    assert.equal(final.preferences[0]?.showCompanyLogo, false)
    assert.equal(final.audit.length, before.audit.length + 2)
    const added = final.audit.filter(
      ({ id }) => !before.audit.some((row) => row.id === id),
    )
    assert.ok(
      added.every(
        ({ actorAccountId, actorRoleAtTime, origin }) =>
          actorAccountId === admin.user.id &&
          actorRoleAtTime === "ADMIN" &&
          origin === "PAYROLL_MANAGEMENT",
      ),
    )
  },
)

test(
  "[PG-040-F001-A010-T010] Schedule validation enforces exact input boundaries",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "settings-validation")
    const submit = (body: Record<string, unknown>) =>
      request(base, admin, "/payroll/settings/versions", "POST", body)
    const snapshot = async () => ({
      versions: await prisma.payrollConfiguration.findMany(),
      audit: await prisma.workforceManagementChange.findMany(),
    })
    const before = await snapshot()
    const invalid = [
      { currency: "USD" },
      { effectiveFrom: "2090-02-30" },
      { changeReason: "ab" },
      { changeReason: "x".repeat(501) },
      { changeReason: "abc\u0000" },
      { createdById: admin.user.id },
      { firstCutoffDay: 15 },
      { frequency: "SEMI_MONTHLY", firstCutoffDay: 0 },
      { frequency: "SEMI_MONTHLY", firstCutoffDay: 28 },
    ]
    const invalidStatuses = []
    for (const patch of invalid)
      invalidStatuses.push((await submit({ ...schedule, ...patch })).status)
    const unchanged = await snapshot()
    const accepted = []
    for (const [date, cutoff, reason] of [
      ["2090-01-01", 1, " abc "],
      ["2090-02-01", 27, "x".repeat(500)],
    ] as const) {
      const head = await prisma.payrollConfiguration.findFirst({
        orderBy: { effectiveFrom: "desc" },
      })
      accepted.push(
        (
          await submit({
            ...schedule,
            frequency: "SEMI_MONTHLY",
            firstCutoffDay: cutoff,
            effectiveFrom: date,
            changeReason: reason,
            expectedLatestId: head?.id ?? null,
          })
        ).status,
      )
    }
    const rows = await prisma.payrollConfiguration.findMany({
      orderBy: { effectiveFrom: "asc" },
    })
    assert.deepEqual(unchanged, before)
    assert.deepEqual(
      invalidStatuses,
      invalid.map(() => 400),
    )
    assert.deepEqual(accepted, [201, 201])
    assert.deepEqual(
      rows.slice(-2).map(({ currency, changeReason, firstCutoffDay }) => ({
        currency,
        changeReason,
        firstCutoffDay,
      })),
      [
        { currency: "PHP", changeReason: "abc", firstCutoffDay: 1 },
        { currency: "PHP", changeReason: "x".repeat(500), firstCutoffDay: 27 },
      ],
    )
  },
)

test(
  "[PG-040-F001-A012-T012] Preference defaults, revisions and audit are exact",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const admin = await account(prisma, "settings-preference")
    const path = "/payroll/settings/preferences"
    const update = (body: Record<string, unknown>) =>
      request(base, admin, path, "PUT", body)
    const snapshot = async () => ({
      preferences: await prisma.payrollPreferences.findMany(),
      audit: await prisma.workforceManagementChange.findMany(),
    })
    const initial = await request(base, admin, path)
    const initialBody: unknown = await initial.json()
    const before = await snapshot()
    const invalid = await Promise.all([
      update({ ...defaults, revision: -1 }),
      update({ ...defaults, showCompanyLogo: "false" }),
      update({ ...defaults, unexpected: true }),
    ])
    const afterInvalid = await snapshot()
    const changed = { ...defaults, showCompanyLogo: false }
    const result = await update(changed)
    const resultBody: unknown = await result.json()
    const committed = await snapshot()
    const noop = await update({ ...changed, revision: 1 })
    const noopBody: unknown = await noop.json()
    const stale = await update(changed)
    const after = await snapshot()
    assert.equal(initial.status, 200)
    assert.deepEqual(initialBody, defaults)
    assert.deepEqual(before.preferences, [])
    assert.deepEqual(
      invalid.map(({ status }) => status),
      [400, 400, 400],
    )
    assert.deepEqual(afterInvalid, before)
    assert.equal(result.status, 200)
    assert.deepEqual(resultBody, { ...changed, revision: 1 })
    assert.deepEqual(committed.preferences, [
      { id: "payroll-preferences", ...changed, revision: 1 },
    ])
    const audit = committed.audit.filter(
      ({ action }) => action === "PAYROLL_PREFERENCES_UPDATED",
    )
    assert.equal(audit.length, 1)
    assert.equal(audit[0]?.actorAccountId, admin.user.id)
    assert.deepEqual(audit[0]?.changedFields, ["showCompanyLogo"])
    assert.deepEqual(audit[0]?.changes, {
      showCompanyLogo: { before: true, after: false },
    })
    assert.equal(noop.status, 200)
    assert.deepEqual(noopBody, { ...changed, revision: 1 })
    assert.equal(stale.status, 409)
    assert.deepEqual(after, committed)
  },
)
