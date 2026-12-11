import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import express from "express"
import { closeServer, listen } from "../../support/pglite-app.js"
import { handleError } from "../../../src/shared/error-handler.js"
import { serviceLogContext } from "../../../src/features/service-operation-logs/log-context.js"
import type { Prisma } from "../../../src/generated/prisma/client.js"
import {
  describeProjectActivity,
  readProjectLogChanges,
} from "../../../src/features/project-management-logs/events.js"
import { projectIncidentMessage } from "../../../src/features/project-management-logs/incidents.js"
import {
  account,
  error,
  json,
  pg036App,
  request,
} from "../../support/pg036-payroll-documents.js"

const route = "/project-management-logs"
const at = new Date("2026-11-16T12:00:00Z")
type Log = {
  id: string
  actor: { id: string; name: string; role: string; attribution: string }
  target: { id: string; label: string; type: string }
  changes: unknown[]
  failureReason: string | null
  failureCode: string | null
  endpoint: string | null
  status: number | null
}
type Result = {
  total: number
  page: number
  pageSize: number
  retentionDays: number
  events: Log[]
}

async function fixture(t: TestContext) {
  const app = await pg036App(t)
  const reader = await account(app.prisma, "pg042-audit-reader", "SUPERADMIN")
  const owner = await account(app.prisma, "pg042-owner", "USER")
  const project = await app.prisma.project.create({
    data: {
      name: "Synthetic Quartz Project",
      clientId: owner.user.id,
      status: "IN_PROGRESS",
    },
  })
  const list = async (query: Record<string, string> = {}) =>
    json<Result>(
      await request(app.base, reader, route + "?" + new URLSearchParams(query)),
    )
  return { ...app, reader, owner, project, list }
}

function row(
  projectId: string,
  overrides: Partial<Prisma.ProjectManagementLogCreateManyInput> = {},
): Prisma.ProjectManagementLogCreateManyInput {
  return {
    id: randomUUID(),
    correlationId: randomUUID(),
    createdAt: new Date(Date.now() - 10000),
    projectId,
    projectName: "Synthetic Quartz Project",
    outcome: "SUCCESS",
    source: "planning",
    event: "TASK_STATUS_CHANGED",
    ...overrides,
  }
}

test(
  "PG-042-T011 current account and session denials",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base, owner } = await fixture(t)
    const inactive = await account(prisma, "pg042-inactive", "SUPERADMIN")
    const archived = await account(prisma, "pg042-archived", "SUPERADMIN")
    const revoked = await account(prisma, "pg042-revoked", "SUPERADMIN")
    const expired = await account(prisma, "pg042-expired", "SUPERADMIN")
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
      data: { expiresAt: at },
    })
    for (const actor of [inactive, archived, revoked, expired])
      await error(
        await request(base, actor, route),
        401,
        "Invalid or expired session",
      )
    const head = await account(prisma, "pg042-head", "STAFF")
    await prisma.department.create({
      data: { name: "Synthetic Audit", headId: head.user.id },
    })
    const admin = await account(prisma, "pg042-admin")
    for (const actor of [admin, head, owner])
      await error(
        await request(base, actor, route),
        403,
        "Insufficient permissions",
      )
  },
)

test(
  "PG-042-T012 scalar, date and page boundaries",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base, reader, project, list } = await fixture(t)
    const now = new Date()
    const bound = new Date(now.getTime() - 10000)
    const exact = row(project.id, { createdAt: bound })
    await prisma.projectManagementLog.createMany({
      data: [
        exact,
        row(project.id, { createdAt: new Date(bound.getTime() - 1) }),
        row(project.id, { createdAt: new Date(bound.getTime() + 1) }),
        row(project.id, { createdAt: new Date(now.getTime() + 86400000) }),
      ],
    })
    await list({ search: "a".repeat(80) })
    await list({ page: "1" })
    await list({ page: "100000" })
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
    assert.deepEqual(
      (
        await list({ from: bound.toISOString(), to: bound.toISOString() })
      ).events.map((x) => x.id),
      [exact.id],
    )
    assert.equal(
      (await list({ to: new Date(now.getTime() + 172800000).toISOString() }))
        .total,
      3,
    )
  },
)

