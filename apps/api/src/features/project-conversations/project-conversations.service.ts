import { createHash } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { activeAccount, activeStaff } from "../../shared/query/accounts.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { userImageUrl } from "../services/service-image-storage.js"
import {
  readDeliverableCard,
  isProjectBalanceReminder,
} from "./deliverable-messages.js"
import { lockRows, lockServiceRequest } from "../../shared/db/locks.js"
import { afterReadMarker } from "../../shared/query/conversation-read.js"
import { projectWorkspaceIdentity } from "../project-workspace/workspace-identity.js"
import {
  canReleaseDeliverables,
  projectChatDeliverables,
} from "../project-workspace/deliverable-access.js"
import { fail } from "../../shared/http-error.js"
import {
  messageActionSelect,
  messageChangeData,
} from "../../shared/query/message-actions.js"
import { requireAvailableAppointmentTime } from "../projects/appointment-schedule.js"
import {
  applyMeetingAction,
  projectMeetingDto,
} from "../request-conversations/conversation-meeting-actions.js"
import {
  parseMeetingAction,
  parseMeetingInvitation,
  requireFutureMeetingStart,
} from "../request-conversations/conversation-meetings.validation.js"
import { hasProjectConsultations } from "./project-consultation-schema.js"
import { parseWorkflowUpload } from "../request-workflow/workflow.files.js"
import {
  readBookingSettlements,
  readProjectBalanceInvoices,
} from "../billing/booking-collections.js"
import { issueProjectBalanceInvoice } from "../billing/billing-writes.js"

export const archivedStatuses = ["COMPLETED", "CANCELLED"] as const
const attachmentSelect = { name: true, mimeType: true, size: true } as const
const messageSelect = {
  id: true,
  body: true,
  clientMessageId: true,
  createdAt: true,
  deliverable: true,
  attachment: { select: attachmentSelect },
  clientVisible: true,
  ...messageActionSelect,
  sender: { select: { id: true, fullName: true } },
} satisfies Prisma.ProjectMessageSelect
type ChatMessage = Prisma.ProjectMessageGetPayload<{
  select: typeof messageSelect
}>

function messageDto({ clientVisible, attachment, ...message }: ChatMessage) {
  return {
    ...message,
    ...(attachment && !message.deletedAt
      ? {
          attachment: {
            name: attachment.name,
            mimeType: attachment.mimeType,
            size: attachment.size,
          },
        }
      : {}),
    canReply: clientVisible,
    deliverable: readDeliverableCard(message.deliverable),
    ...(isProjectBalanceReminder(message.deliverable)
      ? { paymentReminder: true }
      : {}),
  }
}

async function messageHistory(
  tx: Prisma.TransactionClient,
  messages: ChatMessage[],
) {
  const consultationMessageIds = messages.flatMap(({ id, deliverable }) =>
    deliverable &&
    typeof deliverable === "object" &&
    !Array.isArray(deliverable) &&
    deliverable.kind === "consultation"
      ? [id]
      : [],
  )
  const meetings = consultationMessageIds.length
    ? await tx.projectConsultation.findMany({
        where: { projectMessageId: { in: consultationMessageIds } },
        omit: { invitationHash: true },
      })
    : []
  const byMessage = new Map(
    meetings.map((meeting) => [
      meeting.projectMessageId,
      projectMeetingDto(meeting),
    ]),
  )
  return messages.map((message) => ({
    ...messageDto(message),
    meeting: byMessage.get(message.id) ?? null,
  }))
}

function visibleMessages(userId: string): Prisma.ProjectMessageWhereInput {
  return {
    OR: [{ clientVisible: true }, { project: { clientId: { not: userId } } }],
  }
}

// Current assignments determine membership, including for archived history.
function conversationScope(userId: string): Prisma.ProjectWhereInput {
  return {
    startDate: { not: null },
    OR: [
      { clientId: userId, client: { role: "USER", ...activeAccount } },
      {
        staff: {
          some: {
            employee: {
              userId,
              status: "ACTIVE",
              user: activeStaff,
            },
          },
        },
      },
    ],
  }
}

