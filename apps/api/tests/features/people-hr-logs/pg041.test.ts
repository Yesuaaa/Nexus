import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import type { Prisma } from "../../../src/generated/prisma/client.js"
import { presentPeopleHrOperations } from "../../../src/features/people-hr-logs/projection.js"
import type { HistoryRow } from "../../../src/features/people-hr-logs/repository.js"
import {
  account,
  error,
  json,
  pg036App,
  request,
} from "../../support/pg036-payroll-documents.js"

const route = "/people-hr-logs"
const instant = new Date("2025-01-01T12:00:00.000Z")

type Result = {
  total: number
  page: number
  events: {
    operationId: string
    effects: {
      id: string
      changes: unknown[]
      notes: { label: string; value: string }[]
    }[]
  }[]
}

function effect(
  actorAccountId: string,
  overrides: Partial<Prisma.WorkforceManagementChangeCreateManyInput> = {},
): Prisma.WorkforceManagementChangeCreateManyInput {
  return {
    id: randomUUID(),
    operationId: randomUUID(),
    actorAccountId,
    actorRoleAtTime: "SUPERADMIN",
    subjectId: "synthetic-subject",
    subjectType: "EMPLOYEE",
    action: "PROFILE_UPDATED",
    origin: "EMPLOYEE_MANAGEMENT",
    changedFields: ["fullName"],
    changes: {},
    createdAt: instant,
    ...overrides,
  }
}

test(
  "PG-041-T010 current account and session admission",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const inactive = await account(prisma, "pg041-inactive", "SUPERADMIN")
    const archived = await account(prisma, "pg041-archived", "SUPERADMIN")
    const revoked = await account(prisma, "pg041-revoked", "SUPERADMIN")
    const expired = await account(prisma, "pg041-expired", "SUPERADMIN")
    const demoted = await account(prisma, "pg041-demoted", "SUPERADMIN")
    await prisma.user.update({
      where: { id: inactive.user.id },
      data: { isActive: false },
    })
    await prisma.user.update({
      where: { id: archived.user.id },
      data: { accountDeletedAt: new Date() },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    await prisma.session.updateMany({
      where: { userId: expired.user.id },
      data: { expiresAt: instant },
    })
    await prisma.user.update({
      where: { id: demoted.user.id },
      data: { role: "ADMIN" },
    })
    for (const actor of [inactive, archived, revoked, expired])
      await error(
        await request(base, actor, route),
        401,
        "Invalid or expired session",
      )
    await error(
      await request(base, demoted, route),
      403,
      "Insufficient permissions",
    )
  },
)

test(
  "PG-041-T011 validation and inclusive date partitions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const reader = await account(prisma, "pg041-boundary", "SUPERADMIN")
    const row = effect(reader.user.id)
    await prisma.workforceManagementChange.createMany({
      data: [
        row,
        effect(reader.user.id, { createdAt: new Date(instant.getTime() - 1) }),
        effect(reader.user.id, { createdAt: new Date(instant.getTime() + 1) }),
      ],
    })
    for (const query of ["search=" + "a".repeat(80), "page=1", "page=100000"])
      await json(await request(base, reader, route + "?" + query))
    for (const query of [
      "search=" + "a".repeat(81),
      "page=1&page=2",
      "unknown=1",
    ])
      await error(
        await request(base, reader, route + "?" + query),
        400,
        "Invalid log filters",
      )
    await error(
      await request(base, reader, route + "?page=100001"),
      400,
      "Invalid log date range or page",
    )
    const bounds = new URLSearchParams({
      from: instant.toISOString(),
      to: instant.toISOString(),
    })
    const data = await json<Result>(
      await request(base, reader, route + "?" + bounds),
    )
    assert.equal(data.total, 1)
    assert.deepEqual(
      data.events.map((event) => event.operationId),
      [row.operationId],
    )
  },
)

