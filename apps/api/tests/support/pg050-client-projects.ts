import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import type { TestContext } from "node:test"
import type {
  PrismaClient,
  ProjectStatus,
} from "../../src/generated/prisma/client.js"
import { createApp } from "../../src/app.js"
import {
  account,
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"
import { startPgliteDatabase, listen, closeServer } from "./pglite-app.js"

export const endpoint = "/api/projects"
export const ownerOrder = ["p6", "p5", "p4", "p3", "p2", "p1"]
export const epoch = new Date("2026-03-01T00:00:00Z")

export async function embedded(t: TestContext) {
  requirePg036Embedded()
  const fixture = await startPgliteDatabase(t)
  await verifyPg036Embedded(fixture.prisma)
  return fixture
}

export async function api(t: TestContext) {
  const fixture = await embedded(t)
  const { server, origin } = await listen(createApp())
  fixture.beforeShutdown(() => closeServer(server))
  return { ...fixture, origin }
}

export function get(origin: string, token?: string, path = endpoint) {
  return fetch(origin + path, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  })
}

export async function json<T>(response: Response, status: number): Promise<T> {
  const body: unknown = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body as T
}

export type Row = {
  id: string
  name: string
  description: string | null
  startDate: string | null
  updatedAt: string
  status: string
  request: {
    id: string
    referenceNumber: string
    service: { name: string }
  } | null
  completedTasks: number
  taskCount: number
  deliverableCount: number
  memberCount: number
  memberInitials: string[]
}

export async function population(db: PrismaClient) {
  const a = await account(db, "pg050-a", "USER")
  const b = await account(db, "pg050-b", "USER")
  const empty = await account(db, "pg050-empty", "USER")
  const staff = await account(db, "pg050-staff", "STAFF")
  const head = await account(db, "pg050-head", "STAFF")
  const member = await account(db, "pg050-member", "STAFF")
  const outsider = await account(db, "pg050-outsider", "STAFF")
  const otherHead = await account(db, "pg050-other-head", "STAFF")
  const ordinary = await account(db, "pg050-ordinary", "STAFF")
  const admin = await account(db, "pg050-admin", "ADMIN")
  const root = await account(db, "pg050-root", "SUPERADMIN")
  for (const [id, headId] of [
    ["pg050-d", head.user.id],
    ["pg050-d2", otherHead.user.id],
  ]) {
    await db.department.create({ data: { id, name: id, headId } })
  }
  await db.user.update({
    where: { id: head.user.id },
    data: { departmentId: "pg050-d" },
  })
  await db.user.update({
    where: { id: otherHead.user.id },
    data: { departmentId: "pg050-d2" },
  })
  for (const [id, userId, departmentId] of [
    ["pg050-s", staff.user.id, "pg050-d"],
    ["pg050-m", member.user.id, "pg050-d"],
    ["pg050-x", outsider.user.id, "pg050-d2"],
  ]) {
    await db.employee.create({
      data: {
        id,
        userId,
        departmentId,
        employeeId: id,
        fullName: "Private employee " + id,
      },
    })
  }
  const service = await db.service.create({
    data: { name: "PG050 Web Service", description: "Synthetic" },
  })
  for (const [id, clientId] of [
    ["r2", a.user.id],
    ["r6", b.user.id],
    ["r7", a.user.id],
    ["r9", a.user.id],
    ["r10", a.user.id],
  ]) {
    await db.serviceRequest.create({
      data: {
        id,
        clientId,
        serviceId: service.id,
        referenceNumber: "PG050-" + id,
        title: "Synthetic booking " + id,
        status: "ACTIVATED",
        acceptedDepartmentId: "pg050-d",
        workflow: { create: { state: "ACTIVE_PROJECT" } },
      },
    })
  }
  await db.projectWorkspaceGroup.create({
    data: {
      id: "g1",
      name: "Synthetic group",
      clientId: a.user.id,
      createdById: head.user.id,
      structure: "MULTI_WORKSTREAM",
    },
  })
  const projects = [
    ["p1", "IN_PROGRESS", null],
    ["p2", "IN_PROGRESS", "r2"],
    ["p3", "ON_HOLD", null],
    ["p4", "COMPLETED", null],
    ["p5", "CANCELLED", null],
    ["p6", "PLANNED", "r6"],
    ["p7", "IN_PROGRESS", "r7"],
    ["p8", "PLANNED", null],
    ["p9", "IN_PROGRESS", "r9"],
  ] as const satisfies readonly (readonly [
    string,
    ProjectStatus,
    string | null,
  ])[]
  for (const [index, [id, status, requestId]] of projects.entries()) {
    await db.project.create({
      data: {
        id,
        name:
          id === "p9" ? "Foreign confidential p9" : "Synthetic project " + id,
        description: "Owner description " + id,
        status,
        requestId,
        clientId: id === "p9" ? b.user.id : a.user.id,
        startDate: requestId && id !== "p7" ? epoch : null,
        updatedAt: new Date(epoch.getTime() + (index + 1) * 3_600_000),
        workspaceGroupId: id === "p1" || id === "p2" ? "g1" : null,
      },
    })
  }
  for (const employeeId of ["pg050-s", "pg050-x"]) {
    await db.projectStaff.create({
      data: { projectId: "p6", employeeId, approvedById: head.user.id },
    })
  }
  return {
    a,
    b,
    empty,
    staff,
    head,
    member,
    outsider,
    otherHead,
    ordinary,
    admin,
    root,
  }
}