const conversationSelect = {
  id: true,
  name: true,
  status: true,
  description: true,
  startDate: true,
  workspaceGroupId: true,
  requestId: true,
  request: {
    select: {
      status: true,
      referenceNumber: true,
      service: { select: { name: true } },
      acceptedDepartment: { select: { headId: true } },
      workflow: { select: { state: true } },
    },
  },
  client: {
    select: {
      id: true,
      fullName: true,
      profileImagePath: true,
      role: true,
      isActive: true,
      accountDeletedAt: true,
    },
  },
  _count: { select: { staff: true } },
  staff: {
    where: {
      employee: {
        status: "ACTIVE",
        user: activeStaff,
      },
    },
    select: {
      isTeamLead: true,
      employee: {
        select: {
          profileImageUrl: true,
          user: {
            select: { id: true, fullName: true, profileImagePath: true },
          },
        },
      },
    },
  },
} satisfies Prisma.ProjectSelect

type ChatProject = Prisma.ProjectGetPayload<{
  select: typeof conversationSelect
}>

function summary(project: ChatProject) {
  const participants = [
    {
      id: project.client.id,
      fullName: project.client.fullName,
      imageUrl: userImageUrl(project.client),
    },
    ...project.staff.flatMap(({ employee }) =>
      employee.user
        ? [
            {
              id: employee.user.id,
              fullName: employee.user.fullName,
              imageUrl: userImageUrl({
                ...employee.user,
                employee: { profileImageUrl: employee.profileImageUrl },
              }),
            },
          ]
        : [],
    ),
  ]
  return {
    id: project.id,
    name: project.name,
    archived: (archivedStatuses as readonly string[]).includes(project.status),
    isGroup: participants.length > 2,
    participants,
  }
}

async function access(
  tx: Prisma.TransactionClient,
  userId: string,
  projectId: string,
) {
  const project = await tx.project.findFirst({
    where: { id: projectId, ...conversationScope(userId) },
    select: conversationSelect,
  })
  if (!project)
    throw new ServiceRequestsError(404, "Project conversation not found")
  return project
}

async function hasProjectBalance(
  tx: Prisma.TransactionClient,
  project: ChatProject,
) {
  if (
    !project.requestId ||
    summary(project).archived ||
    project.request?.status !== "ACTIVATED" ||
    project.client.role !== "USER" ||
    !project.client.isActive ||
    project.client.accountDeletedAt
  )
    return false
  const settlement = (
    await readBookingSettlements(tx, [project.requestId])
  ).get(project.requestId)
  return settlement === "BALANCE_DUE" || settlement === "DRAFT_INVOICES"
}

async function lockProjectBalanceAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  projectId: string,
) {
  const initial = await access(tx, userId, projectId)
  await lockServiceRequest(tx, initial.requestId)
  await lockRows(tx, "User", userId, "share")
  await lockRows(tx, "Project", projectId)
  return access(tx, userId, projectId)
}

export async function prepareProjectBalancePayment(
  userId: string,
  projectId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const project = await lockProjectBalanceAccess(tx, userId, projectId)
    if (project.client.id !== userId) fail(403, "Client access required")
    const { requestId } = project
    if (!requestId || !(await hasProjectBalance(tx, project)))
      fail(409, "There is no confirmed balance to pay on this project")

    const { payable, remaining } = await readProjectBalanceInvoices(
      tx,
      requestId,
      project.client.id,
    )
    if (remaining?.gt(0)) {
      const invoice = await issueProjectBalanceInvoice(
        tx,
        userId,
        { id: projectId, requestId },
        remaining,
      )
      payable.push({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        currency: invoice.currency,
        amount: invoice.total.toFixed(2),
      })
    }
    if (!payable.length)
      fail(
        409,
        "Billing must issue a payable invoice for this booking before you can pay",
      )
    return { invoices: payable }
  })
}

