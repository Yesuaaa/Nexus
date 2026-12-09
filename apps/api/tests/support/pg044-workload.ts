import { randomUUID } from "node:crypto"
import type { PrismaClient, Role } from "../../src/generated/prisma/client.js"
import { issueSession } from "../../src/features/auth/auth.service.js"

export const week = "2026-11-09"
export const endpoint = `/api/administrative-workload?week=${week}`
export const on = (day: string) => new Date(`${day}T00:00:00Z`)

export async function actor(prisma: PrismaClient, label: string, role: Role) {
  const user = await prisma.user.create({
    data: {
      email: `pg044-${label}@example.invalid`,
      fullName: label,
      role,
      passwordHash: "PRIVATE-PG044-credential",
    },
  })
  return { ...(await issueSession(user)), user }
}

export async function seedWorkload(prisma: PrismaClient) {
  const head = await actor(prisma, "Head", "STAFF")
  const reader = await actor(prisma, "Reader", "SUPERADMIN")
  const denied = await actor(prisma, "Denied", "ADMIN")
  const client = await actor(prisma, "Client", "USER")
  const member = await actor(prisma, "Alice", "STAFF")
  const department = await prisma.department.create({
    data: { name: "Alpha", headId: head.user.id },
  })
  const staff = await prisma.employee.create({
    data: {
      employeeId: "PG044-member",
      fullName: "Alice",
      userId: member.user.id,
      departmentId: department.id,
      position: "Architect",
      email: "PRIVATE-PG044-contact",
      profileSpecialties: ["Planning"],
    },
  })
  const lead = await prisma.employee.create({
    data: {
      employeeId: "PG044-head",
      fullName: "Head",
      userId: head.user.id,
      departmentId: department.id,
    },
  })
  const project = await prisma.project.create({
    data: {
      name: "Synthetic Project",
      clientId: client.user.id,
      status: "ON_HOLD",
    },
  })
  const allocation = await prisma.projectStaff.create({
    data: {
      projectId: project.id,
      employeeId: staff.id,
      weeklyHours: 36,
      approvedById: "PRIVATE-PG044-approver",
    },
  })
  const capacity = await prisma.workloadCapacity.create({
    data: {
      employeeId: staff.id,
      week,
      scheduledHours: 40,
      timeOffHours: 8,
      updatedById: "PRIVATE-PG044-author",
    },
  })
  return {
    head,
    reader,
    denied,
    client,
    member,
    department,
    staff,
    lead,
    project,
    allocation,
    capacity,
  }
}

export async function policy(
  prisma: PrismaClient,
  name: string,
  minutes: number,
) {
  return prisma.attendancePolicy.create({
    data: {
      name,
      timeZone: "UTC",
      days: {
        create: Array.from({ length: 7 }, (_, weekday) => ({
          weekday,
          isWorkingDay: weekday > 0 && weekday < 6,
          requiredMinutes: weekday > 0 && weekday < 6 ? minutes : 0,
        })),
      },
    },
  })
}

export async function calendarFixture(
  prisma: PrismaClient,
  seed: Awaited<ReturnType<typeof seedWorkload>>,
) {
  const conversation = await prisma.requestConversation.create({
    data: {
      clientId: seed.client.user.id,
      departmentId: seed.department.id,
    },
  })
  const meetings = []
  for (const [start, end, status] of [
    ["10:00", "11:00", "SCHEDULED"],
    ["10:30", "11:30", "SCHEDULED"],
    ["11:30", "12:00", "SCHEDULED"],
    ["12:00", "13:00", "CANCELLED"],
  ] as const) {
    meetings.push(
      await prisma.conversationMeeting.create({
        data: {
          conversationId: conversation.id,
          clientActionId: randomUUID(),
          startsAt: new Date(`2026-11-10T${start}:00Z`),
          endsAt: new Date(`2026-11-10T${end}:00Z`),
          status,
          notes: "PRIVATE-PG044-meeting",
          location: "PRIVATE-PG044-location",
        },
      }),
    )
  }
  return { conversation, meetings }
}

export async function protectedState(prisma: PrismaClient) {
  const orderBy = { id: "asc" } as const
  return {
    staff: await prisma.employee.findMany({ orderBy }),
    departments: await prisma.department.findMany({ orderBy }),
    assignments: await prisma.projectStaff.findMany({ orderBy }),
    capacity: await prisma.workloadCapacity.findMany({ orderBy }),
    projects: await prisma.project.findMany({ orderBy }),
    policies: await prisma.attendancePolicyAssignment.findMany({ orderBy }),
    leave: await prisma.leaveRequestDay.findMany({ orderBy }),
    meetings: await prisma.conversationMeeting.findMany({ orderBy }),
    consultations: await prisma.workflowConsultation.findMany({ orderBy }),
    serviceHistory: await prisma.serviceOperationLog.findMany({ orderBy }),
    projectHistory: await prisma.projectManagementLog.findMany({ orderBy }),
  }
}