export async function counts(
  db: PrismaClient,
  actors: Awaited<ReturnType<typeof population>>,
) {
  await db.project.update({
    where: { id: "p2" },
    data: {
      updatedAt: new Date("2026-03-01T02:00:00Z"),
      workPlan: {
        phases: [
          {
            tasks: [
              { status: "DONE" },
              { status: "DONE" },
              { status: "done" },
              {},
              null,
              [],
              9,
            ],
          },
          null,
          { tasks: 1 },
        ],
      },
    },
  })
  for (const [id, fullName] of [
    ["a01", "Álvaro Núñez"],
    ["a02", "Delta"],
    ["a03", "Echo Fern"],
    ["z01", "  Zoë   Kim  "],
    ["x01", "Private inactive"],
    ["x02", "Private deleted"],
    ["x03", "Private nonstaff"],
    ["x04", "Private unlinked"],
    ["x05", "Private off"],
  ]) {
    const actor =
      id === "x04"
        ? null
        : await account(db, "pg050-" + id, id === "x03" ? "USER" : "STAFF")
    if (actor && (id === "x01" || id === "x02")) {
      await db.user.update({
        where: { id: actor.user.id },
        data: id === "x01" ? { isActive: false } : { accountDeletedAt: epoch },
      })
    }
    await db.employee.create({
      data: {
        id,
        employeeId: id,
        fullName,
        userId: actor?.user.id,
        email: id + "@private.example.invalid",
        contactNumber: "00005550100",
        status: id === "x05" ? "INACTIVE" : "ACTIVE",
      },
    })
    await db.projectStaff.create({
      data: {
        id,
        projectId: "p2",
        employeeId: id,
        approvedById: actors.head.user.id,
        isTeamLead: id === "z01",
      },
    })
  }
  const bytes = Buffer.from("abcde")
  for (const [id, deliveryStatus, visible] of [
    ["m1", "SENT_TO_CLIENT", true],
    ["m2", "SENT_TO_CLIENT", false],
    ["m3", "APPROVED", true],
    ["m4", "SENT_TO_CLIENT", null],
  ] as const) {
    const file =
      visible === null
        ? null
        : await db.workflowFile.create({
            data: {
              requestId: "r2",
              uploaderId: actors.head.user.id,
              uploadId: id,
              name: "PRIVATE-DOCUMENT-" + id,
              mimeType: "text/plain",
              size: bytes.length,
              sha256: createHash("sha256").update(bytes).digest("hex"),
              data: bytes,
              clientVisible: visible,
            },
          })
    await db.projectMilestone.create({
      data: {
        id,
        projectId: "p2",
        title: "PRIVATE-MILESTONE-" + id,
        deliveryStatus,
        workflowFileId: file?.id,
      },
    })
  }
}

export async function state(db: PrismaClient) {
  const orderBy = { id: "asc" } as const
  return {
    projects: await db.project.findMany({ orderBy }),
    requests: await db.serviceRequest.findMany({ orderBy }),
    groups: await db.projectWorkspaceGroup.findMany({ orderBy }),
    assignments: await db.projectStaff.findMany({ orderBy }),
    milestones: await db.projectMilestone.findMany({ orderBy }),
    files: await db.workflowFile.findMany({ orderBy }),
    notes: await db.projectNote.findMany({ orderBy }),
    noteRevisions: await db.projectNoteRevision.findMany({ orderBy }),
    projectAudit: await db.projectManagementLog.findMany({ orderBy }),
    workflowHistory: await db.workflowEvent.findMany({ orderBy }),
    serviceAudit: await db.serviceOperationLog.findMany({ orderBy }),
  }
}
