import assert from "node:assert/strict"
import { test } from "node:test"
import { account } from "./support/pg036-payroll-documents.js"
import {
  api,
  counts,
  endpoint,
  epoch,
  get,
  json,
  ownerOrder,
  population,
  state,
  type Row,
} from "./support/pg050-client-projects.js"

const timeout = 120_000

test(
  "PG-050-T003 independently rejects ineligible actors and sessions",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    const lanes: { label: string; token: string; status: number }[] = []
    for (const key of ["ordinary", "staff", "head", "admin", "root"] as const) {
      lanes.push({ label: key, token: actors[key].token, status: 403 })
    }
    for (const key of ["revoked", "expired", "inactive", "trashed"] as const) {
      const actor = await account(prisma, "pg050-" + key, "USER")
      const userId = actor.user.id
      if (key === "revoked")
        await prisma.session.deleteMany({ where: { userId } })
      if (key === "expired")
        await prisma.session.updateMany({
          where: { userId },
          data: { expiresAt: epoch },
        })
      if (key === "inactive")
        await prisma.user.update({
          where: { id: userId },
          data: { isActive: false },
        })
      if (key === "trashed")
        await prisma.user.update({
          where: { id: userId },
          data: { accountDeletedAt: epoch },
        })
      lanes.push({ label: key, token: actor.token, status: 401 })
    }
    lanes.push({ label: "invalid", token: "aaa.bbb.ccc", status: 401 })
    const discrepancies: unknown[] = []
    for (const { label, token, status } of lanes) {
      try {
        const body = await json<{ error: string }>(
          await get(origin, token),
          status,
        )
        assert.equal(typeof body.error, "string")
        assert.doesNotMatch(
          JSON.stringify(body),
          /p[1-9]|pg050|Foreign confidential/i,
        )
        if (status === 403)
          assert.equal(body.error, "Client project access required")
        t.diagnostic(label + " returned " + status + " with bounded error")
      } catch (error) {
        discrepancies.push(new Error(label, { cause: error }))
      }
    }
    assert.equal(
      discrepancies.length,
      0,
      String(new AggregateError(discrepancies)) +
        discrepancies.map(String).join(", "),
    )
  },
)

test(
  "PG-050-T004 applies owner and lifecycle predicates independently of relationships",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    const a = await json<Row[]>(await get(origin, actors.a.token), 200)
    const b = await json<Row[]>(await get(origin, actors.b.token), 200)
    const empty = await json<Row[]>(await get(origin, actors.empty.token), 200)
    assert.deepEqual(
      a.map(({ id }) => id),
      ownerOrder,
    )
    assert.deepEqual(
      b.map(({ id }) => id),
      ["p9"],
    )
    assert.deepEqual(empty, [])
    assert.deepEqual(
      a.map(({ status }) => status),
      [
        "PLANNED",
        "CANCELLED",
        "COMPLETED",
        "ON_HOLD",
        "IN_PROGRESS",
        "IN_PROGRESS",
      ],
    )
    assert.equal(a[0]?.request?.id, "r6")
    assert.equal(b[0]?.request?.id, "r9")
    assert.equal(
      (await prisma.serviceRequest.findUniqueOrThrow({ where: { id: "r9" } }))
        .clientId,
      actors.a.user.id,
    )
    assert.equal(
      (await prisma.serviceRequest.findUniqueOrThrow({ where: { id: "r6" } }))
        .clientId,
      actors.b.user.id,
    )
    t.diagnostic(
      JSON.stringify({
        a: a.map(({ id }) => id),
        b: b.map(({ id }) => id),
        empty,
      }),
    )
  },
)

