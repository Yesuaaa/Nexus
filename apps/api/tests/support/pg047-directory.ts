import { account } from "./pg036-payroll-documents.js"
import type {
  PrismaClient,
  ProjectStatus,
} from "../../src/generated/prisma/client.js"

export const directory = "/api/departments/project-management-directory"
export const dept = { a: "pg047-design", b: "pg047-marketing", c: "pg047-ops" }
export const expected = [
  { id: dept.a, name: "Design", memberCount: 3, projectCount: 4 },
  { id: dept.b, name: "Marketing", memberCount: 1, projectCount: 2 },
  { id: dept.c, name: "Ops", memberCount: 0, projectCount: 0 },
]
export async function fixture(prisma: PrismaClient) {
  const root = await account(prisma, "pg047-root", "SUPERADMIN")
  const admin = await account(prisma, "pg047-admin", "ADMIN")
  const staff = await account(prisma, "pg047-staff", "STAFF")
  const head = await account(prisma, "pg047-head", "STAFF")
  const client = await account(prisma, "pg047-client", "USER")
  for (const row of expected)
    await prisma.department.create({
      data: {
        id: row.id,
        name: row.name,
        code: row.name.slice(0, 3).toUpperCase(),
        ...(row.id === dept.a && {
          headId: head.user.id,
          description: "Synthetic Design department",
        }),
      },
    })
  for (const row of [
    {
      id: "pg047-head-emp",
      employeeId: "PG047-H",
      fullName: "Synthetic Head",
      userId: head.user.id,
      departmentId: dept.a,
    },
    {
      id: "pg047-tie-a",
      employeeId: "PG047-A",
      fullName: "Twin Member",
      userId: staff.user.id,
      departmentId: dept.a,
      position: "Department Head",
    },
    {
      id: "pg047-tie-z",
      employeeId: "PG047-Z",
      fullName: "Twin Member",
      departmentId: dept.a,
    },
    {
      id: "pg047-foreign",
      employeeId: "PG047-F",
      fullName: "Private Foreign Marker",
      departmentId: dept.b,
    },
  ])
    await prisma.employee.create({
      data: {
        ...row,
        contactNumber: "+63 900 012 3456",
        email: row.id + "@private-pg047.test",
      },
    })
  const service = await prisma.service.create({
    data: { name: "Synthetic directory service", description: "Fixture only" },
  })
  const group = await prisma.projectWorkspaceGroup.create({
    data: {
      name: "Synthetic shared group",
      clientId: client.user.id,
      createdById: head.user.id,
      structure: "MULTI_WORKSTREAM",
    },
  })
  const statuses: [string | null, ProjectStatus][] = [
    [dept.a, "IN_PROGRESS"],
    [dept.a, "COMPLETED"],
    [dept.a, "CANCELLED"],
    [dept.a, "ON_HOLD"],
    [dept.b, "PLANNED"],
    [dept.b, "IN_PROGRESS"],
    [null, "ON_HOLD"],
  ]
  const requests = []
  for (const [index, [department, status]] of statuses.entries()) {
    const request = await prisma.serviceRequest.create({
      data: {
        id: "pg047-request-" + index,
        title: "Synthetic request " + index,
        clientId: client.user.id,
        serviceId: service.id,
        acceptedDepartmentId: department,
        workflow: { create: { state: "ACTIVE_PROJECT" } },
      },
    })
    requests.push(request)
    await prisma.project.create({
      data: {
        id: "pg047-project-" + index,
        name: "Synthetic Project " + index,
        clientId: client.user.id,
        requestId: request.id,
        status,
        workspaceGroupId: index === 0 || index === 4 ? group.id : undefined,
      },
    })
  }
  await prisma.serviceRequest.create({
    data: {
      clientId: client.user.id,
      serviceId: service.id,
      title: "Synthetic request without project",
      acceptedDepartmentId: dept.a,
    },
  })
  return { root, admin, staff, head, client, requests }
}
export async function domain(prisma: PrismaClient) {
  const orderBy = { id: "asc" } as const
  return {
    departments: await prisma.department.findMany({ orderBy }),
    employees: await prisma.employee.findMany({ orderBy }),
    users: await prisma.user.findMany({
      orderBy,
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        accountDeletedAt: true,
        departmentId: true,
        teamId: true,
        updatedAt: true,
      },
    }),
    requests: await prisma.serviceRequest.findMany({ orderBy }),
    projects: await prisma.project.findMany({ orderBy }),
    groups: await prisma.projectWorkspaceGroup.findMany({ orderBy }),
    staff: await prisma.projectStaff.findMany(),
    history: await prisma.projectManagementLog.findMany({ orderBy }),
  }
}
