import type { Prisma } from "../../generated/prisma/client.js"
import {
  adminAccessRolePermissionsSelect,
  adminPermissionScope,
  financialApproverScope,
  hasPermission,
  Permission,
} from "../auth/auth.permissions.js"
import { getPrisma } from "../../lib/db.js"
import { isRecordId } from "../../shared/validation.js"
import {
  activeAccount,
  activeDepartmentHead,
  activeStaff,
} from "../../shared/query/accounts.js"
import { fail } from "./workflow.validation.js"
import { submittedLeaveFallbackScope } from "../leave/leave.repository.js"
import { userImageUrl } from "../services/service-image-storage.js"

import { hrAdjustmentScope } from "../attendance/attendance.overtime.js"

const inboxViewerSelect = {
  settings: true,
  role: true,
  adminAccessProfiles: true,
  adminPageAccess: true,
  adminAccessRoles: adminAccessRolePermissionsSelect,
  headOf: { select: { id: true } },
} satisfies Prisma.UserSelect

type InboxViewer = Prisma.UserGetPayload<{ select: typeof inboxViewerSelect }>

const notificationSender = {
  select: {
    fullName: true,
    profileImagePath: true,
    employee: { select: { profileImageUrl: true } },
  },
} satisfies Prisma.UserDefaultArgs

type NotificationSender = Prisma.UserGetPayload<typeof notificationSender>

function senderDetails(
  sender: NotificationSender | null | undefined,
  fallbackName: string | null = null,
) {
  return {
    senderName: sender?.fullName ?? fallbackName,
    senderImageUrl: sender ? userImageUrl(sender) : null,
    senderIsPerson: Boolean(sender),
  }
}

const notificationSelect = {
  id: true,
  requestId: true,
  createdAt: true,
  readAt: true,
  attendanceAdjustmentId: true,
  leaveRequestId: true,
  leaveVersion: true,
  summary: true,
  type: true,
  event: {
    select: {
      summary: true,
      type: true,
      entityId: true,
      actor: notificationSender,
    },
  },
  workflow: {
    select: {
      request: { select: { title: true, project: { select: { name: true } } } },
    },
  },
  attendanceAdjustment: {
    select: {
      requestKey: true,
      requestedBy: notificationSender,
      reviewedBy: notificationSender,
    },
  },
  leaveRequest: {
    select: {
      employee: { select: { fullName: true } },
      requestedBy: notificationSender,
      decisions: {
        select: { action: true, version: true, actor: notificationSender },
      },
    },
  },
} satisfies Prisma.WorkflowNotificationSelect

function serializeNotification({
  event,
  workflow,
  attendanceAdjustment,
  leaveRequest,
  leaveVersion,
  ...record
}: Prisma.WorkflowNotificationGetPayload<{
  select: typeof notificationSelect
}>) {
  const type = event?.type ?? record.type!
  const notification = {
    ...record,
    summary: event?.summary ?? record.summary!,
    type,
    entityId:
      event?.entityId ?? record.attendanceAdjustmentId ?? record.leaveRequestId,
  }

  if (attendanceAdjustment) {
    const pending = type.endsWith("_PENDING")
    const automatic =
      pending &&
      attendanceAdjustment.requestKey.startsWith("automatic-overtime:")
    const sender = pending
      ? automatic
        ? null
        : attendanceAdjustment.requestedBy
      : type.endsWith("_APPROVED") || type.endsWith("_REJECTED")
        ? attendanceAdjustment.reviewedBy
        : null
    // Verification can be reset and repeated after a transfer. Its current
    // reviewer cannot be attributed to every historical verification notice.
    return {
      ...notification,
      source: "Attendance",
      ...senderDetails(sender, automatic ? "EXP Digital Solutions" : null),
      subject: null,
    }
  }

  if (leaveRequest) {
    const decision = leaveRequest.decisions.find(
      ({ action, version }) =>
        type === `LEAVE_${action}` &&
        (action !== "VERIFIED" || version === leaveVersion),
    )
    const automatic = type === "LEAVE_ATTENDANCE_CONFLICT"
    const sender =
      type === "LEAVE_SUBMITTED" ? leaveRequest.requestedBy : decision?.actor
    const details = senderDetails(
      sender,
      automatic ? "EXP Digital Solutions" : null,
    )
    return {
      ...notification,
      source: "Leave",
      ...details,
      subject:
        leaveRequest.employee.fullName === details.senderName
          ? null
          : leaveRequest.employee.fullName,
    }
  }

  const project = type.startsWith("PROJECT_")
  const workload = type === "STAFFING_ALLOCATED"
  const request = workflow?.request
  return {
    ...notification,
    source: project ? "Projects" : workload ? "Workload" : "Service requests",
    ...senderDetails(event?.actor),
    subject:
      ((project || workload) && request?.project?.name) ||
      request?.title ||
      null,
  }
}

