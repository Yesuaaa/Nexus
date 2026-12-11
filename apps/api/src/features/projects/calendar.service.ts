import type { Prisma } from "../../generated/prisma/client.js"
import {
  adminAccessRolePermissionsSelect,
  allowsAdminPage,
  hasPermission,
  Permission,
} from "../auth/auth.permissions.js"
import { getPrisma } from "../../lib/db.js"
import { activeAccount } from "../../shared/query/accounts.js"
import { readWorkPlan } from "../project-workspace/templates.js"
import { projectWorkspaceIdentity } from "../project-workspace/workspace-identity.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { hasProjectConsultations } from "../project-conversations/project-consultation-schema.js"
import {
  consultationCalendarWhere,
  meetingCalendarWhere,
  projectConsultationCalendarWhere,
  type ServiceCalendarScope,
} from "./calendar.queries.js"

type CalendarPerson = { id: string; name: string }
export type CalendarEvent = {
  id: string
  type: "consultation" | "meeting" | "milestone" | "task" | "leave"
  title: string
  context: string
  startsAt: Date
  endsAt: Date | null
  location: string | null
  staff: string | null
  staffMembers: CalendarPerson[]
  department: CalendarPerson | null
  project: CalendarPerson | null
  pending: boolean
  completed: boolean
  deadline: boolean
  unassigned: boolean
  href: string | null
  allDay?: boolean
  timeZone?: string
  startDate?: string
  endDateExclusive?: string
}

