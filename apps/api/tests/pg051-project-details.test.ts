import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { signAccessToken } from "../src/features/auth/auth.jwt.js"
import { account } from "./support/pg036-payroll-documents.js"
import {
  api,
  audit,
  details,
  epoch,
  fixture,
  json,
  request,
  snapshot,
  target,
  type Detail,
} from "./support/pg051-project-details.js"

const timeout = { timeout: 120000 }
async function setup(t: TestContext) {
  const { prisma, origin } = await api(t)
  const actors = await fixture(prisma)
  return {
    prisma,
    actors,
    call: (token?: string, path = target, method = "GET", body?: unknown) =>
      request(origin, token, path, method, body),
  }
}
async function deny(response: Response, status: number, error?: string) {
  const body = await json<{ error: string }>(response, status)
  assert.equal(typeof body.error, "string")
  if (error) assert.equal(body.error, error)
  assert.doesNotMatch(
    JSON.stringify(body),
    /Synthetic note|mB|Owner description/,
  )
}
const pending = (
  projectId: string,
  requestedById: string,
  kind: "CHANGE" | "CANCELLATION" = "CHANGE",
) => ({ projectId, requestedById, kind, details })

test(
  "PG-051-T002 distinguishes session and role boundaries",
  timeout,
  async (t) => {
    const { prisma, actors, call } = await setup(t)
    const protectedBefore = await snapshot(prisma)
    await deny(await call(), 401)
    for (const [method, suffix, body] of [
      ["PATCH", "/brief", { name: "Denied name", description: "Synthetic" }],
      ["POST", "/change-requests", { details }],
      ["POST", "/cancellation-requests", { details }],
      ["PATCH", "/change-requests/child", { decision: "ACCEPTED" }],
      ["PATCH", "/cancellation-requests/child", { decision: "ACCEPTED" }],
      ["PATCH", "/milestones/m1", { completed: true }],
    ] as const) {
      await deny(await call(undefined, target + suffix, method, body), 401)
      await deny(
        await call(
          actors.a.token,
          "/api/projects/x%20y" + suffix,
          method,
          body,
        ),
        400,
      )
    }
    assert.deepEqual(await snapshot(prisma), protectedBefore)
    for (const actor of [actors.admin, actors.root])
      await deny(await call(actor.token), 404, "Project not found")
    for (const lane of ["expired", "revoked", "inactive", "trashed"] as const) {
      const actor = await account(prisma, "pg051-" + lane, "USER")
      if (lane === "expired")
        await prisma.session.updateMany({
          where: { userId: actor.user.id },
          data: { expiresAt: epoch },
        })
      if (lane === "revoked")
        await prisma.session.deleteMany({ where: { userId: actor.user.id } })
      if (lane === "inactive")
        await prisma.user.update({
          where: { id: actor.user.id },
          data: { isActive: false },
        })
      if (lane === "trashed")
        await prisma.user.update({
          where: { id: actor.user.id },
          data: { accountDeletedAt: epoch },
        })
      await deny(await call(actor.token), 401)
    }
    await deny(await call("aaa.bbb.ccc"), 401)
    const session = await prisma.session.findFirstOrThrow({
      where: { userId: actors.a.user.id },
    })
    const expired = await signAccessToken(actors.a.user.id, session.id, epoch)
    await deny(await call(expired.token), 401)
  },
)

test(
  "PG-051-T003 uses exact project identity and owner eligibility",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b },
      call,
    } = await setup(t)
    for (const [actor, path, id] of [
      [a, target, "p2"],
      [b, "/api/projects/p9", "p9"],
      [a, "/api/projects/%70%32", "p2"],
      [a, target + "?projectId=p9&clientId=foreign", "p2"],
      [a, "/api/projects/p6", "p6"],
      [a, "/api/projects/p3", "p3"],
      [a, "/api/projects/p4", "p4"],
      [a, "/api/projects/p5", "p5"],
    ] as const) {
      assert.equal(
        (await json<Detail>(await call(actor.token, path), 200)).id,
        id,
      )
    }
    for (const [actor, id] of [
      [b, "p2"],
      [a, "p9"],
      [a, "p7"],
      [a, "p8"],
      [a, "missing-pg051"],
    ] as const)
      await deny(
        await call(actor.token, "/api/projects/" + id),
        404,
        "Project not found",
      )
    for (const id of ["a%2Fb", "a%20b", "x".repeat(81)])
      await deny(
        await call(a.token, "/api/projects/" + id),
        400,
        "Invalid project or milestone ID",
      )
    await prisma.serviceRequest.update({
      where: { id: "r2" },
      data: { clientId: b.user.id },
    })
    assert.equal((await json<Detail>(await call(a.token), 200)).id, "p2")
    await deny(await call(b.token), 404)
  },
)

