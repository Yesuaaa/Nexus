import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { readTransaction } from "../../lib/database-read.js"
import { activeStaff } from "../../shared/query/accounts.js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"
import { userImageUrl } from "../services/service-image-storage.js"
import { lockRows } from "../../shared/db/locks.js"
import { fail } from "../../shared/http-error.js"
import { readDeliverableCard } from "../project-conversations/deliverable-messages.js"
import {
  canReleaseDeliverables,
  projectChatDeliverables,
} from "../project-workspace/deliverable-access.js"
import { projectWorkspaceIdentity } from "../project-workspace/workspace-identity.js"
import { staffProjectThreadScope } from "./project-staff-chat-access.js"
import {
  messageActionSelect,
  messageChangeData,
} from "../../shared/query/message-actions.js"

const internalRoles = ["STAFF", "ADMIN", "SUPERADMIN"] as const
type InternalRole = (typeof internalRoles)[number]

const messageSelect = {
  id: true,
  body: true,
  clientMessageId: true,
  createdAt: true,
  deliverable: true,
  ...messageActionSelect,
  sender: { select: { id: true, fullName: true } },
} as const satisfies Prisma.InternalMessageSelect

function messageDto({
  deliverable,
  ...message
}: Prisma.InternalMessageGetPayload<{ select: typeof messageSelect }>) {
  return deliverable
    ? { ...message, deliverable: readDeliverableCard(deliverable) }
    : message
}

type InternalUser = {
  id: string
  fullName: string | null
  email: string
  role: string
  position: string | null
  department: { id: string; name: string } | null
  isActive: boolean
  accountDeletedAt: Date | null
  profileImagePath: string | null
  employee?: { profileImageUrl: string | null } | null
}

function participantDto(user: InternalUser) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    position: user.position,
    isActive: user.isActive,
    accountDeletedAt: user.accountDeletedAt,
    department: user.department,
    imageUrl: userImageUrl(user),
  }
}

export function isInternalRole(role: string): role is InternalRole {
  return (internalRoles as readonly string[]).includes(role)
}

async function getInternalUser(
  userId: string,
  tx: Prisma.TransactionClient = getPrisma()!,
) {
  const user = await tx.user.findFirst({
    where: {
      id: userId,
      role: { in: [...internalRoles] },
      isActive: true,
      accountDeletedAt: null,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      position: true,
      isActive: true,
      accountDeletedAt: true,
      department: { select: { id: true, name: true } },
    },
  })
  if (!user || !isInternalRole(user.role))
    throw new ServiceRequestsError(
      403,
      "Only staff and administrators can use internal chat.",
    )
  return user
}

function participantKey(firstId: string, secondId: string) {
  return [firstId, secondId].sort().join(":")
}

function participantWhere(
  userId: string,
): Prisma.InternalConversationWhereInput {
  return {
    OR: [
      { participantOneId: userId },
      { participantTwoId: userId },
      {
        team: {
          department: { employees: { some: { userId } } },
          employees: {
            some: { status: { not: "INACTIVE" }, user: activeStaff, userId },
          },
        },
      },
      {
        kind: "DEPARTMENT_TEAM",
        archivedName: { not: null },
        participants: { some: { userId, user: activeStaff } },
      },
      staffProjectThreadScope(userId),
    ],
  }
}

function otherParticipant(
  conversation: {
    participantOne: InternalUser | null
    participantTwo: InternalUser | null
  },
  userId: string,
) {
  return conversation.participantOne?.id === userId
    ? conversation.participantTwo
    : conversation.participantOne
}

const archivedThreadWhere = {
  OR: [
    { archivedName: { not: null } },
    { project: { status: { in: ["COMPLETED", "CANCELLED"] } } },
  ],
} satisfies Prisma.InternalConversationWhereInput

async function unreadCounts(tx: Prisma.TransactionClient, userId: string) {
  const visible = await tx.internalConversation.findMany({
    where: {
      AND: [
        participantWhere(userId),
        { NOT: archivedThreadWhere },
        { messages: { some: { senderId: { not: userId } } } },
      ],
    },
    select: { id: true },
  })
  if (!visible.length) return new Map<string, number>()
  const rows = await tx.$queryRaw<
    { conversationId: string; unreadCount: number }[]
  >`
    SELECT message."conversationId" AS "conversationId",
      COUNT(message."id")::integer AS "unreadCount"
    FROM "InternalMessage" AS message
    LEFT JOIN "InternalConversationParticipant" AS participant
      ON participant."conversationId" = message."conversationId"
      AND participant."userId" = ${userId}
    WHERE message."senderId" <> ${userId}
      AND message."conversationId" IN (${Prisma.join(visible.map(({ id }) => id))})
      AND (
        participant."readAt" IS NULL OR
        (message."createdAt", message.id) > (participant."readAt", participant."readMessageId")
      )
    GROUP BY message."conversationId"
  `
  return new Map(rows.map((row) => [row.conversationId, row.unreadCount]))
}

