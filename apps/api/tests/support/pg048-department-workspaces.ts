import assert from "node:assert/strict"
import type {
  PrismaClient,
  ProjectStatus,
} from "../../src/generated/prisma/client.js"
import {
  account,
  requirePg036Embedded,
  verifyPg036Embedded,
} from "./pg036-payroll-documents.js"
import { domain } from "./pg047-directory.js"

export { account, requirePg036Embedded, verifyPg036Embedded }
export const metadata = "/api/departments/project-management-directory"
export const directory = "/api/project-workspace/directory"
export const dept = {
  a: "pg048-design",
  b: "pg048-marketing",
  c: "pg048-empty",
}
export const detail = (department: string, identity: string) =>
  "/api/project-workspace/admin/departments/" +
  encodeURIComponent(department) +
  "/workspaces/" +
  encodeURIComponent(identity)
export const directoryUrl = (department: string, query = "") =>
  directory +
  "?departmentId=" +
  encodeURIComponent(department) +
  (query ? "&" + query : "")
export const aRows = [
  "group:shared",
  "ungrouped-project:shared",
  "group:terminal",
]
export const baseTime = new Date("2026-01-15T00:00:00.000Z")

export async function fixture(prisma: PrismaClient) {
  const root = await account(prisma, "pg048-root", "SUPERADMIN")
  const admin = await account(prisma, "pg048-admin", "ADMIN")
  const head = await account(prisma, "pg048-head", "STAFF")
  const staff = await account(prisma, "pg048-staff", "STAFF")
  const client = await account(prisma, "pg048-client", "USER")
  const twin = await account(prisma, "pg048-twin", "USER")
  const foreignClient = await account(prisma, "pg048-foreign", "USER")
  await prisma.user.update({
    where: { id: twin.user.id },
    data: { fullName: client.user.fullName },
  })
  for (const [id, name] of [
    [dept.a, "Design"],
    [dept.b, "Marketing"],
    [dept.c, "Empty"],
  ]) {
    await prisma.department.create({
      data: { id, name, ...(id === dept.a ? { headId: head.user.id } : {}) },
    })
  }
  await prisma.user.updateMany({
    where: { id: { in: [head.user.id, staff.user.id] } },
    data: { departmentId: dept.a },
  })
  for (const [id, departmentId, fullName, userId] of [
    ["local-employee", dept.a, "Local Designer", staff.user.id],
    ["foreign-employee", dept.b, "Private Foreign Employee", undefined],
    ["head-employee", dept.a, "Design Head", head.user.id],
  ] as const) {
    await prisma.employee.create({
      data: {
        id,
        departmentId,
        fullName,
        userId,
        employeeId: id,
        position: "Designer",
        email: id + "@private.example.test",
        contactNumber: "000-555-0100",
      },
    })
  }
  const service = await prisma.service.create({
    data: { name: "Synthetic PG048 service", description: "Fixture only" },
  })
  for (const [id, name] of [
    ["shared", "Alpha"],
    ["terminal", "Zulu"],
    ["foreign-only", "Foreign group"],
  ]) {
    await prisma.projectWorkspaceGroup.create({
      data: {
        id,
        name,
        clientId: client.user.id,
        createdById: head.user.id,
        structure: "MULTI_WORKSTREAM",
      },
    })
  }
  async function project(input: {
    id: string
    name: string
    department: string | null
    status: ProjectStatus
    group?: string
    clientId?: string
    tasks?: number
    done?: number
    timestamp?: Date
  }) {
    const clientId = input.clientId ?? client.user.id
    const request = await prisma.serviceRequest.create({
      data: {
        id: "request-" + input.id,
        title: input.name,
        clientId,
        serviceId: service.id,
        acceptedDepartmentId: input.department,
        workflow: { create: { state: "ACTIVE_PROJECT" } },
      },
    })
    await prisma.project.create({
      data: {
        id: input.id,
        requestId: request.id,
        clientId,
        name: input.name,
        description: input.name + " synthetic description",
        status: input.status,
        workspaceGroupId: input.group,
        createdAt: baseTime,
        updatedAt: input.timestamp ?? baseTime,
        workPlan: {
          phases: [
            {
              id: "phase",
              title: "Synthetic phase",
              tasks: Array.from({ length: input.tasks ?? 0 }, (_, i) => ({
                id: "task-" + i,
                title: "Synthetic task " + i,
                role: "Designer",
                status: i < (input.done ?? 0) ? "DONE" : "NOT_STARTED",
                dueDate: ["2026-02-10", "2026-02-01", "2026-02-01", "invalid"][
                  i % 4
                ],
              })),
            },
          ],
        },
      },
    })
  }
  await project({
    id: "a1",
    name: "Primary Design",
    department: dept.a,
    status: "PLANNED",
    group: "shared",
    tasks: 2,
    done: 1,
  })
  await project({
    id: "a2",
    name: "Completed Design",
    department: dept.a,
    status: "COMPLETED",
    group: "shared",
    clientId: twin.user.id,
    tasks: 3,
    done: 1,
  })
  await project({
    id: "shared",
    name: "Omega",
    department: dept.a,
    status: "ON_HOLD",
  })
  await project({
    id: "a4",
    name: "Terminal Design",
    department: dept.a,
    status: "CANCELLED",
    group: "terminal",
  })
  await project({
    id: "b1",
    name: "B-only project",
    department: dept.b,
    status: "IN_PROGRESS",
    group: "shared",
    clientId: foreignClient.user.id,
    tasks: 5,
    done: 5,
  })
  for (const [projectId, employeeId, isTeamLead] of [
    ["a1", "local-employee", true],
    ["a1", "foreign-employee", false],
    ["a2", "local-employee", false],
    ["b1", "local-employee", false],
  ] as const) {
    await prisma.projectStaff.create({
      data: { projectId, employeeId, isTeamLead, approvedById: head.user.id },
    })
  }
  return { root, admin, head, staff, client, twin, foreignClient, project }
}

export async function protectedState(prisma: PrismaClient) {
  return {
    ...(await domain(prisma)),
    workflow: await prisma.workflowEvent.findMany({ orderBy: { id: "asc" } }),
  }
}

export type DirectoryResponse = {
  rows: {
    rowId: string
    name: string
    clientName: string | null
    departmentNames: string[]
    statuses: string[]
    projectCount: number
    progress: { completed: number; total: number } | null
  }[]
  page: number
  total: number
  totalPages: number
  pageSize: number
  hasWorkspaces: boolean
}
export type DetailResponse = {
  identity: string
  projectCount: number
  progress: { completed: number; total: number } | null
  unplannedProjectCount: number
  department: { head: { email: string } }
  projects: {
    id: string
    description: string
    client: { id: string }
    progress: { completed: number; total: number } | null
    tasks: { incomplete: number }
    taskDueDates: string[]
    team: { id: string; isTeamLead: boolean }[]
  }[]
  activity: { id: string; summary: string }[]
  clients: { id: string }[]
  teamMembers: { id: string }[]
}

export async function json<T>(response: Response) {
  assert.equal(response.status, 200, response.url)
  return (await response.json()) as T
}