test(
  "PG-051-T004 checks assigned STAFF and responsible head independently",
  timeout,
  async (t) => {
    const { prisma, actors, call } = await setup(t)
    for (const [actor, head] of [
      [actors.staff, false],
      [actors.head, true],
    ] as const) {
      const body = await json<Detail>(await call(actor.token), 200)
      assert.equal(body.id, "p2")
      assert.equal(body.canReviewChanges, head)
    }
    for (const actor of [
      actors.member,
      actors.outsider,
      actors.otherHead,
      actors.ordinary,
      actors.admin,
    ])
      await deny(await call(actor.token), 404)
    await prisma.projectStaff.create({
      data: {
        projectId: "p9",
        employeeId: "pg050-x",
        approvedById: actors.head.user.id,
      },
    })
    await deny(await call(actors.outsider.token), 404)
    await prisma.projectStaff.create({
      data: {
        projectId: "p2",
        employeeId: "pg050-x",
        approvedById: actors.head.user.id,
      },
    })
    await deny(await call(actors.outsider.token), 404)
    await prisma.project.update({
      where: { id: "p2" },
      data: { startDate: null },
    })
    assert.equal(
      (await json<Detail>(await call(actors.staff.token), 200)).id,
      "p2",
    )
    await prisma.employee.update({
      where: { id: "pg050-s" },
      data: { status: "INACTIVE" },
    })
    await deny(await call(actors.staff.token), 404)
    await prisma.department.update({
      where: { id: "pg050-d" },
      data: { headId: null },
    })
    await deny(await call(actors.head.token), 404)
  },
)

test(
  "PG-051-T005 enforces role-specific projection and exact task arithmetic",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, staff, head },
      call,
    } = await setup(t)
    await prisma.projectChangeRequest.create({
      data: { id: "cA", ...pending("p2", a.user.id) },
    })
    await prisma.projectStaff.updateMany({
      where: { projectId: "p2", employeeId: "pg050-s" },
      data: { isTeamLead: true },
    })
    const keys = [
      "id",
      "name",
      "description",
      "status",
      "startDate",
      "createdAt",
      "request",
      "milestones",
      "workspaceManaged",
      "progress",
      "canManage",
      "canReviewChanges",
      "deliverables",
      "changeRequests",
      "notes",
    ].sort()
    for (const [actor, owner, reviewer] of [
      [a, true, false],
      [staff, false, false],
      [head, false, true],
    ] as const) {
      const body = await json<Detail>(await call(actor.token), 200)
      assert.deepEqual(
        Object.keys(body).sort(),
        owner ? [...keys, "team"].sort() : keys,
      )
      assert.deepEqual(
        body.team,
        owner
          ? { memberCount: 1, memberInitials: ["PE"], leadInitials: "PE" }
          : undefined,
      )
      assert.deepEqual(body.request, {
        id: "r2",
        referenceNumber: "PG050-r2",
        service: { name: "PG050 Web Service" },
      })
      assert.deepEqual(body.progress, { completed: 2, total: 4 })
      assert.deepEqual(
        body.milestones.map((x) => x.id),
        owner ? [] : ["m1", "m2", "m3", "m4", "m5"],
      )
      assert.deepEqual(
        body.changeRequests.map((x) => x.id),
        owner || reviewer ? ["cA"] : [],
      )
      if (!owner) {
        assert.deepEqual(body.notes, [])
        assert.deepEqual(body.deliverables, [])
      }
      assert.doesNotMatch(
        JSON.stringify(body),
        /workPlan|clientId|workspaceGroupId|templateKey|contactNumber|billing|storage|mB|Private employee/,
      )
    }
    const empty = await json<Detail>(
      await call(a.token, "/api/projects/p1"),
      200,
    )
    assert.deepEqual(empty.progress, { completed: 0, total: 0 })
    await prisma.project.update({
      where: { id: "p2" },
      data: { workPlan: { phases: "invalid" } },
    })
    assert.deepEqual((await json<Detail>(await call(a.token), 200)).progress, {
      completed: 0,
      total: 0,
    })
  },
)