test(
  "PG-050-T005 returns exactly the authorized list projection",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    await counts(prisma, actors)
    await prisma.projectNote.create({
      data: {
        projectId: "p2",
        createdById: actors.head.user.id,
        revisions: {
          create: {
            revision: 1,
            content: "PRIVATE-NOTE-BODY",
            authorId: actors.head.user.id,
          },
        },
      },
    })
    const rows = await json<Row[]>(await get(origin, actors.a.token), 200)
    const expectedKeys = [
      "completedTasks",
      "deliverableCount",
      "description",
      "id",
      "memberCount",
      "memberInitials",
      "name",
      "request",
      "startDate",
      "status",
      "taskCount",
      "updatedAt",
    ]
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), expectedKeys)
      if (row.request) {
        assert.deepEqual(Object.keys(row.request).sort(), [
          "id",
          "referenceNumber",
          "service",
        ])
        assert.deepEqual(Object.keys(row.request.service), ["name"])
      }
    }
    assert.equal(rows.find(({ id }) => id === "p1")?.request, null)
    const p2 = rows.find(({ id }) => id === "p2")
    assert.ok(p2)
    assert.deepEqual(p2.request, {
      id: "r2",
      referenceNumber: "PG050-r2",
      service: { name: "PG050 Web Service" },
    })
    assert.equal(p2.description, "Owner description p2")
    assert.equal(p2.startDate, "2026-03-01T00:00:00.000Z")
    assert.equal(p2.updatedAt, "2026-03-01T02:00:00.000Z")
    assert.doesNotMatch(
      JSON.stringify(rows),
      /Foreign confidential|private\.example|00005550100|Private employee|Álvaro|PRIVATE-(NOTE|DOCUMENT|MILESTONE)|clientId|workPlan|workspaceGroup|storage|billing|assignments/i,
    )
  },
)

test(
  "PG-050-T006 independently computes task, milestone and assignment projections",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    await counts(prisma, actors)
    const rows = await json<Row[]>(await get(origin, actors.a.token), 200)
    const mixed = rows.find(({ id }) => id === "p2")
    const zero = rows.find(({ id }) => id === "p1")
    assert.ok(mixed && zero)
    assert.equal(mixed.taskCount, 4)
    assert.equal(mixed.completedTasks, 2)
    assert.equal(zero.taskCount, 0)
    assert.equal(zero.completedTasks, 0)
    assert.equal(mixed.deliverableCount, 1)
    assert.equal(zero.deliverableCount, 0)
    assert.equal(mixed.memberCount, 4)
    assert.deepEqual(mixed.memberInitials, ["ZK", "ÁN", "D"])
    assert.equal(zero.memberCount, 0)
    assert.deepEqual(zero.memberInitials, [])
    assert.equal(
      await prisma.projectStaff.count({ where: { projectId: "p2" } }),
      9,
    )
    assert.equal(
      await prisma.projectMilestone.count({ where: { projectId: "p2" } }),
      4,
    )
    for (const [id, projectId] of [
      ["x01", "p1"],
      ["x02", "p3"],
      ["x03", "p4"],
      ["x04", "p5"],
      ["x05", "p6"],
    ]) {
      await prisma.projectStaff.update({ where: { id }, data: { projectId } })
    }
    const visible = await prisma.projectMilestone.findUniqueOrThrow({
      where: { id: "m1" },
    })
    assert.ok(visible.workflowFileId)
    await prisma.workflowFile.update({
      where: { id: visible.workflowFileId },
      data: { clientVisible: false },
    })
    const isolated = await json<Row[]>(await get(origin, actors.a.token), 200)
    for (const id of ["p1", "p3", "p4", "p5"]) {
      const excluded = isolated.find((row) => row.id === id)
      assert.ok(excluded, id)
      assert.equal(excluded.memberCount, 0, id)
      assert.deepEqual(excluded.memberInitials, [])
    }
    assert.equal(isolated.find(({ id }) => id === "p6")?.memberCount, 2)
    assert.equal(isolated.find(({ id }) => id === "p2")?.deliverableCount, 0)
    t.diagnostic(JSON.stringify({ mixed, zero }))
  },
)