test(
  "PG-042-T013 ordered rows and page clamp with a shared correlation",
  { timeout: 120000 },
  async (t) => {
    const { prisma, project, list } = await fixture(t)
    const correlationId = randomUUID()
    const createdAt = new Date(Date.now() - 10000)
    const ids = Array.from(
      { length: 26 },
      (_, i) => "pgl-" + String(i + 1).padStart(2, "0"),
    )
    await prisma.projectManagementLog.createMany({
      data: ids.map((id) => row(project.id, { id, correlationId, createdAt })),
    })
    const expected = [...ids].reverse()
    const first = await list({ correlationId })
    const second = await list({ correlationId, page: "99" })
    assert.equal(first.total, 26)
    assert.equal(first.pageSize, 25)
    assert.equal(second.total, 26)
    assert.equal(second.page, 2)
    assert.deepEqual(
      first.events.map((x) => x.id),
      expected.slice(0, 25),
    )
    assert.deepEqual(
      second.events.map((x) => x.id),
      expected.slice(25),
    )
    assert.deepEqual(
      await list({ correlationId: randomUUID(), page: "9" }).then(
        ({ page, total, events }) => ({ page, total, events }),
      ),
      { page: 1, total: 0, events: [] },
    )
  },
)

test(
  "PG-042-T014 safe projection and protected-state equality",
  { timeout: 120000 },
  async (t) => {
    const { prisma, reader, project, list } = await fixture(t)
    const data = row(project.id, {
      actorId: reader.user.id,
      actorName: "Recorded Reader",
      actorRole: "SUPERADMIN",
      targetId: "synthetic-task",
      targetLabel: "Synthetic Task",
      changes: [
        { field: "Status", before: "In progress", after: "Done" },
        {
          field: "Private marker",
          before: "SYNTHETIC-PRIVATE",
          after: "SYNTHETIC-PRIVATE",
        },
      ],
    })
    await prisma.projectManagementLog.createMany({ data: [data] })
    const failure = row(project.id, {
      outcome: "FAILURE",
      event: "API_FAILURE",
      source: "client",
      status: 500,
      endpoint: "PATCH /api/projects/:id/brief",
      failureCode: "ACTIVITY_LOG_PERSISTENCE_FAILED",
      failureReason: "The requested change was rolled back.",
    })
    await prisma.projectManagementLog.createMany({ data: [failure] })
    const snapshot = () =>
      Promise.all([
        prisma.project.findMany(),
        prisma.projectManagementLog.findMany(),
        prisma.serviceOperationLog.findMany(),
      ])
    const before = await snapshot()
    const session = await prisma.session.findFirstOrThrow({
      where: { userId: reader.user.id },
    })
    const event = (await list({ outcome: "SUCCESS" })).events[0]
    const incident = (await list({ outcome: "FAILURE" })).events[0]
    assert.deepEqual(
      {
        status: incident.status,
        code: incident.failureCode,
        reason: incident.failureReason,
        endpoint: incident.endpoint,
      },
      {
        status: 500,
        code: "ACTIVITY_LOG_PERSISTENCE_FAILED",
        reason: "The requested change was rolled back.",
        endpoint: "PATCH /api/projects/:id/brief",
      },
    )
    assert.deepEqual(event.actor, {
      id: reader.user.id,
      name: "Recorded Reader",
      role: "SUPERADMIN",
      attribution: "RECORDED",
    })
    assert.deepEqual(event.target, {
      id: "synthetic-task",
      label: "Synthetic Task",
      type: "Task",
    })
    assert.deepEqual(event.changes, [
      { field: "Status", before: "In progress", after: "Done" },
    ])
    assert.doesNotMatch(
      JSON.stringify(event),
      /SYNTHETIC-PRIVATE|Private marker/,
    )
    assert.deepEqual(
      await prisma.session.findUniqueOrThrow({ where: { id: session.id } }),
      session,
    )
    const stale = await prisma.session.update({
      where: { id: session.id },
      data: { lastActiveAt: at },
    })
    await list()
    const touched = await prisma.session.findUniqueOrThrow({
      where: { id: session.id },
    })
    assert.ok(touched.lastActiveAt && touched.lastActiveAt > at)
    assert.deepEqual({ ...touched, lastActiveAt: stale.lastActiveAt }, stale)
    assert.deepEqual(await snapshot(), before)
  },
)

