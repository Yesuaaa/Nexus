import { conversationEvents } from "./conversation-stream.js"
import { conversationTyping } from "./conversation-typing.js"
import { authRateLimit } from "../auth/auth.limiter.js"
import { Router } from "express"
import {
  isMessageBody,
  isOptionalRecordId,
  isRecordId,
  isUuidV4,
  recordIdParam,
} from "../../shared/validation.js"
import { requireAuth } from "../auth/auth.middleware.js"
import { HttpError } from "../../shared/http-error.js"
import { readMessageId } from "../../shared/query/conversation-read.js"
import {
  conversationRealtime,
  type ConversationRealtime,
} from "./request-conversations.realtime.js"
import {
  getConversationAccess,
  getWaitingConversation,
  getConversationStreamAccess,
  listConversations,
  listConversationMessages,
  getConversationMessages,
  markConversationRead,
  sendConversationMessage,
  editConversationMessage,
  deleteConversationMessage,
  deleteArchivedConversation,
  scheduleConversationMeeting,
  updateConversationMeeting,
} from "./request-conversations.service.js"

export function createRequestConversationsRouter(
  realtime: ConversationRealtime = conversationRealtime,
) {
  const router = Router()
  router.use(requireAuth)
  router.post(
    "/:id/typing",
    authRateLimit({ production: 60 }),
    conversationTyping(async (userId, id) => {
      const access = await getConversationAccess(userId, id)
      return { id: access.conversation.id, canSend: access.canSend }
    }, "request-conversation"),
  )
  router.get("/", async (request, response) => {
    const before = request.query.before
    const { view } = request.query
    if (view !== undefined && view !== "active" && view !== "archived")
      return response.status(400).json({ error: "Invalid conversation view" })
    if (!isOptionalRecordId(before))
      return response.status(400).json({ error: "Invalid conversation cursor" })
    response.json(await listConversations(request.auth!.user.id, before, view))
  })
  router.param("id", recordIdParam("Invalid request id"))
  router.param("messageId", recordIdParam("Invalid message id"))
  router.get("/:id", async (request, response) => {
    const id = String(request.params.id)
    const before = request.query.before
    const booking = request.query.booking
    if (!isOptionalRecordId(before))
      return response.status(400).json({ error: "Invalid message cursor" })
    if (!isOptionalRecordId(booking))
      return response.status(400).json({ error: "Invalid booking id" })
    const access = await getConversationAccess(
      request.auth!.user.id,
      id,
      booking,
    ).catch((error: unknown) => {
      if (error instanceof HttpError && error.status === 404) return null
      throw error
    })
    if (!access) {
      const waiting = await getWaitingConversation(request.auth!.user.id, id)
      if (!waiting)
        return response.status(404).json({ error: "Conversation not found" })
      return response.json(waiting)
    }
    const history = await listConversationMessages(
      request.auth!.user.id,
      id,
      before,
    )
    response.json({ ...access, ...history })
  })
  router.post("/:id/meetings", async (request, response) => {
    const meeting = await scheduleConversationMeeting(
      request.auth!.user.id,
      String(request.params.id),
      request.body,
    )
    response.status(201).json({ meeting })
  })
  router.patch("/:id/meetings/:meetingId", async (request, response) => {
    const meetingId = String(request.params.meetingId)
    if (!isRecordId(meetingId))
      return response.status(400).json({ error: "Invalid meeting id" })
    const meeting = await updateConversationMeeting(
      request.auth!.user.id,
      String(request.params.id),
      meetingId,
      request.body,
    )
    response.json({ meeting })
  })
  router.patch("/:id/read", async (request, response) => {
    response.json(
      await markConversationRead(
        request.auth!.user.id,
        String(request.params.id),
        request.auth!.user.role === "USER" ? "USER" : "STAFF",
        readMessageId(request.body),
      ),
    )
  })
  router.delete("/:id", async (request, response) => {
    response.json(
      await deleteArchivedConversation(
        request.auth!.user.id,
        String(request.params.id),
      ),
    )
  })
  router.get("/:id/messages", async (request, response) => {
    const { ids } = request.query
    const messageIds = typeof ids === "string" ? ids.split(",") : []
    if (
      !messageIds.length ||
      messageIds.length > 50 ||
      !messageIds.every(isRecordId)
    )
      return response.status(400).json({ error: "Invalid message IDs" })
    response.json(
      await getConversationMessages(
        request.auth!.user.id,
        String(request.params.id),
        messageIds,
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
        !isUuidV4(input.clientMessageId) ||
        ("bookingId" in input &&
          input.bookingId !== null &&
          !isRecordId(input.bookingId)) ||
        ("replyToId" in input &&
          input.replyToId !== null &&
          !isRecordId(input.replyToId))
      )
        return response.status(400).json({
          error: "Enter a message of 1–4000 characters and a valid message ID",
        })
      const message = await sendConversationMessage(
        request.auth!.user.id,
        String(request.params.id),
        input.body.trim(),
        input.clientMessageId,
        "bookingId" in input && typeof input.bookingId === "string"
          ? input.bookingId
          : null,
        "replyToId" in input && typeof input.replyToId === "string"
          ? input.replyToId
          : null,
      )
      response.status(201).json({ message })
    },
  )
  router.patch("/:id/messages/:messageId", async (request, response) => {
    if (!["USER", "STAFF"].includes(request.auth!.user.role))
      return response.status(403).json({
        error: "Only conversation participants can edit messages",
      })
    const input: unknown = request.body
    if (
      !input ||
      typeof input !== "object" ||
      !("body" in input) ||
      !isMessageBody(input.body)
    )
      return response.status(400).json({
        error: "Enter a message of 1–4000 characters",
      })
    const message = await editConversationMessage(
      request.auth!.user.id,
      String(request.params.id),
      String(request.params.messageId),
      input.body.trim(),
    )
    response.json({ message })
  })
  router.delete("/:id/messages/:messageId", async (request, response) => {
    if (!["USER", "STAFF"].includes(request.auth!.user.role))
      return response.status(403).json({
        error: "Only conversation participants can unsend messages",
      })
    const message = await deleteConversationMessage(
      request.auth!.user.id,
      String(request.params.id),
      String(request.params.messageId),
    )
    response.json({ message })
  })
  router.get(
    "/:id/events",
    conversationEvents(
      (user, id) => getConversationStreamAccess(user.id, id),
      realtime,
    ),
  )
  return router
}
