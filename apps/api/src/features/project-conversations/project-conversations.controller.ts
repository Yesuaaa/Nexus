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
  changeProjectMessage,
  refreshProjectMessages,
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
  router.post(
    "/:id/typing",
    authRateLimit({ production: 60 }),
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
    "/:id/messages",
    authRateLimit({ production: 60, development: 300 }),
    async (request, response) => {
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
    },
  )
  registerMessageActions(router, {
    refresh: (actor, id, ids) => refreshProjectMessages(actor.id, id, ids),
    change: (actor, id, messageId, body) =>
      changeProjectMessage(actor.id, id, messageId, body),
  })
  return router
}
