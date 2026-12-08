import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

export async function seedPg053(prisma: PrismaClient, prefix = "pg053") {
  const sessions = new Map<string, string>()
  const refreshTokens = new Map<string, string>()

  async function actor(
    id: string,
    role: "STAFF" | "USER" | "ADMIN" | "SUPERADMIN",
  ) {
    const user = await prisma.user.create({
      data: {
        id,
        email: `${id}@example.com`,
        fullName: id,
        passwordHash: "test-only-hash",
        role,
      },
    })
    const session = await issueSession(user)
    sessions.set(id, session.token)
    refreshTokens.set(id, session.refreshToken)
    return user
  }

  const headA = await actor(`${prefix}-head-a`, "STAFF")
  const headB = await actor(`${prefix}-head-b`, "STAFF")
  const client = await actor(`${prefix}-client`, "USER")
  const admin = await actor(`${prefix}-admin`, "ADMIN")
  const superadmin = await actor(`${prefix}-superadmin`, "SUPERADMIN")

  const departmentA = await prisma.department.create({
    data: {
      id: `${prefix}-department-a`,
      name: `${prefix} Department A`,
      headId: headA.id,
    },
  })
  const departmentB = await prisma.department.create({
    data: {
      id: `${prefix}-department-b`,
      name: `${prefix} Department B`,
      headId: headB.id,
    },
  })
  await prisma.user.updateMany({
    where: { id: { in: [headA.id, headB.id] } },
    data: { departmentId: departmentA.id },
  })
  await prisma.user.update({
    where: { id: headB.id },
    data: { departmentId: departmentB.id },
  })

  const staffA = await actor(`${prefix}-staff-a`, "STAFF")
  const staffB = await actor(`${prefix}-staff-b`, "STAFF")
  await prisma.user.update({
    where: { id: staffA.id },
    data: { departmentId: departmentA.id },
  })
  await prisma.user.update({
    where: { id: staffB.id },
    data: { departmentId: departmentB.id },
  })
  const employeeA = await prisma.employee.create({
    data: {
      employeeId: `${prefix}-emp-a`,
      fullName: staffA.fullName!,
      userId: staffA.id,
      departmentId: departmentA.id,
    },
  })
  const employeeB = await prisma.employee.create({
    data: {
      employeeId: `${prefix}-emp-b`,
      fullName: staffB.fullName!,
      userId: staffB.id,
      departmentId: departmentB.id,
    },
  })

  const serviceA = await prisma.service.create({
    data: {
      name: `${prefix} Service A`,
      description: "Project workspace directory fixture.",
      departments: { connect: { id: departmentA.id } },
    },
  })
  const serviceB = await prisma.service.create({
    data: {
      name: `${prefix} Service B`,
      description: "Project workspace directory fixture.",
      departments: { connect: { id: departmentB.id } },
    },
  })

  async function project(
    id: string,
    departmentId: string,
    serviceId: string,
    status: "PLANNED" | "IN_PROGRESS",
  ) {
    const request = await prisma.serviceRequest.create({
      data: {
        id: `${id}-request`,
        clientId: client.id,
        serviceId,
        title: `${id} request`,
        referenceNumber: `${id}-reference`,
        acceptedDepartmentId: departmentId,
        workflow: { create: {} },
      },
    })
    return prisma.project.create({
      data: {
        id,
        clientId: client.id,
        requestId: request.id,
        name: `${id} workspace`,
        status,
      },
    })
  }

  const assignedA = await project(
    `${prefix}-project-a-assigned`,
    departmentA.id,
    serviceA.id,
    "IN_PROGRESS",
  )
  await project(
    `${prefix}-project-a-unassigned`,
    departmentA.id,
    serviceA.id,
    "PLANNED",
  )
  const assignedB = await project(
    `${prefix}-project-b-assigned`,
    departmentB.id,
    serviceB.id,
    "IN_PROGRESS",
  )
  await prisma.projectStaff.createMany({
    data: [
      {
        projectId: assignedA.id,
        employeeId: employeeA.id,
        approvedById: headA.id,
      },
      {
        projectId: assignedB.id,
        employeeId: employeeB.id,
        approvedById: headB.id,
      },
    ],
  })

  return {
    sessions,
    refreshTokens,
    project,
    headA,
    headB,
    staffA,
    client,
    admin,
    superadmin,
    assignedA,
    assignedB,
    departmentA,
    departmentB,
    serviceA,
  }
}

export async function approveBooking(
  prisma: PrismaClient,
  headId: string,
  requestId: string,
) {
  const quotation = await prisma.workflowQuotation.create({
    data: {
      requestId,
      version: 1,
      scope: "Synthetic workspace scope",
      deliverables: [],
      lineItems: [],
      total: 100,
      currency: "PHP",
      timeline: "One week",
      paymentTerms: "Due on receipt",
      paymentDue: 100,
      validUntil: new Date("2027-01-01T00:00:00.000Z"),
      createdById: headId,
    },
  })
  await prisma.workflowApproval.create({
    data: {
      requestId,
      quotationId: quotation.id,
      amount: 100,
      currency: "PHP",
      approvedById: headId,
    },
  })
}
