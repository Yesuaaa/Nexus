import { createHash } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { isPrismaCode } from "../../lib/errors.js"
import { fail } from "../../shared/http-error.js"
import {
  messageActionSelect,
  messageChangeData,
} from "../../shared/query/message-actions.js"
import {
  activeAccount,
  activeDepartmentHead,
  activeStaff,
} from "../../shared/query/accounts.js"

type Actor = { id: string; role: string }
type Address = { id: string } | { serviceId: string }
type Tx = Prisma.TransactionClient

const activeClient = { ...activeAccount, role: "USER" } as const
const messageSelect = {
  id: true,
  body: true,
  clientMessageId: true,
  createdAt: true,
  ...messageActionSelect,
  sender: { select: { id: true, fullName: true } },
} as const satisfies Prisma.InquiryMessageSelect

const serviceSelect = {
  id: true,
  name: true,
  isActive: true,
  departments: { where: { head: activeStaff }, select: { id: true }, take: 1 },
} as const satisfies Prisma.ServiceSelect
const conversationSelect = {
  id: true,
  updatedAt: true,
  service: { select: serviceSelect },
  client: {
    select: {
      id: true,
      fullName: true,
      isActive: true,
      accountDeletedAt: true,
      role: true,
    },
  },
} as const satisfies Prisma.InquiryConversationSelect

function scope(actor: Actor): Prisma.InquiryConversationWhereInput {
  if (actor.role === "USER")
    return { client: { id: actor.id, ...activeClient } }
  return { service: { departments: { some: activeDepartmentHead(actor.id) } } }
}

type Conversation = Prisma.InquiryConversationGetPayload<{
  select: typeof conversationSelect
}>

function enabledClient(client: Conversation["client"]) {
  return (
    client.isActive &&
    client.accountDeletedAt === null &&
    client.role === "USER"
  )
}

function details(row: Conversation) {
  const { id, name, isActive, departments } = row.service
  return {
    id: row.id,
    service: { id, name, isActive },
    client: { id: row.client.id, fullName: row.client.fullName },
    canSend: isActive && enabledClient(row.client),
    hasResponders: departments.length > 0,
  }
}

async function readTransaction<T>(work: (tx: Tx) => Promise<T>) {
  return getPrisma()!.$transaction(work, { isolationLevel: "RepeatableRead" })
}

async function writeTransaction<T>(work: (tx: Tx) => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await getPrisma()!.$transaction(work, {
        isolationLevel: "Serializable",
      })
    } catch (error) {
      if (
        attempt >= 3 ||
        (!isPrismaCode(error, "P2002") && !isPrismaCode(error, "P2034"))
      )
        throw error
    }
  }
}

function clientOnly(actor: Actor) {
  if (actor.role !== "USER") fail(403, "Only clients can start an inquiry.")
}

async function findConversation(tx: Tx, actor: Actor, address: Address) {
  if ("serviceId" in address) clientOnly(actor)
  return tx.inquiryConversation.findFirst({
    where: { AND: [address, scope(actor)] },
    select: conversationSelect,
  })
}

async function activeService(tx: Tx, actor: Actor, serviceId: string) {
  const client = await tx.user.findFirst({
    where: { id: actor.id, ...activeClient },
    select: { id: true, fullName: true },
  })
  if (!client) fail(403, "Only clients can start an inquiry.")
  const service = await tx.service.findFirst({
    where: { id: serviceId, isActive: true },
    select: serviceSelect,
  })
  if (!service) fail(404, "This service is unavailable.")
  return { client, service }
}