test(
  "PG-051-T006 scopes deliverables, notes and latest client review",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b },
      call,
    } = await setup(t)
    await prisma.projectChangeRequest.createMany({
      data: [
        { id: "c-old", ...pending("p2", a.user.id), createdAt: epoch },
        {
          id: "c-new",
          ...pending("p2", a.user.id),
          createdAt: new Date("2026-03-02T00:00:00Z"),
        },
        { id: "foreign-c", ...pending("p9", b.user.id) },
      ],
    })
    const body = await json<Detail>(await call(a.token), 200)
    assert.deepEqual(
      body.deliverables.map((x) => x.id),
      ["m1", "m5"],
    )
    assert.deepEqual(Object.keys(body.deliverables[0]!.workflowFile).sort(), [
      "createdAt",
      "id",
      "mimeType",
      "name",
      "size",
    ])
    assert.deepEqual(
      body.deliverables[0]!.clientReviews.map((x) => x.note),
      ["review-current"],
    )
    assert.deepEqual(
      body.notes.map((x) => x.id),
      ["n2", "n1"],
    )
    for (const note of body.notes)
      assert.deepEqual(Object.keys(note.author), ["fullName"])
    assert.deepEqual(
      body.changeRequests.map((x) => x.id),
      ["c-new", "c-old"],
    )
  },
)

test(
  "PG-051-T007 enforces the independent file boundary and preserves state",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b, staff },
      call,
    } = await setup(t)
    const before = await snapshot(prisma)
    for (const [id, mime, disposition] of [
      ["m1", "text/plain", "attachment"],
      ["m5", "image/png", "inline"],
    ] as const) {
      const res = await call(a.token, target + "/deliverables/" + id + "/file")
      assert.equal(res.status, 200)
      assert.equal(
        res.headers.get("content-type"),
        mime === "text/plain" ? "text/plain; charset=utf-8" : mime,
      )
      const bytes = Buffer.from(await res.arrayBuffer())
      assert.deepEqual(
        bytes,
        id === "m1"
          ? Buffer.from("abcde")
          : Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB9sAAAAASUVORK5CYII=",
              "base64",
            ),
      )
      assert.equal(res.headers.get("content-length"), String(bytes.length))
      assert.match(
        res.headers.get("content-disposition") ?? "",
        new RegExp("^" + disposition),
      )
      if (id === "m1")
        assert.equal(
          res.headers.get("content-disposition"),
          "attachment; filename=\"download\"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%28A%29%27s.txt",
        )
      assert.equal(res.headers.get("x-content-type-options"), "nosniff")
      assert.equal(
        res.headers.get("content-security-policy"),
        "sandbox; default-src 'none'",
      )
    }
    for (const [actor, id] of [
      [b, "m1"],
      [a, "mB"],
      [a, "m2"],
      [a, "m3"],
      [a, "m4"],
      [staff, "m1"],
    ] as const)
      await deny(
        await call(actor.token, target + "/deliverables/" + id + "/file"),
        404,
      )
    assert.deepEqual(await snapshot(prisma), before)
  },
)

