import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import type { Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import {
  assertError,
  auditRow,
  envelopeKeys,
  history,
  observe,
} from "../../support/pg032-logs.js"

type Log = {
  id: string
  operationId?: string
  message: string
  summaryDetail: string | null
  correlationId: string | null
  source: string
  event: string
  actor: { id: string | null; role: Role | null; attribution: string }
  effects: {
    target: { type: string; id: string }
    changes: { field: string; before?: unknown; after?: unknown }[]
  }[]
}

test(
  "Workforce Compliance logs group new operations and safely merge attendance and leave",
  { timeout: 120_000 },
  async (t) => {
    let now = new Date("2026-11-17T08:00:00+08:00")
    const { prisma, base } = await startPgliteApp(t, {
      app: { attendanceClock: () => now },
    })
    async function account(role: Role) {
      const user = await prisma.user.create({
        data: {
          role,
          fullName: role,
          email: `${role}@compliance.test`,
          passwordHash: "PRIVATE-HASH",
        },
      })
      return { user, token: (await issueSession(user)).token }
    }
    const superadmin = await account("SUPERADMIN")
    const admin = await account("ADMIN")
    const staff = await account("STAFF")
    const client = await account("USER")
    const endpoint = "/workforce-compliance-logs"
    const spoofed = randomUUID()

    function request(path: string, actor = superadmin, body?: object) {
      return fetch(base + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${actor.token}`,
          "Content-Type": "application/json",
          "X-Correlation-ID": spoofed,
        },
        body: body && JSON.stringify(body),
      })
    }
    async function read(query = "") {
      const response = await request(endpoint + query)
      const text = await response.text()
      assert.equal(response.status, 200, text)
      assert.equal(response.headers.get("cache-control"), "no-store")
      assert.doesNotMatch(
        text,
        /PRIVATE|SICK|requestKey|originalSession|reviewNote|actionId/,
      )
      return JSON.parse(text) as {
        events: Log[]
        total: number
        page: number
        pageSize: number
        snapshot: string
        asOf: string
      }
    }

    assert.equal((await fetch(base + endpoint)).status, 401)
    for (const account of [admin, staff, client])
      assert.equal((await request(endpoint, account)).status, 403)
    for (const query of [
      "page=0",
      "source=unknown",
      "event=unknown",
      "correlationId=bad",
      "from=bad",
      "asOf=bad",
      "snapshot=2:1:",
      "snapshot=1:4:4",
      "range=unknown",
      "search=%00",
      "actorId[]=x",
    ])
      assert.equal((await request(`${endpoint}?${query}`)).status, 400)
    assert.equal((await read()).total, 0)

    const pg032Department = await prisma.department.create({
      data: { name: "PG032 Reader Boundary" },
    })
    const pg032Head = await prisma.user.create({
      data: {
        role: "STAFF",
        email: "pg032-head@example.test",
        fullName: "Synthetic Head",
        departmentId: pg032Department.id,
        passwordHash: "synthetic",
      },
    })
    await prisma.department.update({
      where: { id: pg032Department.id },
      data: { headId: pg032Head.id },
    })
    const pg032Inactive = await prisma.user.create({
      data: {
        role: "SUPERADMIN",
        email: "pg032-inactive@example.test",
        fullName: "Inactive Reader",
        passwordHash: "synthetic",
      },
    })
    const inactiveSession = await issueSession(pg032Inactive)
    await prisma.user.update({
      where: { id: pg032Inactive.id },
      data: { isActive: false },
    })
    // Keep the new positive and paging fixture outside all default-window
    // reads in the original declaration.
    const pg032Stamp = new Date(Date.now() - 35 * 86_400_000)
    await prisma.attendanceAudit.create({
      data: auditRow("pg032-bounds-sentinel", pg032Stamp),
    })
    const pg032Query = new URLSearchParams({
      from: pg032Stamp.toISOString(),
      to: pg032Stamp.toISOString(),
    })
    const pg032Before = await history(prisma)
    const allowed = await request(`${endpoint}?${pg032Query}`)
    const allowedResult = await observe(allowed)
    const denials = await Promise.all(
      [
        fetch(base + endpoint),
        request(endpoint, admin),
        request(endpoint, staff),
        request(endpoint, client),
        request(endpoint, {
          user: pg032Head,
          token: (await issueSession(pg032Head)).token,
        }),
        request(endpoint, {
          user: pg032Inactive,
          token: inactiveSession.token,
        }),
      ].map(async (result) => observe(await result)),
    )
    assert.deepEqual(await history(prisma), pg032Before)
    assert.equal(allowedResult.status, 200)
    assert.equal(allowed.headers.get("cache-control"), "no-store")
    assert.deepEqual(Object.keys(allowedResult.body).sort(), envelopeKeys)
    assert.equal(allowedResult.body.total, 1)
    denials.forEach((result, i) =>
      assertError(result, [401, 403, 403, 403, 403, 401][i]),
    )

    const invalidFilters = [
      ["extra=true", "Invalid log filters"],
      ["source=leave&source=policies", "Invalid log filters"],
      ["search=" + "z".repeat(81), "Invalid log filters"],
      [
        "page=100001",
        "Choose a valid page and a log range of at most 366 days",
      ],
      ["actorId=invalid!", "Invalid log filters"],
      ["subjectId=invalid!", "Invalid log filters"],
      ["operationId=bad", "Invalid log filters"],
      ["correlationId=bad", "Invalid log filters"],
      ["range=bad", "Invalid log filters"],
      ["event=bad", "Invalid log filters"],
      ["source=bad", "Invalid log filters"],
    ] as const
    const rejected = await Promise.all(
      invalidFilters.map(async ([query]) =>
        observe(await request(`${endpoint}?${query}`)),
      ),
    )
    const accepted = await Promise.all(
      ["page=1", "page=100000", "search=" + "z".repeat(80)].map(async (query) =>
        observe(await request(`${endpoint}?${pg032Query}&${query}`)),
      ),
    )
    assert.deepEqual(await history(prisma), pg032Before)
    rejected.forEach((result, i) =>
      assertError(result, 400, invalidFilters[i][1]),
    )
    for (const result of accepted) {
      assert.equal(result.status, 200)
      assert.equal(result.body.page, 1)
    }
    assert.deepEqual(
      (accepted[1].body.events as Log[]).map(({ id }) => id),
      ["attendance:pg032-bounds-sentinel"],
    )

    const policyResponse = await request("/attendance/policies", admin, {
      name: "PRIVATE-POLICY-LABEL",
      timeZone: "Asia/Manila",
      unpaidBreaksEnabled: true,
      overnightRequiresReview: false,
      days: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        isWorkingDay: true,
        requiredMinutes: 60,
      })),
    })
    assert.equal(
      policyResponse.status,
      201,
      await policyResponse.clone().text(),
    )
    const trace = policyResponse.headers.get("X-Correlation-ID")
    assert.ok(trace && trace !== spoofed)
    const { policy } = (await policyResponse.json()) as {
      policy: { id: string }
    }
    const policyLog = await read(`?subjectId=${policy.id}&event=CREATED`)
    assert.equal(policyLog.total, 1)
    const [operation] = policyLog.events
    assert.ok(operation.operationId && operation.operationId !== trace)
    assert.equal(operation.correlationId, trace)
    assert.equal(operation.actor.role, "ADMIN")
    assert.equal(operation.actor.id, admin.user.id)
    assert.equal(operation.effects.length, 8)
    assert.equal(operation.effects[0].target.type, "Attendance policy")
    assert.deepEqual(
      operation.effects[0].changes.find(({ field }) => field === "Policy name"),
      { field: "Policy name" },
    )

    const employee = await prisma.employee.create({
      data: {
        employeeId: "COMP-01",
        fullName: "Workforce Employee",
        userId: staff.user.id,
      },
    })
    const assignment = await prisma.attendancePolicyAssignment.create({
      data: {
        employeeId: employee.id,
        policyId: policy.id,
        effectiveFrom: new Date("2026-01-01"),
      },
    })
    const legacy = (await read(`?subjectId=${assignment.id}`)).events[0]
    assert.equal(legacy.operationId, undefined)
    assert.equal(legacy.correlationId, null)
    assert.equal(legacy.actor.attribution, "UNKNOWN")
    assert.equal(
      legacy.message,
      "Assigned an attendance policy for Workforce Employee.",
    )

    const clockIn = await request("/attendance/me/clock-in", staff, {})
    assert.equal(clockIn.status, 201, await clockIn.clone().text())
    const session = await prisma.attendanceWorkSession.findFirstOrThrow({
      where: { employeeId: employee.id },
    })
    now = new Date("2026-11-17T10:00:00+08:00")
    const clockOut = await request("/attendance/me/clock-out", staff, {
      sessionId: session.id,
    })
    assert.equal(clockOut.status, 200, await clockOut.clone().text())
    const overtime = await read("?source=overtime&event=SUBMITTED")
    assert.equal(overtime.total, 1)
    assert.equal(
      overtime.events[0].correlationId,
      clockOut.headers.get("X-Correlation-ID"),
    )
    assert.equal(
      overtime.events[0].message,
      "Recorded clock-out for Workforce Employee.",
    )
    assert.equal(
      overtime.events[0].summaryDetail,
      "Overtime request also submitted",
    )
    assert.deepEqual(
      overtime.events[0].effects.map(({ target }) => target.type),
      ["Attendance session", "Overtime request"],
    )

    const input = {
      requestKey: randomUUID(),
      type: "SICK",
      reason: "PRIVATE-LEAVE-REASON",
      startDate: "2026-11-18",
      endDate: "2026-11-18",
    }
    const leave = await request("/leave/requests", staff, input)
    assert.equal(leave.status, 201, await leave.clone().text())
    const { request: leaveRequest } = (await leave.json()) as {
      request: { id: string }
    }
    assert.equal((await request("/leave/requests", staff, input)).status, 201)
    const decision = await request(
      `/leave/requests/${leaveRequest.id}/approve`,
      superadmin,
      {
        actionId: randomUUID(),
        expectedVersion: 1,
        note: "PRIVATE-REVIEW-NOTE",
      },
    )
    assert.equal(decision.status, 200, await decision.clone().text())
    const leaveLogs = await read("?source=leave&search=Workforce+Employee")
    assert.equal(leaveLogs.total, 2)
    const approval = leaveLogs.events.find(({ event }) => event === "APPROVED")
    assert.ok(approval)
    assert.equal(
      approval.message,
      "Approved a leave request for Workforce Employee.",
    )
    assert.equal(
      approval.correlationId,
      decision.headers.get("X-Correlation-ID"),
    )
    assert.deepEqual(approval.effects[0].changes, [
      { field: "Status", before: "SUBMITTED", after: "APPROVED" },
    ])
    assert.equal((await read("?search=PRIVATE")).total, 0)
    assert.equal((await read("?from=2020-01-01&to=2020-01-02")).total, 0)

    for (let index = 0; index < 26; index++)
      await prisma.attendancePolicy.create({
        data: { name: "Legacy policy", timeZone: "Asia/Manila" },
      })
    const first = await read("?source=policies")
    const last = await read("?source=policies&page=999")
    assert.equal(first.total, 28)
    assert.equal(first.pageSize, 25)
    assert.equal(last.page, 2)
    assert.equal(last.events.length, 3)

    const firstRecent = await read("?source=policies&range=24h")
    await prisma.attendancePolicy.create({
      data: { name: "New policy during browsing", timeZone: "Asia/Manila" },
    })
    // This row becomes visible after page one with a timestamp inside its window.
    await prisma.attendanceAudit.create({
      data: {
        actionId: randomUUID(),
        entityId: "backdated",
        entityType: "AttendancePolicy",
        action: "INSERT",
        reason: "Historical import",
        after: { name: "Historical import" },
        createdAt: new Date(Date.parse(firstRecent.asOf) - 100),
      },
    })
    const next = await read(
      `?source=policies&range=24h&page=2&asOf=${encodeURIComponent(firstRecent.asOf)}&snapshot=${encodeURIComponent(firstRecent.snapshot)}`,
    )
    assert.equal(next.asOf, firstRecent.asOf)
    assert.equal(next.total, firstRecent.total)
    assert.deepEqual(
      next.events.map(({ id }) => id),
      last.events.map(({ id }) => id),
    )
    const refreshed = await read("?source=policies&range=24h")
    assert.equal(refreshed.total, firstRecent.total + 2)
  },
)