export function listInquiryServices(actor: Actor) {
  clientOnly(actor)
  return getPrisma()!.service.findMany({
    where: {
      isActive: true,
      inquiryConversations: { none: { clientId: actor.id } },
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  })
}

// Match the current account and service routing rules in scope(). The query
// returns counts only for visible threads, including before pagination.
async function unreadCounts(tx: Tx, actor: Actor) {
  const audience =
    actor.role === "USER"
      ? Prisma.sql`viewer."role" = 'USER' AND conversation."clientId" = viewer.id`
      : Prisma.sql`viewer."role" = 'STAFF' AND EXISTS (
      SELECT 1 FROM "Department" AS department
      JOIN "_ServiceDepartments" AS assignment ON assignment."A" = department.id
      WHERE department."headId" = viewer.id AND assignment."B" = conversation."serviceId"
    )`
  const counts = await tx.$queryRaw<{ id: string; count: number }[]>`
    SELECT conversation.id, COUNT(*)::integer AS count
    FROM "User" AS viewer
    JOIN "InquiryConversation" AS conversation ON ${audience}
    LEFT JOIN "InquiryConversationRead" AS marker
      ON marker."conversationId" = conversation.id AND marker."userId" = viewer.id
    JOIN "InquiryMessage" AS message ON message."conversationId" = conversation.id
      AND message."senderId" <> viewer.id
      AND (marker."readAt" IS NULL OR message."createdAt" > marker."readAt")
    WHERE viewer.id = ${actor.id} AND viewer."isActive" AND viewer."accountDeletedAt" IS NULL
    GROUP BY conversation.id
  `
  return {
    byId: new Map(counts.map(({ id, count }) => [id, count])),
    unreadCount: counts.reduce((total, row) => total + row.count, 0),
  }
}

export async function getInquiryUnread(actor: Actor) {
  const { unreadCount } = await unreadCounts(getPrisma()!, actor)
  return { unreadCount }
}

export function listInquiries(actor: Actor, before?: string, search?: string) {
  return readTransaction(async (tx) => {
    const where = scope(actor)
    const [boundaryId, timestamp] = before?.split(".") ?? []
    const boundary = before
      ? await tx.inquiryConversation.findFirst({
          where: { AND: [where, { id: boundaryId }] },
          select: { id: true, updatedAt: true },
        })
      : null
    if (before && !boundary) fail(400, "Invalid inquiry cursor.")
    if (boundary && timestamp) {
      const date = new Date(Number(timestamp))
      if (Number.isNaN(date.getTime())) fail(400, "Invalid inquiry cursor.")
      boundary.updatedAt = date
    }
    const nameMatch = { contains: search, mode: "insensitive" } as const
    const rows = await tx.inquiryConversation.findMany({
      where: {
        AND: [
          where,
          ...(search
            ? [
                {
                  OR: [
                    { service: { name: nameMatch } },
                    ...(actor.role === "STAFF"
                      ? [{ client: { fullName: nameMatch } }]
                      : []),
                  ],
                },
              ]
            : []),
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
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { body: true, createdAt: true },
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 31,
    })
    const counts = await unreadCounts(tx, actor)
    return {
      conversations: rows.slice(0, 30).map((row) => ({
        ...details(row),
        id: row.id,
        lastMessage: row.messages[0] ?? null,
        unreadCount: counts.byId.get(row.id) ?? 0,
      })),
      nextCursor:
        rows.length > 30
          ? `${rows[29]!.id}.${rows[29]!.updatedAt.getTime()}`
          : null,
      unreadCount: counts.unreadCount,
    }
  })
}

export function getInquiryHistory(
  actor: Actor,
  address: Address,
  before?: string,
) {
  return readTransaction(async (tx) => {
    const row = await findConversation(tx, actor, address)
    if (!row) {
      if (!("serviceId" in address))
        fail(404, "Inquiry conversation not found.")
      if (before) fail(400, "Invalid message cursor.")
      const { client, service } = await activeService(
        tx,
        actor,
        address.serviceId,
      )
      return {
        id: null,
        service: { id: service.id, name: service.name, isActive: true },
        client,
        canSend: true,
        hasResponders: service.departments.length > 0,
        messages: [],
        nextCursor: null,
      }
    }
    const boundary = before
      ? await tx.inquiryMessage.findFirst({
          where: { id: before, conversationId: row.id },
          select: { createdAt: true },
        })
      : null
    if (before && !boundary) fail(400, "Invalid message cursor.")
    const messages = await tx.inquiryMessage.findMany({
      where: {
        conversationId: row.id,
        createdAt: boundary ? { lt: boundary.createdAt } : undefined,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: messageSelect,
      take: 51,
    })
    return {
      ...details(row),
      messages: messages.slice(0, 50).reverse(),
      nextCursor: messages.length > 50 ? messages[49]!.id : null,
    }
  })
}

export function refreshInquiryMessages(
  actor: Actor,
  id: string,
  ids: string[],
) {
  return readTransaction(async (tx) => {
    const row = await findConversation(tx, actor, { id })
    if (!row) fail(404, "Inquiry conversation not found.")
    return tx.inquiryMessage.findMany({
      where: { conversationId: row.id, id: { in: ids } },
      select: messageSelect,
    })
  })
}

function inquiryBodyDigest(body: string) {
  return createHash("sha256").update(body).digest("hex")
}

export function changeInquiryMessage(
  actor: Actor,
  id: string,
  messageId: string,
  body: string | null,
) {
  return writeTransaction(async (tx) => {
    const row = await findConversation(tx, actor, { id })
    if (!row) fail(404, "Inquiry conversation not found.")
    if (!details(row).canSend) fail(409, "This inquiry is read-only.")
    const saved = await tx.inquiryMessage.findFirst({
      where: { id: messageId, conversationId: row.id, senderId: actor.id },
      select: { ...messageSelect, originalBodyDigest: true },
    })
    if (!saved) fail(404, "Message not found.")
    const { originalBodyDigest, ...message } = saved
    const data = messageChangeData(message, body)
    if (!data) return message
    // Keep enough of the original send to validate retries after an edit or unsend.
    const digest =
      originalBodyDigest === null &&
      message.editedAt === null &&
      message.body !== null &&
      message.body !== body
        ? inquiryBodyDigest(message.body)
        : undefined
    return tx.inquiryMessage.update({
      where: { id: message.id },
      data: { ...data, originalBodyDigest: digest },
      select: messageSelect,
    })
  })
}

export function sendInquiryMessage(
  actor: Actor,
  address: Address,
  body: string,
  clientMessageId: string,
  replyToId?: string,
) {
  return writeTransaction(async (tx) => {
    const row = await findConversation(tx, actor, address)
    if (row) {
      const saved = await tx.inquiryMessage.findUnique({
        where: {
          conversationId_senderId_clientMessageId: {
            conversationId: row.id,
            senderId: actor.id,
            clientMessageId,
          },
        },
        select: {
          ...messageSelect,
          originalReplyId: true,
          originalBodyDigest: true,
        },
      })
      if (saved) {
        const { originalReplyId, originalBodyDigest, ...message } = saved
        const matchesBody =
          originalBodyDigest === null
            ? message.body === body
            : originalBodyDigest === inquiryBodyDigest(body)
        if (!matchesBody || (originalReplyId ?? undefined) !== replyToId)
          fail(409, "This message ID was already used with different text.")
        return { id: row.id, message }
      }
    }
    if (
      replyToId &&
      (!row ||
        !(await tx.inquiryMessage.count({
          where: { id: replyToId, conversationId: row.id, deletedAt: null },
        })))
    )
      fail(400, "The message you're replying to is unavailable.")

    let id: string
    // Writes serialize on the conversation row. Give each message a distinct
    // timestamp so both the history cursor and personal read marker are stable.
    const createdAt = new Date(
      Math.max(Date.now(), (row?.updatedAt.getTime() ?? 0) + 1),
    )
    if (row) {
      if (!details(row).canSend) fail(409, "This inquiry is read-only.")
      id = row.id
      await tx.inquiryConversation.update({
        where: { id },
        data: { updatedAt: createdAt },
      })
    } else {
      if (!("serviceId" in address))
        fail(404, "Inquiry conversation not found.")
      await activeService(tx, actor, address.serviceId)
      const created = await tx.inquiryConversation.create({
        data: {
          serviceId: address.serviceId,
          clientId: actor.id,
          updatedAt: createdAt,
        },
        select: { id: true },
      })
      id = created.id
    }
    const message = await tx.inquiryMessage.create({
      data: {
        conversationId: id,
        senderId: actor.id,
        clientMessageId,
        body,
        createdAt,
        replyToId,
        originalReplyId: replyToId,
      },
      select: messageSelect,
    })
    return { id, message }
  })
}

export function markInquiryRead(actor: Actor, id: string, messageId: string) {
  return writeTransaction(async (tx) => {
    const row = await findConversation(tx, actor, { id })
    if (!row) fail(404, "Inquiry conversation not found.")
    const message = await tx.inquiryMessage.findFirst({
      where: { id: messageId, conversationId: id },
      select: { createdAt: true },
    })
    if (!message) fail(400, "Invalid read marker.")
    await tx.$executeRaw`
      INSERT INTO "InquiryConversationRead" ("conversationId", "userId", "readAt")
      VALUES (${id}, ${actor.id}, ${message.createdAt})
      ON CONFLICT ("conversationId", "userId") DO UPDATE
      SET "readAt" = GREATEST("InquiryConversationRead"."readAt", EXCLUDED."readAt")
    `
    const counts = await unreadCounts(tx, actor)
    return {
      unreadCount: counts.unreadCount,
      conversationUnreadCount: counts.byId.get(id) ?? 0,
    }
  })
}

export async function getInquiryStreamAccess(actor: Actor, id: string) {
  const row = await getPrisma()!.inquiryConversation.findFirst({
    where: { AND: [{ id }, scope(actor)] },
    select: { id: true },
  })
  if (!row) fail(404, "Inquiry conversation not found.")
  return row
}