function totalUnread(counts: Map<string, number>) {
  return [...counts.values()].reduce((total, count) => total + count, 0)
}

const participantSelect = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  position: true,
  isActive: true,
  accountDeletedAt: true,
  profileImagePath: true,
  employee: { select: { profileImageUrl: true } },
  department: { select: { id: true, name: true } },
} as const

const threadSelect = {
  id: true,
  kind: true,
  archivedName: true,
  participantOne: { select: participantSelect },
  participantTwo: { select: participantSelect },
  team: { select: { id: true, name: true, departmentId: true } },
  project: { select: { id: true, name: true, status: true, clientId: true } },
} satisfies Prisma.InternalConversationSelect

type InternalThread = Prisma.InternalConversationGetPayload<{
  select: typeof threadSelect
}>

function groupDetails(thread: InternalThread) {
  if (thread.kind === "DIRECT") return null
  return {
    kind: thread.kind,
    name: thread.team?.name ?? thread.project?.name ?? thread.archivedName!,
    archived:
      thread.archivedName !== null ||
      thread.project?.status === "COMPLETED" ||
      thread.project?.status === "CANCELLED",
  }
}

function contactCanReceive(user: InternalUser) {
  return (
    user.isActive && user.accountDeletedAt === null && isInternalRole(user.role)
  )
}

async function visibleThread(
  tx: Prisma.TransactionClient,
  userId: string,
  conversationId: string,
) {
  const thread = await tx.internalConversation.findFirst({
    where: { id: conversationId, ...participantWhere(userId) },
    select: threadSelect,
  })
  if (!thread) fail(404, "Internal conversation not found")
  return thread
}

async function threadAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  conversationId: string,
  includeDeliverables = false,
) {
  const thread = await visibleThread(tx, userId, conversationId)
  const group = groupDetails(thread)
  if (!group) {
    const participant = otherParticipant(thread, userId)!
    return {
      conversation: participantDto(participant),
      canSend: contactCanReceive(participant),
    }
  }
  const projectTools =
    includeDeliverables && thread.kind === "PROJECT_STAFF" && thread.project
      ? await staffProjectTools(tx, thread.project.id, userId, group.archived)
      : {}
  return {
    ...projectTools,
    group,
    conversation: {
      fullName: group.name,
      position:
        group.kind === "DEPARTMENT_TEAM" ? "Department team" : "Project staff",
      department: null,
      imageUrl: null,
    },
    archived: group.archived,
    canSend: !group.archived,
  }
}

async function staffProjectTools(
  tx: Prisma.TransactionClient,
  projectId: string,
  userId: string,
  archived: boolean,
) {
  const project = await tx.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      startDate: true,
      workspaceGroupId: true,
      clientId: true,
      request: {
        select: {
          referenceNumber: true,
          service: { select: { name: true } },
          workflow: { select: { requestId: true } },
        },
      },
      staff: {
        where: { employee: { userId, status: "ACTIVE", user: activeStaff } },
        select: { isTeamLead: true },
      },
      _count: { select: { staff: true } },
    },
  })
  const canSubmitDeliverables =
    !archived &&
    Boolean(project.request?.workflow && project.staff[0]) &&
    ["IN_PROGRESS", "CLIENT_REVIEW", "ON_HOLD"].includes(project.status)
  const canShareDeliverables =
    canSubmitDeliverables &&
    canReleaseDeliverables(project.staff[0], project._count.staff)
  return {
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
    canSubmitDeliverables: canSubmitDeliverables && project._count.staff > 1,
    canShareDeliverables,
    deliverables: await projectChatDeliverables(
      tx,
      project.id,
      project.clientId,
      canShareDeliverables,
      project._count.staff === 1,
    ),
  }
}

