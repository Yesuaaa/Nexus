import { Router } from "express"
import {
  isMessageBody,
  isOptionalRecordId,
  isRecordId,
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
import {
  createInternalConversation,
  getInternalConversation,
  listInternalContacts,
  listInternalConversations,
  markInternalConversationRead,
  sendInternalMessage,
  changeInternalMessage,
  refreshInternalMessages,
  isInternalRole,
  getInternalConversationAccess,
} from "./internal-conversations.service.js"

export const internalConversationsRouter = Router()
internalConversationsRouter.use(requireAuth)
internalConversationsRouter.use((request, response, next) => {
  if (!isInternalRole(request.auth!.user.role))
    return response
      .status(403)
      .json({ error: "Only staff and administrators can use internal chat." })
  next()
})

internalConversationsRouter.get("/contacts", async (request, response) => {
  response.json(await listInternalContacts(request.auth!.user.id))
})

internalConversationsRouter.get("/", async (request, response) => {
  const before = request.query.before
  if (!isOptionalRecordId(before))
    return response
      .status(400)
      .json({ error: "Invalid internal conversation cursor" })
  response.json(
    await listInternalConversations(
      request.auth!.user.id,
      before,
      request.query.view === "archived",
    ),
  )
})

internalConversationsRouter.post("/", async (request, response) => {
  const input: unknown = request.body
  if (
    !input ||
    typeof input !== "object" ||
    !("recipientId" in input) ||
    !isRecordId(input.recipientId)
  )
    return response
      .status(400)
      .json({ error: "Choose a staff or administrator account." })
  response
    .status(201)
    .json(
      await createInternalConversation(
        request.auth!.user.id,
        input.recipientId,
      ),
    )
})

internalConversationsRouter.param(
  "id",
  recordIdParam("Invalid internal conversation id"),
)
internalConversationsRouter.post(
  "/:id/typing",
  authRateLimit(60),
  conversationTyping(async (userId, id) => {
    const access = await getInternalConversationAccess(userId, id)
    return { id, canSend: access.canSend }
  }, "internal-conversation"),
)
internalConversationsRouter.get(
  "/:id/events",
  conversationEvents(
    async (user, id) => {
      await getInternalConversationAccess(user.id, id)
      return { id }
    },
    undefined,
    "internal-conversation",
  ),
)

internalConversationsRouter.get("/:id", async (request, response) => {
  const before = request.query.before
  if (!isOptionalRecordId(before))
    return response
      .status(400)
      .json({ error: "Invalid internal message cursor" })
  response.json(
    await getInternalConversation(
      request.auth!.user.id,
      String(request.params.id),
      before,
    ),
  )
})

internalConversationsRouter.patch("/:id/read", async (request, response) => {
  response.json(
    await markInternalConversationRead(
      request.auth!.user.id,
      String(request.params.id),
      readMessageId(request.body),
    ),
  )
})

internalConversationsRouter.post("/:id/messages", async (request, response) => {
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
  const message = await sendInternalMessage(
    request.auth!.user.id,
    String(request.params.id),
    input.body.trim(),
    input.clientMessageId,
    parseReplyTarget(input),
  )
  response.status(201).json({ message })
})

registerMessageActions(internalConversationsRouter, {
  refresh: (actor, id, ids) => refreshInternalMessages(actor.id, id, ids),
  change: (actor, id, messageId, body) =>
    changeInternalMessage(actor.id, id, messageId, body),
})