async function notificationScope(
  tx: Prisma.TransactionClient,
  userId: string,
  viewer?: InboxViewer,
): Promise<Prisma.WorkflowNotificationWhereInput> {
  const visibility: Prisma.WorkflowNotificationWhereInput[] = [
    {
      type: "PAYROLL_DESTINATION_DECIDED",
      // The notification_source constraint requires a payroll destination for
      // this source. These columns also exist before the payroll rollout.
      requestId: null,
      attendanceAdjustmentId: null,
      leaveRequestId: null,
      user: activeAccount,
    },
    {
      leaveRequest: {
        requestedById: userId,
        requestedBy: activeAccount,
      },
    },
    { attendanceAdjustment: { requestedById: userId }, user: activeAccount },
  ]

  // Only the inbox's Repeatable Read snapshot can rule out branches up front.
  // Read-state writes evaluate the full predicate at the UPDATE statement.
  if (!viewer || (viewer.role === activeStaff.role && viewer.headOf)) {
    const department = activeDepartmentHead(userId)
    visibility.push(
      {
        leaveRequest: { employee: { department } },
      },
      {
        attendanceAdjustment: { employee: { department } },
      },
      { workflow: { request: { acceptedDepartment: department } } },
    )
  }

  // Staff see the hours allocated to them while they can open that project
  // (the same rule as the project page).
  if (!viewer || viewer.role === activeStaff.role)
    visibility.push({
      event: { type: "STAFFING_ALLOCATED" },
      workflow: {
        request: {
          project: { staff: { some: { employee: { userId } } } },
          acceptedDepartment: {
            employees: {
              some: { userId, status: "ACTIVE", user: activeStaff },
            },
          },
        },
      },
    })

  if (
    !viewer ||
    (viewer.role === "ADMIN" &&
      hasPermission(viewer, Permission.WORKFORCE_READ))
  ) {
    visibility.push(
      {
        leaveRequestId: { not: null },
        user: {
          ...activeAccount,
          ...adminPermissionScope(Permission.WORKFORCE_MANAGE, ["leave:edit"]),
        },
        OR: [
          {
            type: "LEAVE_SUBMITTED",
            leaveRequest: await submittedLeaveFallbackScope(tx, userId),
          },
          {
            type: { not: "LEAVE_SUBMITTED" },
            leaveRequest: { status: { not: "SUBMITTED" } },
          },
        ],
      },
      {
        attendanceAdjustmentId: { not: null },
        user: {
          ...activeAccount,
          ...adminPermissionScope(Permission.WORKFORCE_MANAGE, [
            "workforce-requests:edit",
          ]),
        },
        attendanceAdjustment: await hrAdjustmentScope(tx),
      },
    )
  }

  if (!viewer || viewer.role === "SUPERADMIN") {
    const superadmin = { ...activeAccount, role: "SUPERADMIN" } as const
    visibility.push(
      { leaveRequestId: { not: null }, user: superadmin },
      { attendanceAdjustmentId: { not: null }, user: superadmin },
    )
  }

  if (!viewer || viewer.role === "USER") {
    visibility.push({
      workflow: {
        request: {
          clientId: userId,
          client: { ...activeAccount, role: "USER" },
        },
      },
      event: { internal: false },
    })
  }

  if (!viewer || hasPermission(viewer, Permission.BILLING_READ)) {
    const approver = {
      ...activeAccount,
      ...financialApproverScope,
    } satisfies Prisma.UserWhereInput
    visibility.push(
      {
        user: approver,
        workflow: { quotationApproverId: userId },
        event: {
          OR: [
            { type: { startsWith: "QUOTATION_" } },
            { type: "APPROVERS_ASSIGNED" },
          ],
        },
      },
      {
        user: approver,
        workflow: { paymentVerifierId: userId },
        event: {
          OR: [
            { type: { startsWith: "PAYMENT_" } },
            { type: { startsWith: "AGREEMENT_" } },
            { type: "APPROVERS_ASSIGNED" },
          ],
        },
      },
    )
  }

  return { userId, OR: visibility }
}