test(
  "PG-051-T008 validates and persists owner brief changes",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b, staff },
      call,
    } = await setup(t)
    const write = (body: unknown, token = a.token) =>
      call(token, target + "/brief", "PATCH", body)
    const baseline = await snapshot(prisma)
    const foreign = await prisma.project.findUniqueOrThrow({
      where: { id: "p9" },
    })
    for (const body of [
      [],
      { name: 4, description: "" },
      { name: " a ", description: "" },
      { name: "x".repeat(161), description: "" },
      { name: "valid", description: false },
      { name: "valid", description: "x".repeat(6001) },
    ])
      await deny(await write(body), 400)
    for (const actor of [b, staff])
      await deny(
        await write({ name: "Valid", description: "" }, actor.token),
        404,
      )
    assert.deepEqual(await snapshot(prisma), baseline)
    for (const [name, description, expected] of [
      [" ab ", "  ", "ab"],
      ["x".repeat(160), "x".repeat(6000), "x".repeat(160)],
      [
        "Final synthetic name",
        "  Synthetic trimmed brief  ",
        "Final synthetic name",
      ],
    ]) {
      const result = await json<Detail>(
        await write({ name, description, clientId: b.user.id }),
        200,
      )
      assert.equal(result.name, expected)
      const row = await prisma.project.findUniqueOrThrow({
        where: { id: "p2" },
      })
      assert.equal(row.name, expected)
      assert.equal(row.description, description.trim() || null)
      assert.equal(row.clientId, a.user.id)
    }
    const row = await prisma.project.findUniqueOrThrow({ where: { id: "p2" } })
    await json(
      await write({ name: row.name, description: row.description }),
      200,
    )
    const auditRows = await prisma.projectManagementLog.findMany({
      where: { projectId: "p2", event: "CLIENT_BRIEF_UPDATED" },
    })
    assert.equal(auditRows.length, 3)
    for (const log of auditRows) assert.equal(log.actorId, a.user.id)
    assert.doesNotMatch(JSON.stringify(auditRows), new RegExp("x{200}"))
    assert.doesNotMatch(JSON.stringify(auditRows), /Synthetic trimmed brief/)
    await prisma.project.update({
      where: { id: "p2" },
      data: { status: "COMPLETED" },
    })
    const ended = await snapshot(prisma)
    await deny(await write({ name: "Valid", description: "" }), 409)
    assert.deepEqual(await snapshot(prisma), ended)
    assert.deepEqual(
      await prisma.project.findUniqueOrThrow({ where: { id: "p9" } }),
      foreign,
    )
    await prisma.project.update({
      where: { id: "p2" },
      data: { status: "ON_HOLD" },
    })
    await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id, "CANCELLATION"),
    })
    const blocked = await snapshot(prisma)
    await deny(await write({ name: "Valid", description: "" }), 409)
    assert.deepEqual(await snapshot(prisma), blocked)
  },
)

test(
  "PG-051-T009 independently validates change requests and records actor and history",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b },
      call,
    } = await setup(t)
    const send = (value: unknown, path = target, token = a.token) =>
      call(token, path + "/change-requests", "POST", value)
    const protectedBefore = {
      foreign: await prisma.project.findUniqueOrThrow({ where: { id: "p9" } }),
      workflows: await prisma.requestWorkflow.findMany({
        orderBy: { requestId: "asc" },
      }),
    }
    for (const body of [
      [],
      { details: 8 },
      { details: " " + "x".repeat(9) + " " },
      { details: "x".repeat(4001) },
    ])
      await deny(await send(body), 400)
    await deny(await send({ details }, target, b.token), 404)
    await deny(await send({ details }, "/api/projects/p4"), 409)
    await json(
      await send({ details: " " + "x".repeat(10) + " " }, "/api/projects/p1"),
      201,
    )
    assert.equal(
      (
        await prisma.projectChangeRequest.findFirstOrThrow({
          where: { projectId: "p1" },
        })
      ).details,
      "x".repeat(10),
    )
    await json(await send({ details }, "/api/projects/p3"), 201)
    await json(
      await send({ details: "x".repeat(4000), requestedById: b.user.id }),
      201,
    )
    const row = await prisma.projectChangeRequest.findFirstOrThrow({
      where: { projectId: "p2" },
    })
    assert.equal(row.requestedById, a.user.id)
    assert.equal(row.kind, "CHANGE")
    assert.equal(row.status, "PENDING")
    assert.equal(row.details, "x".repeat(4000))
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: "p2" },
    })
    assert.equal(project.status, "IN_PROGRESS")
    assert.ok(project.updatedAt > epoch)
    await audit(prisma, a.user.id, "CHANGE_REQUEST_SUBMITTED", row.id)
    await deny(await send({ details }), 409)
    assert.deepEqual(
      await prisma.project.findUniqueOrThrow({ where: { id: "p9" } }),
      protectedBefore.foreign,
    )
    assert.deepEqual(
      await prisma.requestWorkflow.findMany({ orderBy: { requestId: "asc" } }),
      protectedBefore.workflows,
    )
    await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id, "CANCELLATION"),
    })
    await deny(await send({ details }), 409)
  },
)

