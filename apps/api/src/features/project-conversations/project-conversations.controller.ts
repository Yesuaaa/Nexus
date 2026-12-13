import { Router } from "express"
import {
  isMessageBody,
  isOptionalRecordId,
  isUuidV4,
  recordIdParam,
} from "../../shared/validation.js"
import { requireAuth } from "../auth/auth.middleware.js"
import {
  parseReplyTarget,
  registerMessageActions,
} from "../../shared/query/message-actions.js"
import { readMessageId } from "../../shared/query/conversation-read.js"
import { authRateLimit } from "../auth/auth.limiter.js"
import { conversationTyping } from "../request-conversations/conversation-typing.js"
import { conversationEvents } from "../request-conversations/conversation-stream.js"
import type { ConversationRealtime } from "../request-conversations/request-conversations.realtime.js"
import {
  getProjectConversation,
  getProjectConversationStreamAccess,
  listProjectConversations,
  markProjectConversationRead,
  sendProjectMessage,
  sendProjectAttachment,
  getProjectAttachment,
  changeProjectMessage,
  refreshProjectMessages,
  scheduleProjectMeeting,
  updateProjectMeeting,
  prepareProjectBalancePayment,
  sendProjectBalanceReminder,
} from "./project-conversations.service.js"

export function createProjectConversationsRouter(
  realtime?: ConversationRealtime,
) {
  const router = Router()
  router.use(requireAuth)
  router.use((request, response, next) => {
    if (!["USER", "STAFF"].includes(request.auth!.user.role))
      return response.status(403).json({
        error: "Project chat is available to clients and assigned staff.",
      })
    next()
  })
  router.param("id", recordIdParam("Invalid project ID"))
  router.param("meetingId", recordIdParam("Invalid meeting ID"))
  router.param("messageId", recordIdParam("Invalid message ID"))
  router.post(
    "/:id/typing",
    authRateLimit(60),
    conversationTyping(async (userId, id) => {
      const access = await getProjectConversation(userId, id)
      return { id, canSend: access.canSend }
    }, "project-conversation"),
  )
  router.get(
    "/:id/events",
    conversationEvents(
      (user, id) => getProjectConversationStreamAccess(user.id, id),
      realtime,
      "project-conversation",
    ),
  )
  router.use((request, response, next) => {
    if (!isOptionalRecordId(request.query.before))
      return response.status(400).json({ error: "Invalid conversation cursor" })
    next()
  })
  router.get("/", async (request, response) => {
    response.json(
      await listProjectConversations(
        request.auth!.user.id,
        request.query.view === "archived",
        request.query.before as string | undefined,
      ),
    )
  })
  router.get("/:id", async (request, response) => {
    response.json(
      await getProjectConversation(
        request.auth!.user.id,
        String(request.params.id),
        request.query.before as string | undefined,
      ),
    )
  })
  router.patch("/:id/read", async (request, response) => {
    response.json(
      await markProjectConversationRead(
        request.auth!.user.id,
        String(request.params.id),
        readMessageId(request.body),
      ),
    )
  })
  router.post(
    "/:id/balance-payment",
    authRateLimit(30),
    async (request, response) => {
      response.json(
        await prepareProjectBalancePayment(
          request.auth!.user.id,
          String(request.params.id),
        ),
      )
    },
  )
  router.post(
    "/:id/balance-reminder",
    authRateLimit(30),
    async (request, response) => {
      const clientMessageId: unknown = request.body?.clientMessageId
      if (!isUuidV4(clientMessageId))
        return response.status(400).json({ error: "Invalid reminder ID" })
      const message = await sendProjectBalanceReminder(
        request.auth!.user.id,
        String(request.params.id),
        clientMessageId,
      )
      response.json({ message })
    },
  )
  router.post("/:id/messages", async (request, response) => {
    const input: unknown = request.body
    if (
      !input ||
      typeof input !== "object" ||
      !("body" in input) ||
      !isMessageBody(input.body) ||
      !("clientMessageId" in input) ||
      !isUuidV4(input.clientMessageId)
    )
      return response.status(400).json({
        error: "Enter a message of 1–4000 characters and a valid message ID",
      })
    const message = await sendProjectMessage(
      request.auth!.user.id,
      String(request.params.id),
      input.body.trim(),
      input.clientMessageId,
      parseReplyTarget(input),
    )
    response.status(201).json({ message })
  })
  router.post(
    "/:id/attachments",
    authRateLimit(30),
    async (request, response) => {
      const message = await sendProjectAttachment(
        request.auth!.user.id,
        String(request.params.id),
        request.body,
      )
      response.status(201).json({ message })
    },
  )
  router.get(
    "/:id/messages/:messageId/attachment",
    async (request, response) => {
      const file = await getProjectAttachment(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.messageId),
      )
      response
        .set({
          "Content-Type": file.mimeType,
          "Content-Length": String(file.size),
          "X-Content-Type-Options": "nosniff",
        })
        .attachment(file.name)
        .send(Buffer.from(file.data))
    },
  )
  router.post("/:id/meetings", authRateLimit(30), async (request, response) => {
    const meeting = await scheduleProjectMeeting(
      request.auth!.user.id,
      String(request.params.id),
      request.body,
    )
    response.status(201).json({ meeting })
  })
  router.patch(
    "/:id/meetings/:meetingId",
    authRateLimit(30),
    async (request, response) => {
      const meeting = await updateProjectMeeting(
        request.auth!.user.id,
        String(request.params.id),
        String(request.params.meetingId),
        request.body,
      )
      response.json({ meeting })
    },
  )
  registerMessageActions(router, {
    refresh: (actor, id, ids) => refreshProjectMessages(actor.id, id, ids),
    change: (actor, id, messageId, body) =>
      changeProjectMessage(actor.id, id, messageId, body),
  })
  return router
}