const notificationPageSize = 6
/** `?size=40`: one bigger page with a total, used by Atlas. */
const largeNotificationPageSize = 40

function notificationSize(value: unknown) {
  if (value === undefined) return notificationPageSize
  if (value !== String(largeNotificationPageSize))
    fail("Invalid notification page size", 400)
  return largeNotificationPageSize
}

function notificationCursor(value: unknown) {
  if (value === undefined) return null
  if (typeof value !== "string" || value.length > 110)
    fail("Invalid notification cursor", 400)
  const [timestamp, id] = value.split("~", 2)
  const createdAt = new Date(timestamp ?? "")
  if (
    !isRecordId(id) ||
    !Number.isFinite(createdAt.getTime()) ||
    `${createdAt.toISOString()}~${id}` !== value
  )
    fail("Invalid notification cursor", 400)
  return { createdAt, id }
}

export async function listWorkflowNotifications(
  userId: string,
  unreadOnly = false,
  cursorInput?: unknown,
  sizeInput?: unknown,
) {
  const cursor = notificationCursor(cursorInput)
  const pageSize = notificationSize(sizeInput)
  const withTotal = pageSize !== notificationPageSize
  return getPrisma()!.$transaction(
    async (tx) => {
      const viewer = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: inboxViewerSelect,
      })
      const settings = viewer.settings
      if (
        settings &&
        typeof settings === "object" &&
        !Array.isArray(settings) &&
        settings.workflowNotifications === false
      )
        return {
          notifications: [],
          unreadCount: 0,
          nextCursor: null,
          ...(withTotal ? { total: 0 } : {}),
        }
      const where = await notificationScope(tx, userId, viewer)
      const unreadWhere = { ...where, readAt: null }
      const pageWhere = unreadOnly ? unreadWhere : where
      const [notifications, unreadCount, total] = await Promise.all([
        tx.workflowNotification.findMany({
          where: cursor
            ? {
                AND: [
                  pageWhere,
                  {
                    OR: [
                      { createdAt: { lt: cursor.createdAt } },
                      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
                    ],
                  },
                ],
              }
            : pageWhere,
          select: notificationSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: pageSize + 1,
        }),
        tx.workflowNotification.count({ where: unreadWhere }),
        withTotal ? tx.workflowNotification.count({ where: pageWhere }) : null,
      ])
      const page = notifications.slice(0, pageSize)
      const last = page.at(-1)
      return {
        notifications: page.map(serializeNotification),
        unreadCount,
        nextCursor:
          last && notifications.length > pageSize
            ? `${last.createdAt.toISOString()}~${last.id}`
            : null,
        ...(total === null ? {} : { total }),
      }
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function readWorkflowNotification(userId: string, id: string) {
  const result = await getPrisma()!.$transaction(async (tx) =>
    tx.workflowNotification.updateMany({
      where: { ...(await notificationScope(tx, userId)), id },
      data: { readAt: new Date() },
    }),
  )
  if (!result.count) fail("Notification not found", 404)
  return { ok: true }
}

export async function readAllWorkflowNotifications(userId: string) {
  await getPrisma()!.$transaction(async (tx) =>
    tx.workflowNotification.updateMany({
      where: { ...(await notificationScope(tx, userId)), readAt: null },
      data: { readAt: new Date() },
    }),
  )
  return { ok: true }
}

export async function listWorkflowApprovals(userId: string) {
  const rows = await getPrisma()!.requestWorkflow.findMany({
    where: {
      quotationApproverId: userId,
      quotationApprover: {
        ...activeAccount,
        ...financialApproverScope,
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      state: true,
      quotationApproverId: true,
      quotations: {
        orderBy: { version: "desc" },
        take: 1,
        select: { status: true },
      },
      request: {
        select: {
          id: true,
          title: true,
          referenceNumber: true,
          service: { select: { name: true } },
        },
      },
    },
  })
  return {
    requests: rows.map((row) => ({
      id: row.request.id,
      title: row.request.title,
      referenceNumber: row.request.referenceNumber,
      serviceName: row.request.service.name,
      state: row.state,
      awaitingQuotation:
        row.quotationApproverId === userId &&
        row.state === "QUOTATION_PENDING" &&
        row.quotations[0]?.status === "PENDING_INTERNAL",
      awaitingPayment: false,
    })),
  }
}
