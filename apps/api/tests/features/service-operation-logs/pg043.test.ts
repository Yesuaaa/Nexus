import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import express from "express"
import { serviceLogContext } from "../../../src/features/service-operation-logs/log-context.js"
import { handleError } from "../../../src/shared/error-handler.js"
import { HttpError, fail } from "../../../src/shared/http-error.js"
import { closeServer, startPgliteApp } from "../../support/pglite-app.js"
import { pg036EmbeddedSentinel } from "../../support/pg036-payroll-documents.js"
import {
  prepareServiceLogDetails,
  readServiceLogChanges,
} from "../../../src/features/service-operation-logs/audit-context.js"

test("PG-043-T020 distinguishes write validation from legacy read validation", () => {
  const event = "SERVICE_STATUS_CHANGED"
  const transition = {
    field: "Availability",
    before: "Available",
    after: "Unavailable",
  }
  const allowed = Array.from({ length: 16 }, () => transition)
  const excess = [...allowed, transition]
  const legacy = { ...transition, field: "Legacy field" }
  const badScalar = { ...transition, after: Number.POSITIVE_INFINITY }
  const maximum = { ...transition, after: "x".repeat(240) }
  const oversized = { ...transition, after: "x".repeat(241) }

  assert.deepEqual(prepareServiceLogDetails(event, { changes: allowed }), {
    targetType: "Service offering",
    targetLabel: undefined,
    changes: allowed,
  })
  assert.throws(
    () => prepareServiceLogDetails(event, { changes: excess }),
    /Too many service log changes/,
  )
  for (const invalid of [legacy, badScalar, oversized]) {
    assert.throws(
      () => prepareServiceLogDetails(event, { changes: [invalid] }),
      /Invalid service log change/,
    )
  }

  assert.deepEqual(readServiceLogChanges(allowed), allowed)
  assert.deepEqual(readServiceLogChanges([maximum]), [maximum])
  assert.deepEqual(readServiceLogChanges([legacy]), [legacy])
  for (const malformed of [
    excess,
    [transition, badScalar],
    [oversized],
    [{ field: "Availability", before: "Available" }],
    [{ ...transition, field: "x".repeat(81) }],
    null,
  ]) {
    assert.deepEqual(readServiceLogChanges(malformed), [])
  }
})

async function readerFixture(t: TestContext) {
  assert.equal(process.env.NODE_ENV, "test")
  for (const variable of [
    "DATABASE_URL",
    "DIRECT_URL",
    "SHADOW_DATABASE_URL",
  ]) {
    assert.equal(process.env[variable], pg036EmbeddedSentinel)
  }
  const { prisma, base } = await startPgliteApp(t)
  assert.equal(
    /^postgresql:\/\/postgres:postgres@127\.0\.0\.1:\d+\/postgres\?sslmode=disable$/.test(
      process.env.DATABASE_URL ?? "",
    ),
    true,
  )
  assert.equal(process.env.DIRECT_URL, undefined)
  const account = await prisma.user.create({
    data: {
      email: "pg043-reader@example.invalid",
      fullName: "Synthetic reader",
      passwordHash: "synthetic",
      role: "SUPERADMIN",
    },
  })
  const headers = {
    Authorization: `Bearer ${(await issueSession(account)).token}`,
  }
  const correlationId = randomUUID()
  const row = {
    correlationId,
    event: "SERVICE_STATUS_CHANGED",
    outcome: "SUCCESS",
    source: "catalog",
    createdAt: new Date(Date.now() - 60_000),
  }
  const read = (query: string, trace: string = correlationId) =>
    fetch(`${base}/service-operation-logs?correlationId=${trace}&${query}`, {
      headers,
    })
  async function page(query: string, trace?: string) {
    const response = await read(query, trace)
    assert.equal(response.status, 200)
    return (await response.json()) as {
      total: number
      page: number
      pageSize: number
      events: { id: string; actor: unknown }[]
    }
  }
  return { prisma, row, read, page, account, base }
}

