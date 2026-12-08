import assert from "node:assert/strict"

import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import { signAccessToken } from "../src/features/auth/auth.jwt.js"
import { digest, seedPg052 } from "./support/pg052-client-deliverable.js"
import { startPgliteApp } from "./support/pglite-app.js"

async function fixture(t: TestContext) {
  const { base, prisma } = await startPgliteApp(t, {
    imageStorage: {
      async upload() {
        throw new Error("PG-052 storage writes disabled")
      },
      async uploadWebp() {
        throw new Error("PG-052 storage writes disabled")
      },
      async remove() {
        throw new Error("PG-052 storage writes disabled")
      },
      publicUrl() {
        return "http://127.0.0.1:1/disabled"
      },
    },
  })
  const seeds = await seedPg052(prisma)
  const { owner } = seeds
  function call(
    path: string,
    token: string | null = owner.token,
    body?: unknown,
  ) {
    return fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  }
  async function protectedState() {
    return {
      projects: await prisma.project.findMany({ orderBy: { id: "asc" } }),
      milestones: await prisma.projectMilestone.findMany({
        orderBy: { id: "asc" },
      }),
      reviews: await prisma.projectDeliverableClientReview.findMany({
        orderBy: { id: "asc" },
      }),
      workflowHistory: await prisma.workflowEvent.findMany({
        orderBy: { id: "asc" },
      }),
      serviceHistory: await prisma.serviceOperationLog.findMany({
        orderBy: { id: "asc" },
      }),
      audits: await prisma.projectManagementLog.findMany({
        orderBy: { id: "asc" },
      }),
      files: await prisma.workflowFile.findMany({ orderBy: { id: "asc" } }),
    }
  }
  return { prisma, ...seeds, call, protectedState }
}

const approve = { decision: "APPROVED" }

test(
  "PG-052-T008 authentication on metadata, file and review",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const before = await f.protectedState()
    async function denied(token: string | null) {
      assert.equal((await f.call(`/projects/${f.p.id}`, token)).status, 401)
      assert.equal((await f.call(f.a.path + "/file", token)).status, 401)
      assert.equal(
        (await f.call(f.a.path + "/review", token, approve)).status,
        401,
      )
    }
    await denied(null)
    await denied("malformed")
    const session = await f.prisma.session.findFirstOrThrow({
      where: { userId: f.owner.user.id },
    })
    await f.prisma.session.update({
      where: { id: session.id },
      data: { lastActiveAt: new Date("2020-01-01") },
    })
    assert.equal((await f.call(`/projects/${f.p.id}`)).status, 200)
    const activity = await f.prisma.session.findUniqueOrThrow({
      where: { id: session.id },
    })
    assert.ok(
      activity.lastActiveAt && activity.lastActiveAt > new Date("2020-01-01"),
    )
    await denied(
      (await signAccessToken(f.foreign.user.id, session.id, session.expiresAt))
        .token,
    )
    await denied(
      (await signAccessToken(f.owner.user.id, session.id, new Date(0))).token,
    )
    await f.prisma.user.update({
      where: { id: f.owner.user.id },
      data: { isActive: false },
    })
    await denied(f.owner.token)
    await f.prisma.user.update({
      where: { id: f.owner.user.id },
      data: { isActive: true, accountDeletedAt: new Date() },
    })
    await denied(f.owner.token)
    await f.prisma.user.update({
      where: { id: f.owner.user.id },
      data: { accountDeletedAt: null, role: "STAFF" },
    })
    assert.equal((await f.call(f.a.path + "/file")).status, 404)
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      404,
    )
    await f.prisma.session.updateMany({
      where: { userId: f.owner.user.id },
      data: { expiresAt: new Date("2020-01-01") },
    })
    await denied(f.owner.token)
    await f.prisma.session.deleteMany({ where: { userId: f.owner.user.id } })
    await denied(f.owner.token)
    assert.deepEqual(await f.protectedState(), before)
  },
)