export async function sendProjectBalanceReminder(
  userId: string,
  projectId: string,
  clientMessageId: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const project = await lockProjectBalanceAccess(tx, userId, projectId)
    const assignment = project.staff.find(
      ({ employee }) => employee.user?.id === userId,
    )
    if (!canReleaseDeliverables(assignment, project._count.staff))
      fail(
        403,
        "Only the sole assignee or assigned Team Lead can send a payment reminder",
      )
    const existing = await tx.projectMessage.findUnique({
      where: {
        projectId_senderId_clientMessageId: {
          projectId,
          senderId: userId,
          clientMessageId,
        },
      },
      select: messageSelect,
    })
    if (existing) {
      if (!isProjectBalanceReminder(existing.deliverable))
        fail(409, "This message ID is already in use")
      return messageDto(existing)
    }
    if (!(await hasProjectBalance(tx, project)))
      fail(409, "There is no confirmed balance to remind the client about")
    const created = await tx.projectMessage.create({
      data: {
        projectId,
        senderId: userId,
        clientMessageId,
        clientVisible: true,
        body: "Reminder to pay the remaining project balance.",
        deliverable: { kind: "balance-reminder" },
      },
      select: messageSelect,
    })
    return messageDto(created)
  })
}

export async function getProjectConversationStreamAccess(
  userId: string,
  projectId: string,
) {
  const project = await getPrisma()!.project.findFirst({
    where: { id: projectId, ...conversationScope(userId) },
    select: { id: true, clientId: true },
  })
  if (!project)
    throw new ServiceRequestsError(404, "Project conversation not found")
  return { id: project.id, canSeeStaffMessages: project.clientId !== userId }
}

async function unreadCounts(tx: Prisma.TransactionClient, userId: string) {
  const projects = await tx.project.findMany({
    where: {
      AND: [
        conversationScope(userId),
        { status: { notIn: [...archivedStatuses] } },
      ],
    },
    select: {
      id: true,
      conversationReads: {
        where: { userId },
        select: { readAt: true, readMessageId: true },
      },
    },
  })
  if (!projects.length) return new Map<string, number>()
  const counts = await tx.projectMessage.groupBy({
    by: ["projectId"],
    where: {
      senderId: { not: userId },
      AND: [visibleMessages(userId)],
      OR: projects.map((project) => ({
        projectId: project.id,
        ...afterReadMarker(
          project.conversationReads[0]?.readAt ?? null,
          project.conversationReads[0]?.readMessageId ?? null,
        ),
      })),
    },
    _count: { _all: true },
  })
  return new Map(counts.map((row) => [row.projectId, row._count._all]))
}

export async function listProjectConversations(
  userId: string,
  archived: boolean,
  before?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const scope: Prisma.ProjectWhereInput = {
      AND: [
        conversationScope(userId),
        {
          status: archived
            ? { in: [...archivedStatuses] }
            : { notIn: [...archivedStatuses] },
        },
      ],
    }
    const boundary = before
      ? await tx.project.findFirst({
          where: { AND: [scope, { id: before }] },
          select: { id: true, updatedAt: true },
        })
      : null
    if (before && !boundary)
      throw new ServiceRequestsError(400, "Invalid project conversation cursor")
    const projects = await tx.project.findMany({
      where: {
        AND: [
          scope,
          ...(boundary
            ? [
                {
                  OR: [
                    { updatedAt: { lt: boundary.updatedAt } },
                    { updatedAt: boundary.updatedAt, id: { lt: boundary.id } },
                  ],
                },
              ]
            : []),
        ],
      },
      select: {
        ...conversationSelect,
        updatedAt: true,
        messages: {
          where: visibleMessages(userId),
          select: messageSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 31,
    })
    const counts = await unreadCounts(tx, userId)
    return {
      conversations: await Promise.all(
        projects.slice(0, 30).map(async (project) => ({
          ...summary(project),
          updatedAt: project.updatedAt,
          lastMessage: project.messages[0]
            ? messageDto(project.messages[0])
            : null,
          unreadCount: counts.get(project.id) ?? 0,
          lastTeamMessage: await (async () => {
            const message = await tx.projectMessage.findFirst({
              where: {
                projectId: project.id,
                senderId: { not: userId },
                AND: [visibleMessages(userId)],
              },
              select: messageSelect,
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            })
            return message ? messageDto(message) : null
          })(),
        })),
      ),
      nextCursor: projects.length > 30 ? projects[29].id : null,
      unreadCount: [...counts.values()].reduce(
        (total, count) => total + count,
        0,
      ),
    }
  })
}