test(
  "PG-041-T012 same-effect matching and eligible operation expansion",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const reader = await account(prisma, "pg041-group-reader", "SUPERADMIN")
    const other = await account(prisma, "pg041-group-other")
    const match = effect(reader.user.id, {
      subjectId: "matched-subject",
      origin: "DEPARTMENT_MANAGEMENT",
    })
    const sibling = effect(other.user.id, {
      operationId: match.operationId,
      subjectType: "DEPARTMENT",
      origin: "DEPARTMENT_MANAGEMENT",
      createdAt: new Date(instant.getTime() - 86400000),
    })
    const cross = effect(reader.user.id, { subjectId: "cross-a" })
    await prisma.workforceManagementChange.createMany({
      data: [
        match,
        sibling,
        cross,
        effect(other.user.id, {
          operationId: cross.operationId,
          subjectId: "cross-b",
        }),
      ],
    })
    const filtered = async (subjectId: string) =>
      json<Result>(
        await request(
          base,
          reader,
          route +
            "?" +
            new URLSearchParams({
              subjectId,
              actorId: reader.user.id,
              from: instant.toISOString(),
            }),
        ),
      )
    const missed = await filtered("cross-b")
    assert.equal(missed.total, 0)
    assert.deepEqual(missed.events, [])
    const selected = await filtered("matched-subject")
    assert.equal(selected.total, 1)
    assert.equal(selected.events[0].operationId, match.operationId)
    assert.deepEqual(
      selected.events[0].effects.map((item) => item.id),
      [sibling.id, match.id],
    )
    const newerMatch = effect(reader.user.id, {
      subjectId: match.subjectId,
      createdAt: new Date(instant.getTime() + 1),
    })
    const tiedEffects = ["pg041-sort-a", "pg041-sort-z"].map((id) =>
      effect(other.user.id, {
        id,
        operationId: match.operationId,
        origin: "DEPARTMENT_MANAGEMENT",
        createdAt: new Date(instant.getTime() + 5000),
      }),
    )
    await prisma.workforceManagementChange.createMany({
      data: [newerMatch, ...tiedEffects],
    })
    const ranked = await json<Result>(
      await request(
        base,
        reader,
        route +
          "?" +
          new URLSearchParams({
            subjectId: match.subjectId ?? "",
            actorId: reader.user.id,
            from: instant.toISOString(),
            to: new Date(instant.getTime() + 1).toISOString(),
          }),
      ),
    )
    assert.equal(ranked.total, 2)
    assert.deepEqual(
      ranked.events.map(({ operationId }) => operationId),
      [newerMatch.operationId, match.operationId],
    )
    assert.deepEqual(
      ranked.events[1].effects.map(({ id }) => id),
      [sibling.id, "pg041-sort-z", "pg041-sort-a", match.id],
    )
  },
)

test(
  "PG-041-T013 projection and scoped reader immutability",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const reader = await account(prisma, "pg041-projection", "SUPERADMIN")
    const row = effect(reader.user.id, {
      action: "ASSIGNMENT_CHANGED",
      changedFields: ["departmentId", "privateMarker"],
      changes: {
        departmentId: { before: null, after: "test-department" },
        privateMarker: "SYNTHETIC-PRIVATE",
      },
    })
    await prisma.workforceManagementChange.createMany({ data: [row] })
    const revokeOperation = randomUUID()
    await prisma.accountManagementChange.create({
      data: {
        operationId: revokeOperation,
        actorAccountId: reader.user.id,
        actorRoleAtTime: "SUPERADMIN",
        subjectAccountId: reader.user.id,
        action: "STATUS_CHANGED",
        origin: "EMPLOYEE_MANAGEMENT",
        changedFields: [],
        changes: { sessionsRevoked: true },
        createdAt: instant,
      },
    })
    const state = async () =>
      Promise.all([
        prisma.user.findMany(),
        prisma.employee.findMany(),
        prisma.department.findMany(),
        prisma.team.findMany(),
        prisma.accountManagementChange.findMany(),
        prisma.workforceManagementChange.findMany(),
      ])
    const before = await state()
    const beforeSession = await prisma.session.findFirstOrThrow({
      where: { userId: reader.user.id },
    })
    const data = await json<Result>(
      await request(base, reader, route + "?operationId=" + row.operationId),
    )
    assert.deepEqual(data.events[0].effects[0].changes, [
      { field: "Department ID", before: null, after: "test-department" },
    ])
    assert.doesNotMatch(JSON.stringify(data), /SYNTHETIC-PRIVATE|privateMarker/)
    assert.deepEqual(Object.keys(data.events[0].effects[0]).sort(), [
      "action",
      "changes",
      "id",
      "notes",
      "target",
    ])
    assert.deepEqual(Object.keys(data.events[0]).sort(), [
      "action",
      "actor",
      "actorId",
      "actorRole",
      "changes",
      "correlationId",
      "createdAt",
      "effects",
      "endpoint",
      "event",
      "failureCode",
      "failureReason",
      "id",
      "message",
      "operationId",
      "outcome",
      "requestId",
      "source",
      "status",
      "subjectId",
      "summaryDetail",
      "target",
    ])
    const note = await json<Result>(
      await request(base, reader, route + "?operationId=" + revokeOperation),
    )
    assert.deepEqual(note.events[0].effects[0].notes, [
      { label: "Login sessions", value: "Revoked" },
    ])
    assert.doesNotMatch(JSON.stringify(note), /sessionsRevoked/)
    assert.deepEqual(await state(), before)
    assert.deepEqual(
      await prisma.session.findUniqueOrThrow({
        where: { id: beforeSession.id },
      }),
      beforeSession,
    )
    const clock = Date.now()
    t.mock.method(Date, "now", () => clock)
    const boundary = await prisma.session.update({
      where: { id: beforeSession.id },
      data: { lastActiveAt: new Date(clock - 300000) },
    })
    await json(await request(base, reader, route))
    assert.deepEqual(
      await prisma.session.findUniqueOrThrow({ where: { id: boundary.id } }),
      boundary,
    )
    const stale = await prisma.session.update({
      where: { id: beforeSession.id },
      data: { lastActiveAt: new Date(clock - 300001) },
    })
    await json(await request(base, reader, route))
    const touched = await prisma.session.findUniqueOrThrow({
      where: { id: stale.id },
    })
    assert.ok(
      touched.lastActiveAt &&
        stale.lastActiveAt &&
        touched.lastActiveAt > stale.lastActiveAt,
    )
    assert.deepEqual({ ...touched, lastActiveAt: stale.lastActiveAt }, stale)
    assert.deepEqual(await state(), before)
  },
)