test("PG-043-T015 validates filter limits and exact time bounds", async (t) => {
  const { prisma, row, read, page } = await readerFixture(t)
  const at = row.createdAt.getTime()
  const future = new Date(Date.now() + 60_000)
  await prisma.serviceOperationLog.createMany({
    data: [
      { ...row, id: "before", createdAt: new Date(at - 1) },
      { ...row, id: "pivot" },
      { ...row, id: "after", createdAt: new Date(at + 1) },
      { ...row, id: "future", createdAt: future },
    ],
  })
  assert.equal((await page(`search=${"x".repeat(80)}`)).total, 0)
  for (const [query, error] of [
    [`search=${"x".repeat(81)}`, "Invalid log filters"],
    ["page=1&page=2", "Invalid log filters"],
    ["unknown=1", "Invalid log filters"],
    ["page=100001", "Invalid log date range or page"],
  ]) {
    const response = await read(query)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error })
  }
  for (const number of [1, 100000]) {
    const result = await page(`page=${number}`)
    assert.equal(result.page, 1)
    assert.deepEqual(
      result.events.map(({ id }) => id),
      ["after", "pivot", "before"],
    )
  }
  const pivot = encodeURIComponent(row.createdAt.toISOString())
  const exact = await page(`from=${pivot}&to=${pivot}`)
  assert.deepEqual(
    exact.events.map(({ id }) => id),
    ["pivot"],
  )
  const explicit = await page(`to=${encodeURIComponent(future.toISOString())}`)
  assert.deepEqual(
    explicit.events.map(({ id }) => id),
    ["future", "after", "pivot", "before"],
  )
})

test("PG-043-T016 paginates rows with a shared trace in exact tie order", async (t) => {
  const { prisma, row, page } = await readerFixture(t)
  const ids = Array.from(
    { length: 26 },
    (_, index) => `S${String(index + 1).padStart(2, "0")}`,
  )
  await prisma.serviceOperationLog.createMany({
    data: ids.map((id) => ({ ...row, id })),
  })
  for (const [requested, effective, expected] of [
    [1, 1, ids.slice(1).reverse()],
    [2, 2, ["S01"]],
    [100000, 2, ["S01"]],
  ] as const) {
    const result = await page(`page=${requested}`)
    assert.equal(result.total, 26)
    assert.equal(result.page, effective)
    assert.equal(result.pageSize, 25)
    assert.deepEqual(
      result.events.map(({ id }) => id),
      expected,
    )
  }
  const empty = await page("page=2", randomUUID())
  assert.equal(empty.total, 0)
  assert.equal(empty.page, 1)
  assert.equal(empty.pageSize, 25)
  assert.deepEqual(empty.events, [])
})

test("PG-043-T018 distinguishes recorded, current, unavailable and system actors", async (t) => {
  const { prisma, row, page } = await readerFixture(t)
  const createActor = (label: string, fullName: string) =>
    prisma.user.create({
      data: {
        email: `pg043-${label}@example.invalid`,
        fullName,
        passwordHash: "synthetic",
        role: "STAFF",
      },
    })
  const named = await createActor("named", "Original name")
  const blank = await createActor("blank", " ")
  const removed = await createActor("removed", "Removed name")
  await prisma.serviceOperationLog.createMany({
    data: [
      {
        ...row,
        id: "recorded",
        actorId: named.id,
        actorName: "Original name",
        actorRole: "ADMIN",
      },
      { ...row, id: "current", actorId: named.id, actorRole: "ADMIN" },
      { ...row, id: "unavailable", actorId: removed.id, actorRole: "STAFF" },
      { ...row, id: "blank", actorId: blank.id, actorRole: "STAFF" },
      { ...row, id: "system" },
    ],
  })
  await prisma.user.update({
    where: { id: named.id },
    data: { fullName: "Renamed actor" },
  })
  await prisma.user.delete({ where: { id: removed.id } })
  const result = await page("")
  assert.equal(result.total, 5)
  assert.deepEqual(
    Object.fromEntries(result.events.map(({ id, actor }) => [id, actor])),
    {
      recorded: {
        id: named.id,
        name: "Original name",
        role: "ADMIN",
        attribution: "RECORDED",
      },
      current: {
        id: named.id,
        name: "Renamed actor",
        role: "ADMIN",
        attribution: "CURRENT",
      },
      unavailable: {
        id: removed.id,
        name: "Former or unavailable account",
        role: "STAFF",
        attribution: "UNAVAILABLE",
      },
      blank: {
        id: blank.id,
        name: "Account without a display name",
        role: "STAFF",
        attribution: "CURRENT",
      },
      system: { id: null, name: "System", role: null, attribution: "SYSTEM" },
    },
  )
})

type Fixture = Awaited<ReturnType<typeof readerFixture>>

async function syntheticActor(
  { prisma }: Fixture,
  label: string,
  role: "SUPERADMIN" | "ADMIN" | "STAFF" | "USER",
) {
  const user = await prisma.user.create({
    data: {
      email: `pg043-${label}@example.invalid`,
      fullName: `Synthetic ${label}`,
      passwordHash: "synthetic",
      role,
    },
  })
  const { token } = await issueSession(user)
  return {
    user,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  }
}