test(
  "PG-051-T010 persists cancellation requests without cancelling early",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b },
      call,
    } = await setup(t)
    const send = (value: unknown, path = target, token = a.token) =>
      call(token, path + "/cancellation-requests", "POST", value)
    for (const body of [
      { details: false },
      { details: "x".repeat(9) },
      { details: "x".repeat(2001) },
    ])
      await deny(await send(body), 400)
    await deny(await send({ details }, target, b.token), 404)
    await deny(await send({ details }, "/api/projects/p4"), 409)
    await deny(await send({ details }, "/api/projects/p1"), 409)
    await json(
      await send({ details: "x".repeat(10) }, "/api/projects/p9", b.token),
      201,
    )
    assert.equal(
      (
        await prisma.projectChangeRequest.findFirstOrThrow({
          where: { projectId: "p9" },
        })
      ).details,
      "x".repeat(10),
    )
    const old = await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id),
    })
    await prisma.serviceRequest.update({
      where: { id: "r2" },
      data: { acceptedDepartmentId: null },
    })
    await json(
      await send({
        details: " " + "x".repeat(2000) + " ",
        status: "ACCEPTED",
        requestedById: b.user.id,
      }),
      201,
    )
    const row = await prisma.projectChangeRequest.findFirstOrThrow({
      where: { projectId: "p2", kind: "CANCELLATION" },
    })
    assert.equal(row.details, "x".repeat(2000))
    assert.equal(row.status, "PENDING")
    assert.equal(row.requestedById, a.user.id)
    assert.equal(
      (await prisma.project.findUniqueOrThrow({ where: { id: "p2" } })).status,
      "IN_PROGRESS",
    )
    assert.equal(
      (
        await prisma.projectChangeRequest.findUniqueOrThrow({
          where: { id: old.id },
        })
      ).status,
      "PENDING",
    )
    const event = await prisma.workflowEvent.findFirstOrThrow({
      where: { requestId: "r2", type: "PROJECT_CANCELLATION_REQUESTED" },
    })
    assert.equal(event.actorId, a.user.id)
    assert.equal(event.entityId, "p2")
    await audit(prisma, a.user.id, "CANCELLATION_REQUEST_SUBMITTED", row.id)
    await deny(await send({ details }), 409)
  },
)