test(
  "PG-041-T014 search normalization and request-time cap",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await pg036App(t)
    const reader = await account(prisma, "pg041-quartz", "SUPERADMIN")
    const old = effect(reader.user.id)
    await prisma.workforceManagementChange.createMany({
      data: [
        old,
        effect(reader.user.id, { createdAt: new Date("2099-01-01T00:00:00Z") }),
      ],
    })
    const ids = async (filters: Record<string, string>) =>
      (
        await json<Result>(
          await request(
            base,
            reader,
            route + "?" + new URLSearchParams(filters),
          ),
        )
      ).events.map((event) => event.operationId)
    assert.deepEqual(await ids({}), [old.operationId])
    assert.deepEqual(await ids({ search: "   " }), [old.operationId])
    assert.deepEqual(await ids({ search: "qUaRtZ" }), [old.operationId])
    assert.deepEqual(await ids({ search: "%" }), [])
    assert.deepEqual(await ids({ to: "2099-02-01T00:00:00Z" }), [
      old.operationId,
    ])
  },
)

test("PG-041-T015 primary effect and management description", () => {
  const row: HistoryRow = {
    id: "employee",
    operationId: "operation",
    actorAccountId: "actor",
    actorRoleAtTime: "ADMIN",
    actorName: "Actor",
    subjectId: "employee",
    subjectType: "EMPLOYEE",
    subjectName: "Synthetic",
    action: "PROFILE_UPDATED",
    origin: "EMPLOYEE_MANAGEMENT",
    changedFields: ["fullName"],
    changes: {},
    createdAt: instant,
  }
  const accountRow: HistoryRow = {
    ...row,
    id: "account",
    subjectType: "ACCOUNT",
  }
  assert.equal(
    presentPeopleHrOperations(["operation"], [accountRow, row])[0].effects[0]
      .id,
    "employee",
  )
  for (const [subjectType, origin] of [
    ["DEPARTMENT", "DEPARTMENT_MANAGEMENT"],
    ["TEAM", "TEAM_MANAGEMENT"],
  ] as const) {
    const primary = { ...row, id: subjectType, subjectType, origin }
    assert.equal(
      presentPeopleHrOperations(["operation"], [{ ...row, origin }, primary])[0]
        .effects[0].id,
      subjectType,
    )
  }
  for (const [before, after, message] of [
    [null, "new-head", /appointed/i],
    ["old-head", null, /removed/i],
  ] as const) {
    const department: HistoryRow = {
      ...row,
      subjectType: "DEPARTMENT",
      action: "HEAD_CHANGED",
      origin: "DEPARTMENT_MANAGEMENT",
      changedFields: ["headId"],
      changes: { headId: { before, after } },
    }
    assert.match(
      presentPeopleHrOperations(["operation"], [department])[0].message,
      message,
    )
  }
})