async function workflowFixture(fixture: Fixture) {
  const owner = await syntheticActor(fixture, "owner", "USER")
  const head = await syntheticActor(fixture, "head", "STAFF")
  const outsider = await syntheticActor(fixture, "outsider", "USER")
  const admin = await syntheticActor(fixture, "catalog-admin", "ADMIN")
  const department = await fixture.prisma.department.create({
    data: { name: "Synthetic PG043 department", headId: head.user.id },
  })
  const service = await fixture.prisma.service.create({
    data: {
      name: "Synthetic PG043 workflow service",
      description: "Synthetic only",
      isActive: true,
      departments: { connect: { id: department.id } },
    },
  })
  const call = (path: string, actor: typeof owner, body?: unknown) =>
    fetch(`${fixture.base}${path}`, {
      headers: actor.headers,
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const submission = await call("/service-requests", owner, {
    serviceId: service.id,
    submissionKey: randomUUID(),
    packageId: null,
    preferredSpecialistId: null,
    goals: "Synthetic goals",
    requirements: "Synthetic requirements",
    expectedTimeline: "Synthetic timeline",
  })
  assert.equal(submission.status, 201, await submission.clone().text())
  const { serviceRequest } = (await submission.json()) as {
    serviceRequest: { id: string }
  }
  const requestId = serviceRequest.id
  assert.equal(
    (await call(`/request-inbox/${requestId}/accept`, head)).status,
    200,
  )
  return { owner, head, outsider, admin, requestId, call }
}

test("PG-043-T014 rejects restricted sessions and related lower roles", async (t) => {
  const fixture = await readerFixture(t)
  const { prisma, base } = fixture
  const { owner, head, admin } = await workflowFixture(fixture)
  async function deny(actor: typeof owner, status: number, error: string) {
    const response = await fetch(`${base}/service-operation-logs`, {
      headers: actor.headers,
    })
    assert.equal(response.status, status)
    assert.deepEqual(await response.json(), { error })
  }
  for (const actor of [owner, head, admin]) {
    await deny(actor, 403, "Insufficient permissions")
  }
  for (const state of ["inactive", "archived", "expired", "revoked"]) {
    const actor = await syntheticActor(fixture, state, "SUPERADMIN")
    const userId = actor.user.id
    if (state === "inactive" || state === "archived") {
      await prisma.user.update({
        where: { id: userId },
        data:
          state === "inactive"
            ? { isActive: false }
            : { accountDeletedAt: new Date() },
      })
    } else if (state === "expired") {
      assert.equal(
        (
          await prisma.session.updateMany({
            where: { userId },
            data: { expiresAt: new Date(Date.now() - 1000) },
          })
        ).count,
        1,
      )
    } else {
      assert.equal(
        (await prisma.session.deleteMany({ where: { userId } })).count,
        1,
      )
    }
    await deny(actor, 401, "Invalid or expired session")
  }
})

test("PG-043-T017 projects bounded rows and preserves scoped state", async (t) => {
  const fixture = await readerFixture(t)
  const { prisma, row, read, account } = fixture
  const { requestId } = await workflowFixture(fixture)
  const changes = [
    { field: "Availability", before: "Unavailable", after: "Available" },
  ]
  await prisma.serviceOperationLog.createMany({
    data: [
      { ...row, id: "valid", changes, requestId },
      {
        ...row,
        id: "bad",
        changes: [{ field: "x", after: { secret: "PRIVATE-PG043" } }],
      },
      { ...row, id: "incident", event: "API_FAILURE", outcome: "FAILURE" },
    ],
  })
  const orderBy = { id: "asc" } as const
  const protectedState = async () => ({
    services: await prisma.service.findMany({ orderBy }),
    requests: await prisma.serviceRequest.findMany({ orderBy }),
    workflows: await prisma.requestWorkflow.findMany({
      orderBy: { requestId: "asc" },
    }),
    receipts: await prisma.workflowActionReceipt.findMany({ orderBy }),
    users: await prisma.user.findMany({ orderBy }),
    logs: await prisma.serviceOperationLog.findMany({ orderBy }),
  })
  const session = await prisma.session.findFirstOrThrow({
    where: { userId: account.id },
  })
  const fresh = new Date()
  await prisma.session.update({
    where: { id: session.id },
    data: { lastActiveAt: fresh },
  })
  const beforeState = await protectedState()
  const beforeSessions = await prisma.session.findMany({ orderBy })
  const response = await read("")
  assert.equal(response.status, 200)
  const body = (await response.json()) as { events: Record<string, unknown>[] }
  assert.deepEqual(Object.keys(body).sort(), [
    "asOf",
    "events",
    "page",
    "pageSize",
    "retentionDays",
    "total",
  ])
  assert.equal(body.events.length, 3)
  for (const event of body.events) {
    assert.deepEqual(Object.keys(event).sort(), [
      "action",
      "actor",
      "actorId",
      "actorRole",
      "changes",
      "correlationId",
      "createdAt",
      "endpoint",
      "event",
      "failureCode",
      "failureReason",
      "id",
      "message",
      "outcome",
      "requestId",
      "source",
      "status",
      "subjectId",
      "summaryDetail",
      "target",
      "targetLabel",
      "targetType",
    ])
    assert.deepEqual(event.changes, event.id === "valid" ? changes : [])
    assert.equal(
      event.failureCode,
      event.id === "incident" ? "LEGACY_UNCLASSIFIED" : null,
    )
    assert.equal(
      event.failureReason,
      event.id === "incident"
        ? "A safe cause was not captured for this earlier incident."
        : null,
    )
  }
  assert.equal(JSON.stringify(body).includes("PRIVATE-PG043"), false)
  assert.deepEqual(await protectedState(), beforeState)
  assert.deepEqual(await prisma.session.findMany({ orderBy }), beforeSessions)
  const stale = new Date(Date.now() - 360_000)
  await prisma.session.update({
    where: { id: session.id },
    data: { lastActiveAt: stale },
  })
  assert.equal((await read("")).status, 200)
  const sessions = await prisma.session.findMany({ orderBy })
  const touched = sessions.find(({ id }) => id === session.id)?.lastActiveAt
  assert.ok(touched && touched > fresh)
  assert.deepEqual(
    sessions.map((entry) =>
      entry.id === session.id ? { ...entry, lastActiveAt: fresh } : entry,
    ),
    beforeSessions,
  )
  assert.deepEqual(await protectedState(), beforeState)
})

test("PG-043-T019 combines exact filters and isolates legacy current-name search", async (t) => {
  const fixture = await readerFixture(t)
  const { prisma, row, page } = fixture
  const { user } = await syntheticActor(fixture, "quartz", "STAFF")
  const requestId = "pg043request1"
  const subjectId = "pg043subject1"
  await prisma.serviceOperationLog.createMany({
    data: [
      {
        ...row,
        id: "label",
        requestId,
        subjectId,
        targetLabel: "Synthetic Sapphire",
      },
      { ...row, id: "decoy", requestId, subjectId: "pg043subject2" },
      {
        ...row,
        id: "failure",
        requestId,
        subjectId,
        outcome: "FAILURE",
        event: "API_FAILURE",
      },
      {
        ...row,
        id: "recorded",
        actorId: user.id,
        actorName: "Historic Emerald",
      },
      { ...row, id: "legacy", actorId: user.id },
    ],
  })
  const ids = async (query: string) =>
    (await page(query)).events.map(({ id }) => id)
  assert.deepEqual(
    await ids(`requestId=${requestId}&subjectId=${subjectId}&outcome=SUCCESS`),
    ["label"],
  )
  assert.deepEqual(await ids("search=Sapphire"), ["label"])
  assert.deepEqual(await ids("search=%20Sapphire%20"), ["label"])
  assert.deepEqual(await ids("search=Emerald"), ["recorded"])
  assert.deepEqual(await ids("search=quartz"), ["legacy"])
  assert.deepEqual(await ids("search=availability&outcome=SUCCESS"), [
    "recorded",
    "legacy",
    "label",
    "decoy",
  ])
  assert.deepEqual(await ids(`search=${row.correlationId}`), [
    "recorded",
    "legacy",
    "label",
    "failure",
    "decoy",
  ])
})

test("PG-043-T021 denies unrelated workflow actions and preserves replay cardinality", async (t) => {
  const fixture = await readerFixture(t)
  const { prisma } = fixture
  const { head, outsider, requestId, call } = await workflowFixture(fixture)
  const path = `/request-workflows/${requestId}/actions`
  const scoped = async () => ({
    request: await prisma.serviceRequest.findUniqueOrThrow({
      where: { id: requestId },
    }),
    workflow: await prisma.requestWorkflow.findUniqueOrThrow({
      where: { requestId },
    }),
    requirements: await prisma.workflowRequirement.findMany({
      where: { requestId },
      orderBy: { id: "asc" },
    }),
    receipts: await prisma.workflowActionReceipt.findMany({
      where: { requestId },
      orderBy: { id: "asc" },
    }),
    logs: await prisma.serviceOperationLog.findMany({
      where: { requestId },
      orderBy: { id: "asc" },
    }),
  })
  const before = await scoped()
  const command = {
    type: "REQUEST_REQUIREMENT",
    actionId: randomUUID(),
    expectedVersion: before.workflow.version,
    title: "Synthetic requirement",
    details: "PRIVATE-PG043 workflow body",
    mandatory: true,
  }
  const denied = await call(path, outsider, command)
  assert.equal(denied.status, 404)
  assert.deepEqual(await denied.json(), { error: "Workflow not found" })
  assert.deepEqual(await scoped(), before)
  const success = await call(path, head, command)
  assert.equal(success.status, 200, await success.clone().text())
  const after = await scoped()
  assert.equal(after.requirements.length, before.requirements.length + 1)
  const receipts = after.receipts.filter(
    ({ actionId }) => actionId === command.actionId,
  )
  assert.equal(receipts.length, 1)
  assert.equal(receipts[0]?.actorId, head.user.id)
  const logs = after.logs.filter(
    ({ event }) => event === "WORKFLOW_ACTION_COMPLETED",
  )
  assert.equal(logs.length, 1)
  assert.equal(logs[0]?.actorId, head.user.id)
  assert.equal(logs[0]?.correlationId, success.headers.get("X-Correlation-ID"))
  assert.deepEqual(logs[0]?.changes, [
    { field: "Workflow action", before: null, after: "Request Requirement" },
    { field: "Requirement count", before: 0, after: 1 },
    { field: "Requirement status", before: null, after: "Requested" },
    { field: "Mandatory requirement", before: null, after: true },
  ])
  const replay = await call(path, head, command)
  assert.equal(replay.status, 200)
  assert.deepEqual(await replay.json(), await success.json())
  assert.deepEqual(await scoped(), after)
  assert.equal(JSON.stringify(logs).includes(command.details), false)
  const visible = await fixture.page("", logs[0].correlationId)
  assert.equal(visible.total, 1)
  assert.equal(visible.events[0]?.id, logs[0].id)
  assert.equal(JSON.stringify(visible).includes(command.details), false)
})

test("PG-043-T022 persists only the eligible sanitized service incident", async (t) => {
  const { prisma, page } = await readerFixture(t)
  const app = express()
  app.use(serviceLogContext)
  const services = express.Router()
  services.get("/pg043-fault", () => {
    throw new HttpError(503, "Synthetic unavailable", undefined, {
      cause: Object.assign(new Error("PRIVATE-PG043"), { code: "P1008" }),
    })
  })
  app.use("/api/services", services)
  app.get("/api/services/pg043-rejected", () =>
    fail(400, "Synthetic rejection"),
  )
  app.get("/api/pg043-unrelated/fault", () =>
    fail(500, "Synthetic unrelated failure"),
  )
  app.use(handleError)
  const server = app.listen(0, "127.0.0.1")
  t.after(() => closeServer(server))
  await new Promise<void>((resolve) => server.once("listening", resolve))
  const address = server.address()
  assert.ok(
    address && typeof address === "object" && address.address === "127.0.0.1",
  )
  const call = (path: string) =>
    fetch(`http://127.0.0.1:${address.port}/api/${path}`)
  const before = await prisma.serviceOperationLog.count()
  const rejected = await call("services/pg043-rejected")
  const unrelated = await call("pg043-unrelated/fault")
  assert.equal(rejected.status, 400)
  assert.equal(unrelated.status, 500)
  const fault = await call("services/pg043-fault")
  assert.equal(fault.status, 503)
  const trace = fault.headers.get("X-Correlation-ID")
  assert.ok(trace)
  let stored = await prisma.serviceOperationLog.findFirst({
    where: { correlationId: trace },
  })
  for (let attempt = 0; !stored && attempt < 25; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    stored = await prisma.serviceOperationLog.findFirst({
      where: { correlationId: trace },
    })
  }
  assert.ok(stored)
  assert.equal(stored.outcome, "FAILURE")
  assert.equal(stored.endpoint, "GET /api/services/pg043-fault")
  assert.equal(stored.failureCode, "DATABASE_TIMEOUT")
  assert.equal(
    stored.failureReason,
    "The database operation timed out before it could finish.",
  )
  assert.equal(stored.status, 503)
  const visible = await page("", trace)
  assert.equal(visible.total, 1)
  assert.equal(visible.events[0]?.id, stored.id)
  assert.equal(
    JSON.stringify([stored, visible]).includes("PRIVATE-PG043"),
    false,
  )
  assert.equal(await prisma.serviceOperationLog.count(), before + 1)
})