export async function getProjectConversation(
  userId: string,
  projectId: string,
  before?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    const project = await access(tx, userId, projectId)
    const chat = summary(project)
    const boundary = before
      ? await tx.projectMessage.findFirst({
          where: { id: before, projectId, AND: [visibleMessages(userId)] },
          select: { id: true, createdAt: true },
        })
      : null
    if (before && !boundary)
      throw new ServiceRequestsError(400, "Invalid project message cursor")
    const rows = await tx.projectMessage.findMany({
      where: {
        projectId,
        AND: [visibleMessages(userId)],
        ...(boundary
          ? {
              OR: [
                { createdAt: { lt: boundary.createdAt } },
                { createdAt: boundary.createdAt, id: { lt: boundary.id } },
              ],
            }
          : {}),
      },
      select: messageSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 51,
    })
    const messages = rows.slice(0, 50).reverse()
    const isClient = project.client.id === userId
    const isHead = project.request?.acceptedDepartment?.headId === userId
    const canSend = !chat.archived && chat.participants.length > 1
    const assignment = project.staff.find(
      ({ employee }) => employee.user?.id === userId,
    )
    const canManageDeliverables =
      Boolean(assignment && project.request?.workflow) &&
      !chat.archived &&
      ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status)
    const canShareDeliverables =
      canSend &&
      canManageDeliverables &&
      canReleaseDeliverables(assignment, project._count.staff)
    const balanceAvailable =
      (isClient || canShareDeliverables) &&
      (await hasProjectBalance(tx, project))
    const deliverables = isClient
      ? []
      : await projectChatDeliverables(
          tx,
          projectId,
          project.client.id,
          canShareDeliverables,
          project._count.staff === 1,
        )
    return {
      conversation: {
        fullName: chat.name,
        imageUrl: null,
        position: chat.isGroup ? "Project group chat" : "Project chat",
        department: null,
      },
      participants: chat.participants,
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        startDate: project.startDate,
        workspaceId: projectWorkspaceIdentity(project),
        serviceName: project.request?.service.name ?? null,
        referenceNumber: project.request?.referenceNumber ?? null,
      },
      archived: chat.archived,
      canAttachFiles: canSend && project._count.staff === 1,
      canSubmitDeliverables: false,
      canShareDeliverables,
      canPayBalance: isClient && balanceAvailable,
      canRemindAboutBalance: canShareDeliverables && balanceAvailable,
      canManageMeetings:
        canSend && isHead && (await hasProjectConsultations(tx)),
      deliverables,
      canSend,
      messages: await messageHistory(tx, messages),
      nextCursor: rows.length > 50 ? messages[0].id : null,
    }
  })
}

export async function markProjectConversationRead(
  userId: string,
  projectId: string,
  messageId?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await access(tx, userId, projectId)
    const message = await tx.projectMessage.findFirst({
      where: { projectId, id: messageId, AND: [visibleMessages(userId)] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, createdAt: true },
    })
    if (!message && messageId)
      throw new ServiceRequestsError(400, "Invalid read marker")
    if (message)
      await tx.$executeRaw`
        INSERT INTO "ProjectConversationRead" ("projectId", "userId", "readAt", "readMessageId")
        VALUES (${projectId}, ${userId}, ${message.createdAt}, ${message.id})
        ON CONFLICT ("projectId", "userId") DO UPDATE
        SET "readAt" = EXCLUDED."readAt", "readMessageId" = EXCLUDED."readMessageId"
        WHERE ("ProjectConversationRead"."readAt", "ProjectConversationRead"."readMessageId")
          < (EXCLUDED."readAt", EXCLUDED."readMessageId")
      `
    const counts = await unreadCounts(tx, userId)
    return {
      ok: true,
      unreadCount: [...counts.values()].reduce(
        (total, count) => total + count,
        0,
      ),
      conversationUnreadCount: counts.get(projectId) ?? 0,
    }
  })
}