test("PG-042-T015 typed safe changes and canonical incident fallback", () => {
  const valid = [
    { field: "Name", before: "Original", after: "Renamed" },
    { field: "Task count", before: 0, after: 2 },
    { field: "Completed", before: false, after: true },
    { field: "Attachment type", before: null, after: "application/pdf" },
  ] as const
  assert.deepEqual(
    readProjectLogChanges([
      ...valid,
      { field: "Task count", before: -1, after: 2 },
      { field: "Completed", before: "false", after: true },
      { field: "Name", before: " Original ", after: "Renamed" },
      {
        field: "Attachment type",
        before: null,
        after: "application/octet-stream",
      },
    ]),
    valid,
  )
  assert.equal(
    projectIncidentMessage("GET synthetic"),
    "Project Management request failed",
  )
  assert.equal(
    describeProjectActivity(
      "MILESTONE_COMPLETION_CHANGED",
      "Synthetic milestone",
      readProjectLogChanges([
        { field: "Completed", before: false, after: true },
      ]),
    ),
    "Completed milestone “Synthetic milestone”.",
  )
  assert.equal(
    describeProjectActivity(
      "TEAM_LEAD_CHANGED",
      "Synthetic Lead",
      readProjectLogChanges([
        { field: "Team lead", before: false, after: true },
      ]),
    ),
    "Assigned Synthetic Lead as project team lead.",
  )
  assert.equal(
    describeProjectActivity(
      "CHANGE_REQUEST_REVIEWED",
      null,
      readProjectLogChanges([
        { field: "Status", before: "Pending", after: "Accepted" },
      ]),
    ),
    "Accepted a project change request.",
  )
  assert.equal(
    describeProjectActivity("CANCELLATION_REQUEST_REVIEWED", null, [
      { field: "Status", before: "Pending", after: "Not approved" },
    ]),
    "Declined a project cancellation request.",
  )
  assert.equal(
    describeProjectActivity(
      "DELIVERABLE_CLIENT_REVIEWED",
      "Synthetic deliverable",
      [
        {
          field: "Client decision",
          before: "Pending",
          after: "Revision requested",
        },
      ],
    ),
    "Client requested revisions to deliverable “Synthetic deliverable”.",
  )
  assert.deepEqual(
    readProjectLogChanges([
      { field: "Status", before: "In progress", after: "Done" },
      { field: "Unknown", before: "private", after: "other" },
    ]),
    [{ field: "Status", before: "In progress", after: "Done" }],
  )
  assert.equal(
    describeProjectActivity("TASK_STATUS_CHANGED", "Synthetic Task", [
      { field: "Status", before: "In progress", after: "Done" },
    ]),
    "Moved task “Synthetic Task” to Done.",
  )
  assert.equal(
    projectIncidentMessage(null),
    "Project Management request failed",
  )
  assert.equal(
    projectIncidentMessage("PATCH /api/projects/:id/brief"),
    "Request failed while editing a project brief",
  )
})