test(
  "PG-052-T009 rejects incorrectly bound project and milestone pairs",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const before = await f.protectedState()
    for (const [parent, child] of [
      [f.p.id, f.b.milestone.id],
      [f.p.id, f.s.milestone.id],
      [f.other.id, f.a.milestone.id],
      ["unknown", f.a.milestone.id],
      [f.p.id, "unknown"],
    ]) {
      const path = `/projects/${parent}/deliverables/${child}`
      for (const [suffix, body] of [
        ["file", undefined],
        ["review", approve],
      ] as const) {
        const response = await f.call(`${path}/${suffix}`, f.owner.token, body)
        assert.equal(response.status, 404, path)
        assert.doesNotMatch(await response.text(), /PG-052 owner B only/)
      }
    }
    assert.deepEqual(await f.protectedState(), before)
    const bytes = await f.call(f.a.path + "/file?fileId=" + f.b.file.id)
    assert.equal(bytes.status, 200)
    assert.deepEqual(Buffer.from(await bytes.arrayBuffer()), f.a.bytes)
    assert.deepEqual(await f.protectedState(), before)
    assert.equal(
      (
        await f.call(f.a.path + "/review", f.owner.token, {
          ...approve,
          milestoneId: f.b.milestone.id,
          workflowFileId: f.b.file.id,
        })
      ).status,
      200,
    )
    const review =
      await f.prisma.projectDeliverableClientReview.findFirstOrThrow()
    assert.equal(review.milestoneId, f.a.milestone.id)
    assert.equal(review.workflowFileId, f.a.file.id)
    assert.equal(review.clientId, f.owner.user.id)
  },
)

test(
  "PG-052-T010 owner projection and independent nested denial",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const first = await f.child(f.p, "pg052-first", { order: -1 })
    await f.child(f.p, "pg052-hidden", { visible: false })
    for (const [clientId, note, createdAt] of [
      [f.owner.user.id, "Owner review only", new Date("2025-02-01")],
      [
        f.foreign.user.id,
        "Synthetic former-client private note",
        new Date("2025-02-02"),
      ],
    ] as const) {
      await f.prisma.projectDeliverableClientReview.create({
        data: {
          clientId,
          milestoneId: f.a.milestone.id,
          workflowFileId: f.a.file.id,
          status: "REVISION_REQUESTED",
          note,
          createdAt,
        },
      })
    }
    const response = await f.call(`/projects/${f.p.id}`)
    assert.equal(response.status, 200)
    const dto = (await response.json()) as {
      deliverables: {
        id: string
        workflowFile: object
        clientReviews: { note: string }[]
      }[]
    }
    assert.deepEqual(
      dto.deliverables.map((item: { id: string }) => item.id),
      [first.milestone.id, f.a.milestone.id],
    )
    assert.deepEqual(Object.keys(dto.deliverables[0].workflowFile).sort(), [
      "createdAt",
      "id",
      "mimeType",
      "name",
      "size",
    ])
    assert.deepEqual(
      dto.deliverables[1].clientReviews.map((row) => row.note),
      ["Owner review only"],
    )
    assert.doesNotMatch(
      JSON.stringify(dto.deliverables),
      /Synthetic former-client private note/,
    )
    assert.equal(
      (await f.call(`/projects/${f.p.id}`, f.staff.token)).status,
      404,
    )
    const dept = await f.prisma.department.create({
      data: { name: "PG-052 synthetic delivery department" },
    })
    const employee = await f.prisma.employee.create({
      data: {
        employeeId: "PG052-STAFF",
        fullName: "PG-052 assigned employee",
        departmentId: dept.id,
        userId: f.staff.user.id,
      },
    })
    assert.ok(f.p.requestId)
    await f.prisma.serviceRequest.update({
      where: { id: f.p.requestId },
      data: { acceptedDepartmentId: dept.id },
    })
    await f.prisma.projectStaff.create({
      data: {
        projectId: f.p.id,
        employeeId: employee.id,
        approvedById: f.admin.user.id,
      },
    })
    const staffProject = await f.call(`/projects/${f.p.id}`, f.staff.token)
    assert.equal(staffProject.status, 200)
    assert.deepEqual(
      ((await staffProject.json()) as { deliverables: unknown[] }).deliverables,
      [],
    )
    const before = await f.protectedState()
    for (const actor of [f.foreign, f.staff, f.admin, f.root]) {
      assert.equal((await f.call(f.a.path + "/file", actor.token)).status, 404)
      assert.equal(
        (await f.call(f.a.path + "/review", actor.token, approve)).status,
        404,
      )
    }
    assert.deepEqual(await f.protectedState(), before)
    await f.prisma.projectStaff.deleteMany({
      where: { projectId: f.p.id, employeeId: employee.id },
    })
    assert.equal(
      (await f.call(`/projects/${f.p.id}`, f.staff.token)).status,
      404,
    )
    await f.prisma.department.update({
      where: { id: dept.id },
      data: { headId: f.staff.user.id },
    })
    const headProject = await f.call(`/projects/${f.p.id}`, f.staff.token)
    assert.equal(headProject.status, 200)
    assert.deepEqual(
      ((await headProject.json()) as { deliverables: unknown[] }).deliverables,
      [],
    )
    assert.equal((await f.call(f.a.path + "/file", f.staff.token)).status, 404)
    assert.equal(
      (await f.call(f.a.path + "/review", f.staff.token, approve)).status,
      404,
    )
    await f.prisma.department.update({
      where: { id: dept.id },
      data: { headId: null },
    })
    assert.equal(
      (await f.call(`/projects/${f.p.id}`, f.staff.token)).status,
      404,
    )
  },
)