export async function listInternalContacts(userId: string) {
  await getInternalUser(userId)
  const users = await getPrisma()!.user.findMany({
    where: {
      id: { not: userId },
      role: { in: [...internalRoles] },
      isActive: true,
      accountDeletedAt: null,
    },
    select: participantSelect,
    orderBy: [{ fullName: "asc" }, { email: "asc" }],
  })
  return users.map(participantDto)
}

export async function createInternalConversation(
  userId: string,
  recipientId: string,
) {
  await getInternalUser(userId)
  if (recipientId === userId)
    throw new ServiceRequestsError(
      400,
      "You cannot start an internal chat with yourself.",
    )
  const recipient = await getPrisma()!.user.findFirst({
    where: {
      id: recipientId,
      role: { in: [...internalRoles] },
      isActive: true,
      accountDeletedAt: null,
    },
    select: participantSelect,
  })
  if (!recipient)
    throw new ServiceRequestsError(
      404,
      "That staff or administrator account is unavailable.",
    )
  const key = participantKey(userId, recipientId)
  const [firstId, secondId] = [userId, recipientId].sort()
  const conversation = await getPrisma()!.internalConversation.upsert({
    where: { participantKey: key },
    update: {},
    create: {
      participantKey: key,
      participantOneId: firstId!,
      participantTwoId: secondId!,
      participants: {
        create: [{ userId, readAt: new Date() }, { userId: recipientId }],
      },
    },
    select: { id: true },
  })
  const access = await getInternalConversationAccess(userId, conversation.id)
  return {
    ...conversation,
    ...access,
    messages: [],
    nextCursor: null,
  }
}

