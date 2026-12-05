import assert from "node:assert/strict"
import type {
  PrismaClient,
  ProjectStatus,
} from "../../src/generated/prisma/client.js"
import { account } from "./pg036-payroll-documents.js"
import { protectedState } from "./pg048-department-workspaces.js"

export { account, protectedState }
export const endpoint = "/api/project-management/overview"
export const departments = {
  a: "pg049-design",
  b: "pg049-marketing",
  c: "pg049-empty",
}
export const clock = new Date("2026-01-01T00:30:00Z")
export const expectedTotals = {
  totalProjects: 8,
  planned: 1,
  inProgress: 2,
  onHold: 1,
  completed: 2,
  cancelled: 2,
  workspaceGroups: 3,
  departmentsWithProjects: 2,
  projectsWithoutDepartment: 2,
  projectsWithTasks: 4,
  projectsWithoutTasks: 4,
  totalTasks: 8,
  completedTasks: 3,
  activeProjects: 4,
  activeProjectsWithoutLead: 3,
  activeProjectsWithoutTeam: 1,
  activeAssignments: 4,
}
export const statuses = [
  "PLANNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
] as const
export const recentOrder = ["p8", "p7", "p6", "p5", "p4", "p3", "p2", "p1"]
export function plan(done: number, count: number) {
  return {
    phases: [
      {
        id: "phase",
        title: "Synthetic phase",
        tasks: Array.from({ length: count }, (_, i) => ({
          id: "task-" + i,
          title: "Synthetic task " + i,
          role: "Designer",
          status: i < done ? "DONE" : "NOT_STARTED",
        })),
      },
    ],
  }
}
export async function fixture(db: PrismaClient, populate = true) {
  const root = await account(db, "pg049-root", "SUPERADMIN")
  const admin = await account(db, "pg049-admin", "ADMIN")
  const head = await account(db, "pg049-head", "STAFF")
  const staff = await account(db, "pg049-staff", "STAFF")
  const ordinary = await account(db, "pg049-ordinary", "STAFF")
  const client = await account(db, "pg049-client", "USER")
  for (const [id, name, headId] of [
    [departments.a, "Design", head.user.id],
    [departments.b, "Marketing", null],
    [departments.c, "Empty", null],
  ] as const)
    await db.department.create({ data: { id, name, headId } })
  await db.user.update({
    where: { id: head.user.id },
    data: { departmentId: departments.a },
  })
  for (const [id, fullName, departmentId, userId] of [
    ["e1", "Ascetic Ada", departments.a, head.user.id],
    ["e2", "Beth", departments.b, staff.user.id],
    ["e3", "Cory", null, null],
  ] as const)
    await db.employee.create({
      data: {
        id,
        fullName,
        departmentId,
        userId,
        employeeId: "PG049-" + id,
        contactNumber: "00005550100",
        email: id + "@private-pg049.example.test",
      },
    })
  const service = await db.service.create({
    data: { name: "PG049 Synthetic service", description: "Test only" },
  })
  const add = async (
    id: string,
    department: string | null | undefined,
    status: ProjectStatus,
    workPlan = plan(0, 0),
    workspaceGroupId?: string,
    updatedAt = clock,
  ) => {
    const request =
      department === undefined
        ? undefined
        : await db.serviceRequest.create({
            data: {
              id: "req-" + id,
              title: "Synthetic " + id,
              clientId: client.user.id,
              serviceId: service.id,
              acceptedDepartmentId: department,
              workflow: { create: { state: "ACTIVE_PROJECT" } },
            },
          })
    return db.project.create({
      data: {
        id,
        clientId: client.user.id,
        name: "Synthetic " + id,
        description: "PG049 private project description",
        status,
        workPlan,
        workspaceGroupId,
        updatedAt,
        requestId: request?.id,
      },
    })
  }
  const assign = (projectId: string, employeeId: string, isTeamLead = false) =>
    db.projectStaff.create({
      data: { projectId, employeeId, isTeamLead, approvedById: head.user.id },
    })
  const populateProjects = async () => {
    for (const id of ["g1", "g2", "unused"])
      await db.projectWorkspaceGroup.create({
        data: {
          id,
          name: "Synthetic " + id,
          clientId: client.user.id,
          createdById: head.user.id,
          structure: "MULTI_WORKSTREAM",
        },
      })
    const rows = [
      ["p1", departments.a, "PLANNED", 1, 2, "g1"],
      ["p2", departments.a, "IN_PROGRESS", 0, 0, "g1"],
      ["p3", departments.b, "IN_PROGRESS", 0, 1, "g1"],
      ["p4", departments.b, "ON_HOLD", 0, 0, undefined],
      ["p5", departments.a, "COMPLETED", 1, 3, undefined],
      ["p6", departments.b, "COMPLETED", 1, 2, "g2"],
      ["p7", null, "CANCELLED", 0, 0, undefined],
      ["p8", undefined, "CANCELLED", 0, 0, undefined],
    ] as const
    for (const [
      i,
      [id, department, status, done, count, group],
    ] of rows.entries())
      await add(
        id,
        department,
        status,
        plan(done, count),
        group,
        new Date(clock.getTime() + i * 86400000),
      )
    for (const [p, e, lead] of [
      ["p1", "e1", true],
      ["p2", "e1", false],
      ["p2", "e2", false],
      ["p3", "e3", false],
      ["p5", "e2", true],
      ["p7", "e3", true],
    ] as const)
      await assign(p, e, lead)
  }
  if (populate) await populateProjects()
  return {
    root,
    admin,
    head,
    staff,
    ordinary,
    client,
    add,
    assign,
    populateProjects,
  }
}

export type Overview = {
  totals: typeof expectedTotals
  statusDistribution: { status: string; count: number }[]
  departments: {
    departmentId: string | null
    departmentName: string
    projectCount: number
    planned: number
    inProgress: number
    onHold: number
    completed: number
    cancelled: number
    projectsWithTasks: number
    projectsWithoutTasks: number
    totalTasks: number
    completedTasks: number
  }[]
  topStaffAssignments: {
    employeeId: string
    fullName: string
    departmentName: string | null
    activeProjects: number
    leadProjects: number
  }[]
  recentlyUpdatedProjects: {
    id: string
    identity: string
    name: string
    status: string
    departmentId: string | null
    departmentName: string
    updatedAt: string
  }[]
}
export async function overview(response: Response): Promise<Overview> {
  assert.equal(response.status, 200)
  return (await response.json()) as Overview
}