test(
  "PG-051-T011 limits change review to the responsible head and chosen child",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b, head, staff, otherHead },
      call,
    } = await setup(t)
    for (const [id, projectId, requester, kind] of [
      ["cA", "p2", a.user.id, "CHANGE"],
      ["cB", "p9", b.user.id, "CHANGE"],
      ["cancelA", "p2", a.user.id, "CANCELLATION"],
    ] as const)
      await prisma.projectChangeRequest.create({
        data: { id, ...pending(projectId, requester, kind) },
      })
    const write = (token: string, id: string, value: unknown) =>
      call(token, target + "/change-requests/" + id, "PATCH", value)
    const yes = { decision: "ACCEPTED" }
    for (const actor of [a, staff, otherHead])
      await deny(await write(actor.token, "cA", yes), 403)
    for (const value of [
      {},
      { decision: "bogus" },
      { decision: "NOT_APPROVED", responseNote: "ab" },
      { decision: "NOT_APPROVED", responseNote: "x".repeat(2001) },
    ])
      await deny(await write(head.token, "cA", value), 400)
    for (const id of ["cB", "cancelA"])
      await deny(await write(head.token, id, yes), 409)
    await json(
      await write(head.token, "cA", {
        decision: "NOT_APPROVED",
        responseNote: " abc ",
      }),
      200,
    )
    const row = await prisma.projectChangeRequest.findUniqueOrThrow({
      where: { id: "cA" },
    })
    assert.equal(row.status, "NOT_APPROVED")
    assert.equal(row.reviewedById, head.user.id)
    assert.equal(row.responseNote, "abc")
    await audit(prisma, head.user.id, "CHANGE_REQUEST_REVIEWED", "cA")
    await deny(await write(head.token, "cA", yes), 409)
    const next = await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id),
    })
    const cancellationBefore =
      await prisma.projectChangeRequest.findUniqueOrThrow({
        where: { id: "cancelA" },
      })
    const workflowBefore = await prisma.requestWorkflow.findUniqueOrThrow({
      where: { requestId: "r2" },
    })
    await json(await write(head.token, next.id, yes), 200)
    assert.equal(
      (
        await prisma.projectChangeRequest.findUniqueOrThrow({
          where: { id: next.id },
        })
      ).status,
      "ACCEPTED",
    )
    assert.deepEqual(
      await prisma.projectChangeRequest.findUniqueOrThrow({
        where: { id: "cancelA" },
      }),
      cancellationBefore,
    )
    assert.deepEqual(
      await prisma.requestWorkflow.findUniqueOrThrow({
        where: { requestId: "r2" },
      }),
      workflowBefore,
    )
    assert.equal(
      (await prisma.project.findUniqueOrThrow({ where: { id: "p2" } })).status,
      "IN_PROGRESS",
    )
    const ended = await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id),
    })
    await prisma.project.update({
      where: { id: "p2" },
      data: { status: "COMPLETED" },
    })
    const before = await snapshot(prisma)
    await deny(
      await write(head.token, ended.id, {
        decision: "NOT_APPROVED",
        responseNote: "x".repeat(2000),
      }),
      409,
    )
    assert.deepEqual(await snapshot(prisma), before)
    await prisma.project.update({
      where: { id: "p2" },
      data: { status: "ON_HOLD" },
    })
    await json(
      await write(head.token, ended.id, {
        decision: "NOT_APPROVED",
        responseNote: "x".repeat(2000),
      }),
      200,
    )
    assert.equal(
      (
        await prisma.projectChangeRequest.findUniqueOrThrow({
          where: { id: ended.id },
        })
      ).responseNote,
      "x".repeat(2000),
    )
  },
)