test(
  "PG-050-T007 returns the exact unpaginated production order",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const owner = await account(prisma, "pg050-order", "USER")
    const expected = [
      "13",
      "12",
      "11",
      "10",
      "09",
      "08",
      "07",
      "06",
      "05",
      "04",
      "03",
      "02",
      "01",
    ].map((id) => "p50-order-" + id)
    for (let i = 1; i <= 13; i++) {
      const id = "p50-order-" + String(i).padStart(2, "0")
      await prisma.project.create({
        data: {
          id,
          name: id,
          clientId: owner.user.id,
          status: "IN_PROGRESS",
          updatedAt: new Date(epoch.getTime() + Math.min(i, 12) * 3_600_000),
        },
      })
    }
    for (const query of [
      "",
      "?page=2&limit=1",
      "?search=no-match&status=CANCELLED",
      "?clientId=foreign&requestId=foreign&employeeId=foreign&groupId=foreign",
    ]) {
      const rows = await json<Row[]>(
        await get(origin, owner.token, endpoint + query),
        200,
      )
      assert.equal(rows.length, 13)
      assert.deepEqual(
        rows.map(({ id }) => id),
        expected,
      )
    }
    t.diagnostic(JSON.stringify(expected))
  },
)

test(
  "PG-050-T008 bounds the detail handoff by its distinct authorization predicate",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    for (const key of ["a", "staff", "head"] as const) {
      const detail = await json<{ id: string }>(
        await get(origin, actors[key].token, endpoint + "/p6"),
        200,
      )
      assert.equal(detail.id, "p6", key)
    }
    for (const [key, id] of [
      ["b", "p2"],
      ["b", "p6"],
      ["a", "p7"],
      ["a", "missing-pg050"],
      ["member", "p6"],
      ["outsider", "p6"],
      ["otherHead", "p6"],
    ] as const) {
      const detail = await json<{ error: string }>(
        await get(origin, actors[key].token, endpoint + "/" + id),
        404,
      )
      assert.equal(detail.error, "Project not found", key)
    }
  },
)

test(
  "PG-050-T009 reads without touching protected records or history",
  { timeout },
  async (t) => {
    const { prisma, origin } = await api(t)
    const actors = await population(prisma)
    await counts(prisma, actors)
    await prisma.workflowEvent.create({
      data: {
        id: "pg050-existing-history",
        requestId: "r2",
        actorId: actors.head.user.id,
        type: "SYNTHETIC_BASELINE",
        summary: "Synthetic retained history",
      },
    })
    await prisma.session.updateMany({
      where: { userId: actors.a.user.id },
      data: { lastActiveAt: epoch },
    })
    const before = await state(prisma)
    const sessions = await prisma.session.findMany({ orderBy: { id: "asc" } })
    const reads = await Promise.all([
      get(origin, actors.a.token),
      get(origin, actors.a.token),
      get(origin, actors.b.token),
      get(origin, actors.staff.token),
      get(origin),
    ])
    assert.deepEqual(
      reads.map(({ status }) => status),
      [200, 200, 200, 403, 401],
    )
    for (const response of reads) await response.json()
    assert.deepEqual(await state(prisma), before)
    const after = await prisma.session.findMany({ orderBy: { id: "asc" } })
    const withoutActivity = ({
      lastActiveAt,
      ...row
    }: (typeof after)[number]) => {
      assert.ok(lastActiveAt)
      return row
    }
    assert.deepEqual(after.map(withoutActivity), sessions.map(withoutActivity))
    for (const [index, session] of after.entries()) {
      if (session.userId === actors.a.user.id)
        assert.ok(session.lastActiveAt && session.lastActiveAt > epoch)
      else assert.deepEqual(session.lastActiveAt, sessions[index]?.lastActiveAt)
    }
    t.diagnostic(
      "Independent Prisma reads matched across project, request, group, assignment, milestone, file, note, and audit/history tables; only owner lastActiveAt advanced",
    )
  },
)