async function requireWritableProject(
  tx: Prisma.TransactionClient,
  userId: string,
  projectId: string,
  lockDepartment = false,
) {
  // Staffing uses the request lock; completion uses the project lock.
  const initial = await access(tx, userId, projectId)
  if (lockDepartment) await lockServiceRequest(tx, initial.requestId, "share")
  else if (initial.requestId)
    await lockRows(tx, "ServiceRequest", initial.requestId, "share")
  await lockRows(tx, "Project", projectId)
  const project = await access(tx, userId, projectId)
  const chat = summary(project)
  if (chat.archived)
    throw new ServiceRequestsError(
      409,
      "This project chat is archived and read-only.",
    )
  if (chat.participants.length < 2)
    throw new ServiceRequestsError(
      409,
      "No assigned staff are available to message.",
    )
  return project
}

export async function refreshProjectMessages(
  userId: string,
  projectId: string,
  ids: string[],
) {
  return getPrisma()!.$transaction(
    async (tx) => {
      await access(tx, userId, projectId)
      const messages = await tx.projectMessage.findMany({
        where: { projectId, id: { in: ids }, ...visibleMessages(userId) },
        select: messageSelect,
      })
      return messageHistory(tx, messages)
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function changeProjectMessage(
  userId: string,
  projectId: string,
  messageId: string,
  body: string | null,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await requireWritableProject(tx, userId, projectId)
    const message = await tx.projectMessage.findFirst({
      where: {
        id: messageId,
        projectId,
        senderId: userId,
        clientVisible: true,
      },
      select: messageSelect,
    })
    if (!message || message.deliverable !== null)
      fail(404, "Message not found.")
    const data = messageChangeData(message, body)
    return messageDto(
      data
        ? await tx.projectMessage.update({
            where: { id: message.id },
            data,
            select: messageSelect,
          })
        : message,
    )
  })
}

export async function sendProjectMessage(
  userId: string,
  projectId: string,
  body: string,
  clientMessageId: string,
  replyToId?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await requireWritableProject(tx, userId, projectId)
    const existing = await tx.projectMessage.findUnique({
      where: {
        projectId_senderId_clientMessageId: {
          projectId,
          senderId: userId,
          clientMessageId,
        },
      },
      select: messageSelect,
    })
    if (existing) {
      if (
        existing.deliverable ||
        existing.attachment ||
        existing.body !== body ||
        existing.replyTo?.id !== replyToId
      )
        throw new ServiceRequestsError(
          409,
          "This message ID was already used with different text.",
        )
      return messageDto(existing)
    }
    if (replyToId) {
      const original = await tx.projectMessage.findFirst({
        where: {
          id: replyToId,
          projectId,
          clientVisible: true,
          deletedAt: null,
        },
        select: { id: true },
      })
      if (!original) fail(400, "The message you're replying to is unavailable.")
    }
    const message = await tx.projectMessage.create({
      data: { projectId, senderId: userId, body, clientMessageId, replyToId },
      select: messageSelect,
    })
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: message.createdAt },
    })
    return messageDto(message)
  })
}