test(
  "PG-051-T012 persists cancellation approval and independent decline effects",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b, head, staff },
      call,
    } = await setup(t)
    for (const [id, p, u, k] of [
      ["cancel", "p2", a.user.id, "CANCELLATION"],
      ["cancelB", "p9", b.user.id, "CANCELLATION"],
      ["change", "p2", a.user.id, "CHANGE"],
    ] as const)
      await prisma.projectChangeRequest.create({
        data: { id, ...pending(p, u, k) },
      })
    const write = (token: string, id: string, decision = "ACCEPTED") =>
      call(token, target + "/cancellation-requests/" + id, "PATCH", {
        decision,
        responseNote: "Synthetic reason",
      })
    await deny(await write(staff.token, "cancel"), 403)
    for (const id of ["cancelB", "change"])
      await deny(await write(head.token, id), 409)
    const previous = await prisma.projectChangeRequest.create({
      data: { ...pending("p2", a.user.id), status: "ACCEPTED" },
    })
    const foreignBefore = await prisma.project.findUniqueOrThrow({
      where: { id: "p9" },
    })
    await json(await write(head.token, "cancel"), 200)
    assert.equal(
      (await prisma.project.findUniqueOrThrow({ where: { id: "p2" } })).status,
      "CANCELLED",
    )
    assert.equal(
      (
        await prisma.requestWorkflow.findUniqueOrThrow({
          where: { requestId: "r2" },
        })
      ).state,
      "CANCELLED",
    )
    for (const [id, status] of [
      ["cancel", "ACCEPTED"],
      ["change", "NOT_APPROVED"],
      ["cancelB", "PENDING"],
    ])
      assert.equal(
        (await prisma.projectChangeRequest.findUniqueOrThrow({ where: { id } }))
          .status,
        status,
      )
    assert.equal(
      await prisma.workflowEvent.count({
        where: { requestId: "r2", type: "PROJECT_CANCELLATION_APPROVED" },
      }),
      1,
    )
    await audit(prisma, head.user.id, "CANCELLATION_REQUEST_REVIEWED", "cancel")
    assert.deepEqual(
      await prisma.projectChangeRequest.findUniqueOrThrow({
        where: { id: previous.id },
      }),
      previous,
    )
    const serviceEvent = await prisma.serviceOperationLog.findFirstOrThrow({
      where: {
        requestId: "r2",
        event: "REQUEST_CANCELLED",
        outcome: "SUCCESS",
      },
    })
    assert.equal(serviceEvent.actorId, head.user.id)
    await deny(await write(head.token, "cancel"), 409)
    const another = await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id, "CANCELLATION"),
    })
    const pendingChange = await prisma.projectChangeRequest.create({
      data: pending("p2", a.user.id),
    })
    await deny(await write(head.token, another.id), 409)
    await json(await write(head.token, another.id, "NOT_APPROVED"), 200)
    assert.equal(
      (await prisma.project.findUniqueOrThrow({ where: { id: "p2" } })).status,
      "CANCELLED",
    )
    assert.equal(
      (
        await prisma.projectChangeRequest.findUniqueOrThrow({
          where: { id: another.id },
        })
      ).status,
      "NOT_APPROVED",
    )
    assert.deepEqual(
      await prisma.projectChangeRequest.findUniqueOrThrow({
        where: { id: pendingChange.id },
      }),
      pendingChange,
    )
    assert.deepEqual(
      await prisma.project.findUniqueOrThrow({ where: { id: "p9" } }),
      foreignBefore,
    )
    for (const state of ["ON_HOLD", "CONSULTATION"] as const) {
      await prisma.project.update({
        where: { id: "p2" },
        data: { status: "ON_HOLD" },
      })
      await prisma.requestWorkflow.update({
        where: { requestId: "r2" },
        data: { state },
      })
      const newRequest = await prisma.projectChangeRequest.create({
        data: pending("p2", a.user.id, "CANCELLATION"),
      })
      await json(await write(head.token, newRequest.id), 200)
      assert.equal(
        (
          await prisma.requestWorkflow.findUniqueOrThrow({
            where: { requestId: "r2" },
          })
        ).state,
        state === "ON_HOLD" ? "CANCELLED" : state,
      )
    }
  },
)