test(
  "PG-042-T016 exact conjunction and literal search",
  { timeout: 120000 },
  async (t) => {
    const { prisma, project, list, reader, owner } = await fixture(t)
    const wanted = row(project.id, {
      actorId: reader.user.id,
      actorName: "Synthetic Quartz",
      requestId: "req-one",
      targetId: "target-one",
    })
    await prisma.projectManagementLog.createMany({
      data: [
        wanted,
        row(project.id, {
          actorId: reader.user.id,
          source: "workspace",
          requestId: "req-two",
          targetId: "target-two",
        }),
      ],
    })
    const ids = async (query: Record<string, string>) =>
      (await list(query)).events.map((x) => x.id)
    assert.deepEqual(
      await ids({
        source: "planning",
        outcome: "SUCCESS",
        requestId: "req-one",
        subjectId: "target-one",
        projectId: project.id,
      }),
      [wanted.id],
    )
    assert.deepEqual(
      await ids({ source: "workspace", requestId: "req-one" }),
      [],
    )
    for (const search of [
      "Synthetic Quartz",
      "changed task status",
      "target-one",
      "req-one",
    ]) {
      const result = await ids({ search, source: "planning" })
      assert.deepEqual(result, [wanted.id], search)
    }
    assert.deepEqual(await ids({ search: "  " }), await ids({}))
    const separate = await prisma.project.create({
      data: {
        clientId: owner.user.id,
        name: "Distinct project",
        status: "IN_PROGRESS",
      },
    })
    const incident = row(separate.id, {
      outcome: "FAILURE",
      event: "API_FAILURE",
      source: "client",
      status: 500,
      failureCode: "ACTIVITY_LOG_PERSISTENCE_FAILED",
      failureReason: "Synthetic bounded diagnostic",
      endpoint: "PATCH /api/projects/:id/brief",
    })
    await prisma.projectManagementLog.createMany({ data: [incident] })
    assert.deepEqual(
      await ids({ search: "bounded diagnostic", outcome: "FAILURE" }),
      [incident.id],
    )
    assert.deepEqual(
      await ids({ search: "editing a project brief", outcome: "FAILURE" }),
      [incident.id],
    )
    assert.deepEqual(
      await ids({ projectId: project.id, outcome: "FAILURE" }),
      [],
    )
  },
)

test(
  "PG-042-T017 shared trace returns separate project rows",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base, owner, list } = await fixture(t)
    const head = await account(prisma, "pg042-workspace-head", "STAFF")
    const department = await prisma.department.create({
      data: { name: "Synthetic Managed Department", headId: head.user.id },
    })
    await prisma.user.update({
      where: { id: head.user.id },
      data: { departmentId: department.id },
    })
    await prisma.employee.create({
      data: {
        employeeId: "EXP-PG042HEAD",
        fullName: "Synthetic Head",
        userId: head.user.id,
        departmentId: department.id,
      },
    })
    const service = await prisma.service.create({
      data: {
        name: "Synthetic Workspace Service",
        description: "Local fixture",
        departments: { connect: { id: department.id } },
      },
    })
    const workspace = await prisma.projectWorkspaceGroup.create({
      data: {
        name: "Synthetic Group",
        clientId: owner.user.id,
        createdById: head.user.id,
        structure: "MULTI_WORKSTREAM",
      },
    })
    const projectIds = []
    for (const title of ["Synthetic First", "Synthetic Second"]) {
      const booking = await prisma.serviceRequest.create({
        data: {
          title,
          clientId: owner.user.id,
          serviceId: service.id,
          acceptedDepartmentId: department.id,
          agreedPrice: 0,
          currency: "PHP",
          workflow: { create: { state: "READY_FOR_ACTIVATION" } },
        },
      })
      const project = await prisma.project.create({
        data: {
          name: title,
          clientId: owner.user.id,
          requestId: booking.id,
          workspaceGroupId: workspace.id,
          status: "IN_PROGRESS",
          workPlan: { phases: [] },
        },
      })
      projectIds.push(project.id)
    }
    const complete = () =>
      request(
        base,
        head,
        "/project-workspace/" + workspace.id + "/status",
        "POST",
        { action: "COMPLETE" },
      )
    const response = await complete()
    assert.equal(response.status, 200, await response.text())
    const correlationId = response.headers.get("X-Correlation-ID")
    assert.ok(correlationId)
    const logs = await prisma.projectManagementLog.findMany({
      where: { correlationId, event: "WORKSPACE_COMPLETED" },
    })
    assert.deepEqual(
      new Set(logs.map((log) => log.projectId)),
      new Set(projectIds),
    )
    const serviceRows = () =>
      prisma.serviceOperationLog.count({
        where: { correlationId, event: "REQUEST_CONCLUDED" },
      })
    assert.equal(await serviceRows(), 2)
    const result = await list({ correlationId })
    assert.equal(result.total, 2)
    assert.deepEqual(
      new Set(result.events.map(({ id }) => id)),
      new Set(logs.map(({ id }) => id)),
    )
    assert.equal((await complete()).status, 409)
    assert.equal(await prisma.projectManagementLog.count(), 2)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "REQUEST_CONCLUDED" },
      }),
      2,
    )
  },
)