export async function listInternalCalendar(
  userId: string,
  scope: unknown,
  month: unknown = new Date().toISOString().slice(0, 7),
) {
  const prisma = getPrisma()!
  const user = await prisma.user.findFirst({
    where: { id: userId, ...activeAccount },
    select: {
      role: true,
      adminAccessProfiles: true,
      adminPageAccess: true,
      adminAccessRoles: adminAccessRolePermissionsSelect,
      headOf: { select: { id: true } },
      leadOfTeam: { select: { id: true } },
      employee: {
        select: {
          id: true,
          projectAssignments: {
            where: { isTeamLead: true },
            select: { projectId: true },
          },
        },
      },
    },
  })
  if (!user || user.role === "USER")
    throw new ServiceRequestsError(403, "Internal calendar access is required")
  const organization = hasPermission(user, Permission.SERVICES_READ)
  const organizationLeave =
    hasPermission(user, Permission.WORKFORCE_READ) &&
    allowsAdminPage(user, "leave", "read")
  if (scope !== undefined && scope !== "mine" && scope !== "team")
    throw new ServiceRequestsError(400, "Choose a valid calendar scope")
  const canViewTeam = Boolean(
    user.headOf || user.leadOfTeam || user.employee?.projectAssignments.length,
  )
  if (!organization && !organizationLeave && scope === "team" && !canViewTeam)
    throw new ServiceRequestsError(403, "Team calendar access is required")
  if (
    typeof month !== "string" ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    month.startsWith("0000")
  )
    throw new ServiceRequestsError(400, "Choose a valid calendar month")
  // Include spillover dates displayed by the six-week month grid.
  const from = new Date(month + "-01T00:00:00Z")
  from.setUTCDate(1 - ((from.getUTCDay() + 6) % 7))
  const until = new Date(from)
  until.setUTCDate(until.getUTCDate() + 42)
  const team = scope === "team"
  const membership: Prisma.ProjectWhereInput = {
    staff: { some: { employee: { userId } } },
  }
  const projectScope: Prisma.ProjectWhereInput = organization
    ? {}
    : {
        OR: [
          membership,
          ...(user.headOf
            ? [{ request: { acceptedDepartmentId: user.headOf.id } }]
            : []),
        ],
      }
  const teamScope: Prisma.ProjectWhereInput =
    !organization && team && !user.headOf
      ? {
          OR: [
            { staff: { some: { isTeamLead: true, employee: { userId } } } },
            ...(user.leadOfTeam
              ? [
                  {
                    AND: [
                      membership,
                      {
                        staff: {
                          some: { employee: { teamId: user.leadOfTeam.id } },
                        },
                      },
                    ],
                  },
                ]
              : []),
          ],
        }
      : {}
  const timedScope: ServiceCalendarScope = organization
    ? { kind: "ORGANIZATION" }
    : { kind: "HEAD", userId }
  const meetingDepartmentSelect = {
    id: true,
    name: true,
    headId: true,
    head: { select: { id: true, fullName: true } },
  } as const
  const [
    consultations,
    meetings,
    projectConsultations,
    projects,
    leaveRequests,
  ] = await Promise.all([
    prisma.workflowConsultation.findMany({
      where: consultationCalendarWhere({ scope: timedScope }),
      include: {
        workflow: {
          include: {
            request: {
              include: {
                service: { select: { name: true } },
                acceptedDepartment: {
                  select: {
                    id: true,
                    name: true,
                    headId: true,
                    head: { select: { id: true, fullName: true } },
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.conversationMeeting.findMany({
      where: meetingCalendarWhere({ scope: timedScope }),
      include: {
        conversation: {
          select: { department: { select: meetingDepartmentSelect } },
        },
      },
    }),
    hasProjectConsultations(prisma).then((available) =>
      available
        ? prisma.projectConsultation.findMany({
            where: projectConsultationCalendarWhere({ scope: timedScope }),
            include: {
              projectMessage: {
                select: {
                  project: {
                    select: {
                      id: true,
                      name: true,
                      request: {
                        select: {
                          acceptedDepartment: {
                            select: meetingDepartmentSelect,
                          },
                        },
                      },
                      staff: {
                        where: { employee: { userId, status: "ACTIVE" } },
                        select: { id: true },
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          })
        : [],
    ),
    prisma.project.findMany({
      where: {
        AND: [projectScope, teamScope, { status: { not: "CANCELLED" } }],
      },
      include: {
        request: {
          select: { acceptedDepartment: { select: { id: true, name: true } } },
        },
        staff: {
          include: {
            employee: { select: { id: true, userId: true, fullName: true } },
          },
        },
        milestones: { where: { sentToClientAt: { not: null } } },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        startDate: { lt: until },
        endDate: { gte: from },
        ...(organizationLeave
          ? {}
          : team && user.headOf
            ? { employee: { departmentId: user.headOf.id } }
            : { employeeId: user.employee?.id ?? "" }),
      },
      select: {
        id: true,
        days: {
          where: {
            leaveMinutes: { gt: 0 },
            workDate: { gte: from, lt: until },
          },
          select: { id: true, workDate: true, timeZone: true },
          orderBy: { workDate: "asc" },
        },
        employee: {
          select: {
            userId: true,
            fullName: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    }),
  ])
  const events: CalendarEvent[] = []
  for (const item of consultations) {
    const { request } = item.workflow
    const department = request.acceptedDepartment
    const head = department?.head
    const canOpen =
      department?.headId === userId ||
      ((user.role === "SUPERADMIN" ||
        (hasPermission(user, Permission.BILLING_MANAGE) &&
          allowsAdminPage(user, "billing-invoices", "edit"))) &&
        (item.workflow.quotationApproverId === userId ||
          item.workflow.paymentVerifierId === userId))
    events.push({
      id: `consultation-${item.id}`,
      type: "consultation",
      title: `${request.service.name} consultation`,
      context: request.referenceNumber ?? request.title,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      location: canOpen ? item.location : null,
      staff: head?.fullName ?? null,
      staffMembers: head
        ? [{ id: head.id, name: head.fullName ?? "Department head" }]
        : [],
      department: department
        ? { id: department.id, name: department.name }
        : null,
      project: null,
      pending: false,
      completed: item.status === "COMPLETED",
      deadline: false,
      unassigned: !head,
      // Approvers are not part of the client conversation.
      href: canOpen
        ? `/${department?.headId === userId ? "messages" : "workflow-approvals"}?request=${encodeURIComponent(request.id)}`
        : null,
    })
  }
  const meetingEvents = [
    ...meetings.map((item) => ({
      item,
      project: null,
      department: item.conversation.department,
      canOpen: item.conversation.department.headId === userId,
      href: `/messages?request=${encodeURIComponent(item.conversationId)}`,
    })),
    ...projectConsultations.map((item) => {
      const project = item.projectMessage.project
      const department = project.request?.acceptedDepartment
      return {
        item,
        project,
        department,
        canOpen: department?.headId === userId && project.staff.length > 0,
        href: `/messages?project=${encodeURIComponent(project.id)}`,
      }
    }),
  ]
  for (const { item, project, department, canOpen, href } of meetingEvents) {
    const head = department?.head
    events.push({
      id: `meeting-${item.id}`,
      type: "meeting",
      title: project ? "Project consultation" : "Service meeting",
      context: project?.name ?? department?.name ?? "Service conversation",
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      location: canOpen ? item.location : null,
      staff: head?.fullName ?? null,
      staffMembers: head
        ? [{ id: head.id, name: head.fullName ?? "Department head" }]
        : [],
      department: department
        ? { id: department.id, name: department.name }
        : null,
      project: project ? { id: project.id, name: project.name } : null,
      pending: Boolean(item.proposedStartsAt),
      completed: item.status === "COMPLETED",
      deadline: false,
      unassigned: !head,
      href: canOpen ? href : null,
    })
  }
  for (const project of projects) {
    const department = project.request?.acceptedDepartment ?? null
    const members = project.staff.flatMap(({ employee }) =>
      employee.userId ? [{ id: employee.userId, name: employee.fullName }] : [],
    )
    // Calendar overview access does not grant access to staff-only workspaces.
    const href = organization
      ? null
      : `/project-workspace/${encodeURIComponent(projectWorkspaceIdentity(project))}`
    const common = {
      context: project.name,
      department,
      project: { id: project.id, name: project.name },
      href,
      location: null,
      pending: false,
    }
    for (const task of readWorkPlan(project.workPlan)?.phases.flatMap(
      (phase) => phase.tasks,
    ) ?? []) {
      if (!task.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) continue
      const startsAt = new Date(`${task.dueDate}T00:00:00+08:00`)
      if (!Number.isFinite(startsAt.getTime())) continue
      const assignee = project.staff.find(
        ({ employeeId }) => employeeId === task.employeeId,
      )?.employee
      if (!organization && !team && assignee?.userId !== userId) continue
      events.push({
        ...common,
        id: `task-${project.id}-${task.id}`,
        type: "task",
        title: task.title,
        startsAt,
        endsAt: null,
        staff: assignee?.fullName ?? null,
        staffMembers: assignee?.userId
          ? [{ id: assignee.userId, name: assignee.fullName }]
          : [],
        completed: task.status === "DONE",
        deadline: true,
        unassigned: !assignee,
      })
    }
    for (const milestone of project.milestones) {
      if (!milestone.sentToClientAt) continue
      if (!organization && !team && !members.some(({ id }) => id === userId))
        continue
      events.push({
        ...common,
        id: `milestone-${milestone.id}`,
        type: "milestone",
        title: milestone.title,
        startsAt: milestone.sentToClientAt,
        endsAt: null,
        staff: null,
        staffMembers: members,
        completed: Boolean(milestone.completedAt),
        deadline: false,
        unassigned: false,
      })
    }
  }
  for (const leave of leaveRequests) {
    for (const day of leave.days) {
      const label = day.workDate.toISOString().slice(0, 10)
      const startsAt = new Date(`${label}T00:00:00Z`)
      const endsAt = new Date(startsAt)
      endsAt.setUTCDate(endsAt.getUTCDate() + 1)
      events.push({
        id: `leave-${leave.id}-${day.id}`,
        type: "leave",
        title: "Approved leave",
        context: leave.employee.fullName,
        startsAt,
        endsAt,
        location: null,
        staff: leave.employee.fullName,
        staffMembers: leave.employee.userId
          ? [{ id: leave.employee.userId, name: leave.employee.fullName }]
          : [],
        department: leave.employee.department,
        project: null,
        pending: false,
        completed: false,
        deadline: false,
        unassigned: false,
        href: "/attendance/requests/leave",
        allDay: true,
        timeZone: day.timeZone,
        startDate: label,
        endDateExclusive: endsAt.toISOString().slice(0, 10),
      })
    }
  }
  return {
    events: events.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
    canViewTeam,
    organization,
  }
}