test(
  "PG-052-T011 current visibility and cancelled review gate",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const hidden = await f.child(f.p, "pg052-hidden", { visible: false })
    const unpublished = await Promise.all(
      (["NOT_SUBMITTED", "IN_REVIEW", "REJECTED", "APPROVED"] as const).map(
        async (status) => {
          const row = await f.child(f.p, `pg052-unpublished-${status}`)
          await f.prisma.projectMilestone.update({
            where: { id: row.milestone.id },
            data: { deliveryStatus: status },
          })
          return row
        },
      ),
    )
    const missing = await f.child(f.p, "pg052-missing")
    await f.prisma.projectMilestone.update({
      where: { id: missing.milestone.id },
      data: { workflowFileId: null },
    })
    let before = await f.protectedState()
    for (const row of [hidden, ...unpublished, missing]) {
      assert.equal((await f.call(row.path + "/file")).status, 404)
      assert.equal(
        (await f.call(row.path + "/review", f.owner.token, approve)).status,
        404,
      )
    }
    assert.deepEqual(await f.protectedState(), before)
    const standalone = await f.prisma.project.create({
      data: {
        name: "PG-052 standalone",
        clientId: f.owner.user.id,
        status: "PLANNED",
      },
    })
    assert.equal((await f.call(`/projects/${standalone.id}`)).status, 404)
    await f.prisma.project.update({
      where: { id: f.p.id },
      data: { status: "PLANNED", startDate: null },
    })
    assert.equal((await f.call(`/projects/${f.p.id}`)).status, 404)
    assert.equal((await f.call(f.a.path + "/file")).status, 404)
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      404,
    )
    for (const status of [
      "PLANNED",
      "IN_PROGRESS",
      "ON_HOLD",
      "COMPLETED",
    ] as const) {
      await f.prisma.project.update({
        where: { id: f.p.id },
        data: { status, startDate: f.p.startDate },
      })
      const fresh = await f.child(f.p, `pg052-${status.toLowerCase()}`)
      assert.equal((await f.call(`/projects/${f.p.id}`)).status, 200)
      assert.equal((await f.call(fresh.path + "/file")).status, 200)
      assert.equal(
        (await f.call(fresh.path + "/review", f.owner.token, approve)).status,
        200,
      )
    }
    await f.prisma.project.update({
      where: { id: f.p.id },
      data: { status: "CANCELLED" },
    })
    before = await f.protectedState()
    assert.equal((await f.call(f.a.path + "/file")).status, 200)
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      409,
    )
    assert.deepEqual(await f.protectedState(), before)
  },
)

test(
  "PG-052-T012 route and revision validation boundaries",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    for (const id of ["x".repeat(81), "a.b", "a%2Fb"]) {
      const path = `/projects/${f.p.id}/deliverables/${id}`
      assert.equal((await f.call(path + "/file")).status, 400)
      assert.equal(
        (await f.call(path + "/review", f.owner.token, approve)).status,
        400,
      )
    }
    const before = await f.protectedState()
    for (const body of [
      [],
      null,
      { decision: "UNKNOWN" },
      { decision: "REVISION_REQUESTED", note: 5 },
      { decision: "REVISION_REQUESTED", note: " 🙂 " },
      { decision: "REVISION_REQUESTED", note: "x".repeat(2001) },
    ]) {
      assert.equal(
        (await f.call(f.a.path + "/review", f.owner.token, body)).status,
        400,
      )
    }
    assert.deepEqual(await f.protectedState(), before)
    for (const id of ["x", "x".repeat(80)]) {
      const row = await f.child(f.p, id)
      assert.equal((await f.call(row.path + "/file")).status, 200)
    }
    assert.equal(
      (await f.call(`/projects/${f.p.id}/deliverables/unknown/file`)).status,
      404,
    )
    assert.equal(
      (await f.call(`/projects/${f.p.id}/deliverables/x/y/file`)).status,
      404,
    )
    const minimum = await f.child(f.p, "pg052-minimum")
    const optional = await f.child(f.p, "pg052-note-optional")
    assert.equal(
      (
        await f.call(minimum.path + "/review", f.owner.token, {
          decision: "REVISION_REQUESTED",
          note: " 🙂x ",
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await f.call(optional.path + "/review", f.owner.token, {
          decision: "APPROVED",
          note: 7,
        })
      ).status,
      200,
    )
    const optionalRow =
      await f.prisma.projectDeliverableClientReview.findFirstOrThrow({
        where: { milestoneId: optional.milestone.id },
      })
    assert.equal(optionalRow.note, null)
    assert.equal(
      (
        await f.call(f.a.path + "/review", f.owner.token, {
          decision: "REVISION_REQUESTED",
          note: "x".repeat(2000),
          clientId: f.foreign.user.id,
        })
      ).status,
      200,
    )
    const review =
      await f.prisma.projectDeliverableClientReview.findFirstOrThrow({
        where: { milestoneId: f.a.milestone.id },
      })
    assert.equal(review.note, "x".repeat(2000))
    assert.equal(review.clientId, f.owner.user.id)
  },
)

function blankPdf() {
  let pdf = "%PDF-1.4\n"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>",
  ]
  const offsets = objects.map((value, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${value}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets)
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`
  return Buffer.from(
    pdf + `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  )
}