export async function sendProjectAttachment(
  userId: string,
  projectId: string,
  input: unknown,
) {
  const { uploadId, ...attachment } = parseWorkflowUpload(input)
  return getPrisma()!.$transaction(async (tx) => {
    const project = await requireWritableProject(tx, userId, projectId)
    if (project._count.staff !== 1)
      fail(409, "File messages are available in one-to-one project chats.")
    const existing = await tx.projectMessage.findUnique({
      where: {
        projectId_senderId_clientMessageId: {
          projectId,
          senderId: userId,
          clientMessageId: uploadId,
        },
      },
      select: {
        ...messageSelect,
        attachment: { select: { ...attachmentSelect, sha256: true } },
      },
    })
    if (existing) {
      if (
        !existing.attachment ||
        existing.attachment.sha256 !== attachment.sha256 ||
        existing.attachment.name !== attachment.name ||
        existing.attachment.mimeType !== attachment.mimeType
      )
        fail(409, "This upload ID is already in use.")
      return messageDto(existing)
    }
    const message = await tx.projectMessage.create({
      data: {
        projectId,
        senderId: userId,
        clientMessageId: uploadId,
        body: "Shared a file.",
        clientVisible: true,
        attachment: { create: attachment },
      },
      select: messageSelect,
    })
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: message.createdAt },
    })
    return messageDto(message)
  })
}

export async function getProjectAttachment(
  userId: string,
  projectId: string,
  messageId: string,
) {
  const file = await getPrisma()!.projectMessageAttachment.findFirst({
    where: {
      messageId,
      message: {
        projectId,
        deletedAt: null,
        clientVisible: true,
        project: conversationScope(userId),
      },
    },
    select: { ...attachmentSelect, data: true },
  })
  if (!file) fail(404, "Attachment not found.")
  return file
}

export async function scheduleProjectMeeting(
  userId: string,
  projectId: string,
  input: unknown,
) {
  const data = parseMeetingInvitation(input)
  const invitationHash = createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex")
  return getPrisma()!.$transaction(async (tx) => {
    const project = await requireWritableProject(tx, userId, projectId, true)
    if (project.request?.acceptedDepartment?.headId !== userId)
      fail(403, "Only the assigned department head can schedule consultations")
    if (!(await hasProjectConsultations(tx)))
      fail(503, "Project consultations are temporarily unavailable")
    const existing = await tx.projectMessage.findUnique({
      where: {
        projectId_senderId_clientMessageId: {
          projectId,
          senderId: userId,
          clientMessageId: data.clientActionId,
        },
      },
      select: { meeting: true },
    })
    if (existing) {
      if (!existing.meeting)
        fail(409, "This invitation ID has already been used")
      const { invitationHash: storedHash, ...meeting } = existing.meeting
      if (storedHash !== invitationHash)
        fail(409, "This invitation ID has already been used")
      return projectMeetingDto(meeting)
    }
    requireFutureMeetingStart(data.startsAt)
    await requireAvailableAppointmentTime(tx, {
      clientId: project.client.id,
      headId: userId,
      conversationId: null,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
    })
    const message = await tx.projectMessage.create({
      data: {
        projectId,
        senderId: userId,
        clientMessageId: data.clientActionId,
        body: "Scheduled a consultation.",
        // The existing structured-message marker keeps this card immutable.
        deliverable: { kind: "consultation" },
      },
      select: { id: true, createdAt: true },
    })
    const meeting = await tx.projectConsultation.create({
      data: {
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        location: data.location,
        notes: data.notes,
        invitationHash,
        projectMessageId: message.id,
      },
      omit: { invitationHash: true },
    })
    await tx.project.update({
      where: { id: projectId },
      data: { updatedAt: message.createdAt },
    })
    return projectMeetingDto(meeting)
  })
}

export async function updateProjectMeeting(
  userId: string,
  projectId: string,
  meetingId: string,
  input: unknown,
) {
  const command = parseMeetingAction(input)
  return getPrisma()!.$transaction(async (tx) => {
    const project = await requireWritableProject(tx, userId, projectId, true)
    if (!(await hasProjectConsultations(tx)))
      fail(503, "Project consultations are temporarily unavailable")
    const meeting = await tx.projectConsultation.findFirst({
      where: {
        id: meetingId,
        projectMessage: { projectId, clientVisible: true },
      },
    })
    return applyMeetingAction(tx, meeting, command, {
      userId,
      clientId: project.client.id,
      isHead: project.request?.acceptedDepartment?.headId === userId,
    })
  })
}