test(
  "PG-042-T018 ordinary reader errors leave incident history unchanged",
  { timeout: 120000 },
  async (t) => {
    const { prisma, db, base, reader, owner, project, list } = await fixture(t)
    const before = await prisma.projectManagementLog.findMany()
    await error(
      await request(base, reader, route + "?outcome=unsupported"),
      400,
      "Invalid outcome",
    )
    await error(
      await request(base, owner, route),
      403,
      "Insufficient permissions",
    )
    assert.equal((await request(base, reader, "/pg042-missing")).status, 404)
    const unrelated = express()
    unrelated.use(serviceLogContext)
    unrelated.get("/api/pg042-unrelated", (_req, _res, next) =>
      next(new Error("Synthetic unrelated error")),
    )
    unrelated.use(handleError)
    const unrelatedServer = await listen(unrelated)
    t.after(() => closeServer(unrelatedServer.server))
    assert.equal(
      (await fetch(unrelatedServer.origin + "/api/pg042-unrelated")).status,
      500,
    )
    assert.deepEqual(await prisma.projectManagementLog.findMany(), before)
    await db.exec(
      `ALTER TABLE "ProjectManagementLog" ADD CONSTRAINT "pg042_fixture_reject_success" CHECK ("outcome" <> 'SUCCESS' OR "projectName" <> 'Synthetic Rejected Project')`,
    )
    const mutation = await request(
      base,
      owner,
      "/projects/" + project.id + "/brief",
      "PATCH",
      { name: "Synthetic Rejected Project", description: "SYNTHETIC-PRIVATE" },
    )
    assert.equal(mutation.status, 500)
    const correlationId = mutation.headers.get("X-Correlation-ID")
    assert.ok(correlationId)
    let incident = await prisma.projectManagementLog.findFirst({
      where: { correlationId },
    })
    for (let attempt = 0; !incident && attempt < 20; attempt++) {
      await delay(25)
      incident = await prisma.projectManagementLog.findFirst({
        where: { correlationId },
      })
    }
    assert.equal(incident?.event, "API_FAILURE")
    assert.equal(incident?.failureCode, "ACTIVITY_LOG_PERSISTENCE_FAILED")
    assert.equal(incident?.endpoint, "PATCH /api/projects/:id/brief")
    assert.equal(incident?.status, 500)
    assert.equal(
      (await prisma.project.findUniqueOrThrow({ where: { id: project.id } }))
        .name,
      project.name,
    )
    const response = await list({ correlationId, outcome: "FAILURE" })
    assert.equal(response.total, 1)
    assert.doesNotMatch(
      JSON.stringify(response),
      /SYNTHETIC-PRIVATE|pg042_fixture_reject_success|passwordHash|stack/,
    )
  },
)