test(
  "PG-052-T013 exact file representations and headers",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const rows = [
      [
        "pdf",
        "proof.pdf",
        "application/pdf",
        blankPdf(),
        "inline",
        "proof.pdf",
      ],
      [
        "png",
        "proof.png",
        "image/png",
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWNwCEhwCEhggFAAGc4DwYjnMVkAAAAASUVORK5CYII=",
          "base64",
        ),
        "inline",
        "proof.png",
      ],
      [
        "jpeg",
        "proof.jpg",
        "image/jpeg",
        Buffer.from(
          "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ2AaK//2Q==",
          "base64",
        ),
        "inline",
        "proof.jpg",
      ],
      [
        "text",
        "résumé (1)'.txt",
        "text/plain",
        Buffer.from("PG-052 known file\n"),
        "attachment",
        "r%C3%A9sum%C3%A9%20%281%29%27.txt",
      ],
      [
        "zip",
        "proof.zip",
        "application/zip",
        Buffer.from("504b0506000000000000000000000000000000000000", "hex"),
        "attachment",
        "proof.zip",
      ],
    ] as const
    const failures: Error[] = []
    for (const [id, name, mimeType, bytes, mode, encoded] of rows) {
      try {
        const fixtureFile = await f.child(f.p, `pg052-${id}`, {
          name,
          mimeType,
          bytes,
        })
        const before = await f.protectedState()
        const response = await f.call(fixtureFile.path + "/file")
        assert.equal(response.status, 200)
        assert.equal(
          response.headers.get("content-length"),
          String(bytes.length),
        )
        assert.equal(
          response.headers.get("content-type"),
          mimeType === "text/plain" ? "text/plain; charset=utf-8" : mimeType,
        )
        assert.equal(
          response.headers.get("content-disposition"),
          `${mode}; filename="download"; filename*=UTF-8''${encoded}`,
        )
        assert.equal(response.headers.get("x-content-type-options"), "nosniff")
        assert.equal(
          response.headers.get("content-security-policy"),
          "sandbox; default-src 'none'",
        )
        const delivered = Buffer.from(await response.arrayBuffer())
        assert.deepEqual(delivered, bytes)
        assert.equal(digest(delivered), digest(bytes))
        const stored = await f.prisma.workflowFile.findUniqueOrThrow({
          where: { id: fixtureFile.file.id },
        })
        assert.equal(stored.size, bytes.length)
        assert.equal(stored.sha256, digest(bytes))
        assert.deepEqual(await f.protectedState(), before)
      } catch (error) {
        failures.push(
          new Error(`${mimeType} representation failed`, { cause: error }),
        )
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Independent representations failed")
  },
)

