import { Router, type RequestHandler } from "express"
import { fail } from "../../shared/http-error.js"
import { getPrisma } from "../../lib/db.js"
import { authRateLimit } from "../auth/auth.limiter.js"
import {
  isMessageBody,
  isOptionalRecordId,
  isRecordId,
  isUuidV4,
  recordIdParam,
} from "../../shared/validation.js"
import { requireAuth } from "../auth/auth.middleware.js"
import { conversationEvents } from "../request-conversations/conversation-stream.js"
import type { ConversationRealtime } from "../request-conversations/request-conversations.realtime.js"
import {
  getInquiryHistory,
  getInquiryStreamAccess,
  getInquiryUnread,
  listInquiries,
  listInquiryServices,
  markInquiryRead,
  sendInquiryMessage,
} from "./inquiry-conversations.service.js"

function inquiryAddress(params: Record<string, unknown>) {
  return typeof params.serviceId === "string"
    ? { serviceId: params.serviceId }
    : { id: String(params.id) }
}

export function createInquiryConversationsRouter(
  realtime?: ConversationRealtime,
) {
  const router = Router()
  router.use(requireAuth)
  router.use((request, _response, next) => {
    const user = request.auth!.user
    if (user.role !== "USER" && user.role !== "STAFF")
      fail(403, "Inquiry Chat is available to clients and department heads.")
    next()
  })
  router.param("id", recordIdParam("Invalid inquiry conversation ID."))
  router.param("serviceId", recordIdParam("Invalid service ID."))

  router.get("/services", async (request, response) => {
    response.json(await listInquiryServices(request.auth!.user))
  })
  router.get("/unread", async (request, response) => {
    response.json(await getInquiryUnread(request.auth!.user))
  })
  router.get("/", async (request, response) => {
    const { before, q } = request.query
    if (!isOptionalRecordId(before)) fail(400, "Invalid inquiry cursor.")
    if (q !== undefined && (typeof q !== "string" || q.length > 200))
      fail(400, "Invalid inquiry search.")
    response.json(await listInquiries(request.auth!.user, before, q?.trim()))
  })

  const history: RequestHandler = async (request, response) => {
    const { before } = request.query
    if (!isOptionalRecordId(before)) fail(400, "Invalid message cursor.")
    response.json(
      await getInquiryHistory(
        request.auth!.user,
        inquiryAddress(request.params),
        before,
      ),
    )
  }
  const send: RequestHandler = async (request, response) => {
    const input: unknown = request.body
    if (
      !input ||
      typeof input !== "object" ||
      !("body" in input) ||
      !isMessageBody(input.body) ||
      !("clientMessageId" in input) ||
      !isUuidV4(input.clientMessageId)
    )
      fail(400, "Enter a message of 1–4000 characters with a valid message ID.")
    response
      .status(201)
      .json(
        await sendInquiryMessage(
          request.auth!.user,
          inquiryAddress(request.params),
          input.body.trim(),
          input.clientMessageId,
        ),
      )
  }
  router.get("/services/:serviceId", history)
  router.post("/services/:serviceId/messages", send)
  router.get("/:id", history)
  router.post("/:id/messages", send)
  router.post("/:id/typing", authRateLimit(60), async (request, response) => {
    const id = String(request.params.id)
    await getInquiryStreamAccess(request.auth!.user, id)
    const [available] = await getPrisma()!.$queryRaw<{ available: boolean }[]>`
      SELECT to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL AS available
    `
    if (available?.available) {
      await getPrisma()!.$executeRaw`
        SELECT realtime.send(
          jsonb_build_object('senderId', ${request.auth!.user.id}::text),
          'typing', ${`inquiry-conversation:${id}`}, true
        )
      `
    }
    response.status(204).end()
  })
  router.patch("/:id/read", async (request, response) => {
    const input: unknown = request.body
    if (
      !input ||
      typeof input !== "object" ||
      !("messageId" in input) ||
      !isRecordId(input.messageId)
    )
      fail(400, "Invalid read marker.")
    response.json(
      await markInquiryRead(
        request.auth!.user,
        String(request.params.id),
        input.messageId,
      ),
    )
  })
  router.get(
    "/:id/events",
    conversationEvents(
      getInquiryStreamAccess,
      realtime,
      "inquiry-conversation",
    ),
  )
  return router
}