test(
  "PG-051-T013 scopes milestone completion and rolls back wrong child writes",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, staff, head, outsider },
      call,
    } = await setup(t)
    const write = (token: string, id: string, completed: unknown) =>
      call(token, target + "/milestones/" + id, "PATCH", { completed })
    const before = await snapshot(prisma)
    await deny(await write(staff.token, "m1", "true"), 400)
    for (const actor of [a, outsider])
      await deny(await write(actor.token, "m1", true), 404)
    await deny(
      await call(staff.token, "/api/projects/p9/milestones/mB", "PATCH", {
        completed: true,
      }),
      404,
    )
    await deny(await write(staff.token, "mB", true), 404)
    assert.deepEqual(await snapshot(prisma), before)
    for (const patch of [
      { status: "ON_HOLD" as const },
      { status: "COMPLETED" as const },
      { status: "IN_PROGRESS" as const, workspaceGroupId: "g1" },
      { workspaceGroupId: null, templateKey: "synthetic" },
    ]) {
      await prisma.project.update({ where: { id: "p2" }, data: patch })
      await deny(await write(staff.token, "m1", true), 404)
    }
    await prisma.project.update({
      where: { id: "p2" },
      data: { status: "IN_PROGRESS", templateKey: null },
    })
    await json(await write(staff.token, "m1", true), 200)
    const done = await prisma.projectMilestone.findUniqueOrThrow({
      where: { id: "m1" },
    })
    assert.ok(done.completedAt)
    await audit(prisma, staff.user.id, "MILESTONE_COMPLETION_CHANGED", "m1")
    const events = await prisma.workflowEvent.findMany({
      where: { requestId: "r2", type: "PROJECT_MILESTONE_UPDATED" },
    })
    assert.equal(events.length, 1)
    assert.equal(events[0]?.actorId, staff.user.id)
    assert.equal(events[0]?.entityId, "p2")
    assert.deepEqual(
      (
        await prisma.workflowNotification.findMany({
          where: { eventId: events[0]?.id },
          orderBy: { userId: "asc" },
        })
      ).map((x) => x.userId),
      [a.user.id, head.user.id],
    )
    await prisma.project.update({
      where: { id: "p2" },
      data: { updatedAt: epoch },
    })
    const beforeNoOp = await snapshot(prisma)
    await json(await write(staff.token, "m1", true), 200)
    assert.ok(
      (await prisma.project.findUniqueOrThrow({ where: { id: "p2" } }))
        .updatedAt > epoch,
    )
    await audit(prisma, staff.user.id, "MILESTONE_COMPLETION_CHANGED", "m1")
    const normalize = (state: Awaited<ReturnType<typeof snapshot>>) => ({
      ...state,
      projects: state.projects.map((row) =>
        row.id === "p2" ? { ...row, updatedAt: epoch } : row,
      ),
    })
    assert.deepEqual(normalize(await snapshot(prisma)), normalize(beforeNoOp))
    await json(await write(head.token, "m1", false), 200)
    const reopen = await prisma.workflowEvent.findFirstOrThrow({
      where: {
        requestId: "r2",
        type: "PROJECT_MILESTONE_UPDATED",
        actorId: head.user.id,
      },
    })
    assert.deepEqual(
      (
        await prisma.workflowNotification.findMany({
          where: { eventId: reopen.id },
        })
      ).map((x) => x.userId),
      [a.user.id],
    )
    assert.equal(
      (await prisma.projectMilestone.findUniqueOrThrow({ where: { id: "m1" } }))
        .completedAt,
      null,
    )
    assert.equal(
      await prisma.projectManagementLog.count({
        where: { event: "MILESTONE_COMPLETION_CHANGED" },
      }),
      2,
    )
  },
)

test(
  "PG-051-T014 reads without protected-state or history writes",
  timeout,
  async (t) => {
    const {
      prisma,
      actors: { a, b, head, staff },
      call,
    } = await setup(t)
    await prisma.session.updateMany({
      where: { userId: a.user.id },
      data: { lastActiveAt: epoch },
    })
    const before = await snapshot(prisma)
    const sessionsBefore = await prisma.session.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
        lastActiveAt: true,
      },
    })
    const replies = await Promise.all(
      [a, head, staff, b, a].map((actor) => call(actor.token)),
    )
    assert.deepEqual(
      replies.map((x) => x.status),
      [200, 200, 200, 404, 200],
    )
    for (const reply of replies) await reply.json()
    assert.deepEqual(await snapshot(prisma), before)
    const owner = await prisma.session.findFirstOrThrow({
      where: { userId: a.user.id },
    })
    assert.ok(owner.lastActiveAt && owner.lastActiveAt > epoch)
    const sessionsAfter = await prisma.session.findMany({
      orderBy: { id: "asc" },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
        lastActiveAt: true,
      },
    })
    assert.deepEqual(
      sessionsAfter.map(({ id, userId, expiresAt, createdAt }) => ({
        id,
        userId,
        expiresAt,
        createdAt,
      })),
      sessionsBefore.map(({ id, userId, expiresAt, createdAt }) => ({
        id,
        userId,
        expiresAt,
        createdAt,
      })),
    )
    assert.deepEqual(
      sessionsAfter.filter((s) => s.userId !== a.user.id),
      sessionsBefore.filter((s) => s.userId !== a.user.id),
    )
  },
)