test(
  "PG-052-T014 persisted review on each independently selected file",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const before = await f.protectedState()
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      200,
    )
    const second = await f.child(f.p, "pg052-f2", {
      bytes: Buffer.from("PG-052 owner A v2\n"),
    })
    await f.prisma.projectMilestone.update({
      where: { id: second.milestone.id },
      data: { workflowFileId: null },
    })
    await f.prisma.projectMilestone.update({
      where: { id: f.a.milestone.id },
      data: { workflowFileId: second.file.id },
    })
    const response = await f.call(f.a.path + "/review", f.owner.token, {
      decision: "REVISION_REQUESTED",
      note: "  Adjust layout  ",
    })
    assert.equal(response.status, 200)
    for (const [file, status, note] of [
      [f.a.file, "APPROVED", null],
      [second.file, "REVISION_REQUESTED", "Adjust layout"],
    ] as const) {
      const row =
        await f.prisma.projectDeliverableClientReview.findUniqueOrThrow({
          where: {
            workflowFileId_clientId: {
              workflowFileId: file.id,
              clientId: f.owner.user.id,
            },
          },
        })
      assert.equal(row.milestoneId, f.a.milestone.id)
      assert.equal(row.status, status)
      assert.equal(row.note, note)
    }
    const p = await f.prisma.project.findUniqueOrThrow({
      where: { id: f.p.id },
    })
    assert.ok(p.updatedAt > f.p.updatedAt)
    assert.equal(p.status, f.p.status)
    const audits = await f.prisma.projectManagementLog.findMany({
      where: { projectId: f.p.id, outcome: "SUCCESS" },
      orderBy: { createdAt: "asc" },
    })
    assert.equal(audits.length, 2)
    for (const audit of audits) {
      assert.equal(audit.event, "DELIVERABLE_CLIENT_REVIEWED")
      assert.equal(audit.actorId, f.owner.user.id)
      assert.equal(audit.targetId, f.a.milestone.id)
      assert.doesNotMatch(JSON.stringify(audit.changes), /Adjust layout/)
    }
    assert.deepEqual(
      (await f.protectedState()).files.filter(
        (row) => row.id !== second.file.id,
      ),
      before.files,
    )
  },
)

test(
  "PG-052-T015 repeated and rejected reviews preserve state",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const hidden = await f.child(f.p, "pg052-rejected-hidden", {
      visible: false,
    })
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      200,
    )
    const before = await f.protectedState()
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      409,
    )
    assert.equal(
      (
        await f.call(f.a.path + "/review", f.owner.token, {
          decision: "REVISION_REQUESTED",
          note: "Change",
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await f.call(f.a.path + "/review", f.owner.token, {
          decision: "REVISION_REQUESTED",
          note: "x",
        })
      ).status,
      400,
    )
    assert.deepEqual(await f.protectedState(), before)
    assert.equal(
      (await f.call(hidden.path + "/review", f.owner.token, approve)).status,
      404,
    )
    assert.deepEqual(await f.protectedState(), before)
    await f.prisma.project.update({
      where: { id: f.p.id },
      data: { status: "CANCELLED" },
    })
    const cancelled = await f.protectedState()
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      409,
    )
    assert.deepEqual(await f.protectedState(), cancelled)
  },
)

test(
  "PG-052-T016 late actual audit insert rolls back review",
  { timeout: 120_000 },
  async (t) => {
    const connect = PrismaPg.prototype.connect
    let armed = false
    let observed = false
    t.after(() => {
      PrismaPg.prototype.connect = connect
    })
    PrismaPg.prototype.connect = async function () {
      const adapter = await connect.call(this)
      const start = adapter.startTransaction.bind(adapter)
      adapter.startTransaction = async (...args) => {
        const tx = await start(...args)
        const raw = tx.queryRaw.bind(tx)
        tx.queryRaw = async (query) => {
          const result = await raw(query)
          if (
            armed &&
            /INSERT INTO .*"ProjectManagementLog"/i.test(query.sql)
          ) {
            armed = false
            observed = true
            throw new Error("PG-052 injected after successful audit insert")
          }
          return result
        }
        return tx
      }
      return adapter
    }
    const f = await fixture(t)
    const before = await f.protectedState()
    armed = true
    const failed = await f.call(f.a.path + "/review", f.owner.token, approve)
    assert.equal(failed.status, 500)
    assert.equal(observed, true)
    const { audits, ...domain } = await f.protectedState()
    const { audits: originalAudits, ...originalDomain } = before
    assert.deepEqual(domain, originalDomain)
    assert.deepEqual(
      audits.filter((row) => row.outcome === "SUCCESS"),
      originalAudits,
    )
    assert.equal(audits.length, 1)
    assert.equal(audits[0].event, "API_FAILURE")
    assert.equal(audits[0].actorId, f.owner.user.id)
    assert.equal(audits[0].status, 500)
    assert.equal(
      (await f.call(f.a.path + "/review", f.owner.token, approve)).status,
      200,
    )
    const after = await f.protectedState()
    assert.equal(after.reviews.length, before.reviews.length + 1)
    assert.equal(
      after.audits.filter((row) => row.outcome === "SUCCESS").length,
      1,
    )
    assert.deepEqual(after.files, before.files)
  },
)