export async function listInternalConversations(
  userId: string,
  before?: string,
  archived = false,
) {
  return readTransaction(async (tx) => {
    await getInternalUser(userId, tx)
    const scope = {
      AND: [
        participantWhere(userId),
        archived ? archivedThreadWhere : { NOT: archivedThreadWhere },
      ],
    }
    const boundary = before
      ? await tx.internalConversation.findFirst({
          where: { ...scope, id: before },
          select: { updatedAt: true, id: true },
        })
      : null
    if (before && !boundary)
      throw new ServiceRequestsError(
        400,
        "Invalid internal conversation cursor",
      )
    const rows = await tx.internalConversation.findMany({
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
        ...threadSelect,
        updatedAt: true,
        messages: {
          select: messageSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 31,
    })
    const counts = await unreadCounts(tx, userId)
    const conversations = rows.slice(0, 30).map(({ messages, ...row }) => {
      const group = groupDetails(row)
      return {
        id: row.id,
        updatedAt: row.updatedAt,
        ...(group
          ? { group, participant: null }
          : { participant: participantDto(otherParticipant(row, userId)!) }),
        lastMessage: messages[0] ? messageDto(messages[0]) : null,
        unreadCount: counts.get(row.id) ?? 0,
      }
    })
    return {
      conversations,
      nextCursor: rows.length > 30 ? conversations.at(-1)!.id : null,
      unreadCount: totalUnread(counts),
    }
  })
}

export async function getInternalConversationAccess(
  userId: string,
  conversationId: string,
) {
  return readTransaction(async (tx) => {
    await getInternalUser(userId, tx)
    return threadAccess(tx, userId, conversationId)
  })
}

async function listInternalMessages(
  tx: Prisma.TransactionClient,
  conversationId: string,
  before?: string,
) {
  const boundary = before
    ? await tx.internalMessage.findFirst({
        where: { id: before, conversationId },
        select: { createdAt: true, id: true },
      })
    : null
  if (before && !boundary)
    throw new ServiceRequestsError(400, "Invalid internal message cursor")
  const rows = await tx.internalMessage.findMany({
    where: {
      conversationId,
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
  const hasMore = rows.length > 50
  const messages = rows.slice(0, 50).reverse()
  return {
    messages: messages.map(messageDto),
    nextCursor: hasMore ? messages[0]!.id : null,
  }
}

export async function getInternalConversation(
  userId: string,
  conversationId: string,
  before?: string,
) {
  return readTransaction(async (tx) => {
    await getInternalUser(userId, tx)
    const access = await threadAccess(tx, userId, conversationId, true)
    const history = await listInternalMessages(tx, conversationId, before)
    return { ...access, ...history }
  })
}

export async function markInternalConversationRead(
  userId: string,
  conversationId: string,
  messageId?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "User", userId, "keyShare")
    await lockRows(tx, "InternalConversation", conversationId)
    await getInternalUser(userId, tx)
    await visibleThread(tx, userId, conversationId)
    const message = await tx.internalMessage.findFirst({
      where: { conversationId, id: messageId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, createdAt: true },
    })
    if (!message && messageId)
      throw new ServiceRequestsError(400, "Invalid read marker")
    if (message)
      await tx.$executeRaw`
      INSERT INTO "InternalConversationParticipant" ("conversationId", "userId", "readAt", "readMessageId")
      VALUES (${conversationId}, ${userId}, ${message.createdAt}, ${message.id})
      ON CONFLICT ("conversationId", "userId") DO UPDATE
      SET "readAt" = EXCLUDED."readAt", "readMessageId" = EXCLUDED."readMessageId"
      WHERE "InternalConversationParticipant"."readAt" IS NULL OR
        ("InternalConversationParticipant"."readAt", "InternalConversationParticipant"."readMessageId") <
        (EXCLUDED."readAt", EXCLUDED."readMessageId")
    `
    const counts = await unreadCounts(tx, userId)
    return {
      ok: true,
      unreadCount: totalUnread(counts),
      conversationUnreadCount: counts.get(conversationId) ?? 0,
    }
  })
}

async function requireWritableThread(
  tx: Prisma.TransactionClient,
  userId: string,
  conversationId: string,
) {
  const { project } = await visibleThread(tx, userId, conversationId)
  // Completion takes the project write lock. Serialize the write with that transition.
  await lockRows(tx, "Project", project?.id, "share")
  await lockRows(tx, "User", userId, "keyShare")
  await lockRows(tx, "InternalConversation", conversationId)
  await getInternalUser(userId, tx)
  const access = await threadAccess(tx, userId, conversationId)
  if (!access.canSend)
    fail(
      409,
      "archived" in access && access.archived
        ? "This conversation is archived and read-only."
        : "Messaging is unavailable for this account.",
    )
}

export async function refreshInternalMessages(
  userId: string,
  conversationId: string,
  ids: string[],
) {
  return getPrisma()!.$transaction(
    async (tx) => {
      await getInternalUser(userId, tx)
      await visibleThread(tx, userId, conversationId)
      const messages = await tx.internalMessage.findMany({
        where: { conversationId, id: { in: ids } },
        select: messageSelect,
      })
      return messages.map(messageDto)
    },
    { isolationLevel: "RepeatableRead" },
  )
}

export async function changeInternalMessage(
  userId: string,
  conversationId: string,
  messageId: string,
  body: string | null,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await requireWritableThread(tx, userId, conversationId)
    const message = await tx.internalMessage.findFirst({
      where: { id: messageId, conversationId, senderId: userId },
      select: messageSelect,
    })
    if (!message) fail(404, "Message not found.")
    if (message.deliverable)
      fail(409, "Deliverable cards are managed in Project Workspace.")
    const data = messageChangeData(message, body)
    return data
      ? tx.internalMessage
          .update({
            where: { id: message.id },
            data,
            select: messageSelect,
          })
          .then(messageDto)
      : messageDto(message)
  })
}

export async function sendInternalMessage(
  userId: string,
  conversationId: string,
  body: string,
  clientMessageId: string,
  replyToId?: string,
) {
  return getPrisma()!.$transaction(async (tx) => {
    await requireWritableThread(tx, userId, conversationId)
    const existing = await tx.internalMessage.findUnique({
      where: {
        conversationId_senderId_clientMessageId: {
          conversationId,
          senderId: userId,
          clientMessageId,
        },
      },
      select: messageSelect,
    })
    if (existing) {
      if (
        existing.deliverable ||
        existing.body !== body ||
        existing.replyTo?.id !== replyToId
      )
        throw new ServiceRequestsError(
          409,
          "This message was already sent with different text. Refresh the conversation.",
        )
      return messageDto(existing)
    }
    if (
      replyToId &&
      !(await tx.internalMessage.count({
        where: {
          id: replyToId,
          conversationId,
          deletedAt: null,
          deliverable: { equals: Prisma.DbNull },
        },
      }))
    )
      fail(400, "The message you're replying to is unavailable.")
    await tx.internalConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    })
    const message = await tx.internalMessage.create({
      data: {
        conversationId,
        senderId: userId,
        body,
        clientMessageId,
        replyToId,
      },
      select: messageSelect,
    })
    return messageDto(message)
  })
}
