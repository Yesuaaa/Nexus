import type { Router } from "express"
import { fail } from "../http-error.js"
import { isMessageBody, isRecordId, recordIdParam } from "../validation.js"

export const messageActionSelect = {
  editedAt: true,
  deletedAt: true,
  purgeAt: true,
  replyTo: {
    select: {
      id: true,
      body: true,
      deletedAt: true,
      sender: { select: { id: true, fullName: true } },
    },
  },
} as const

export function parseReplyTarget(input: object): string | undefined {
  if (!("replyToId" in input) || input.replyToId === null) return
  if (!isRecordId(input.replyToId)) fail(400, "Invalid reply target.")
  return input.replyToId
}

export function messageChangeData(
  message: { createdAt: Date; deletedAt: Date | null; body: string | null },
  body: string | null,
) {
  if (message.deletedAt) {
    if (body === null) return null
    fail(409, "Deleted messages cannot be edited.")
  }
  const now = new Date()
  const windowMs = body === null ? 2 * 60_000 : 15 * 60_000
  if (now.getTime() - message.createdAt.getTime() >= windowMs)
    fail(
      409,
      body === null
        ? "Messages can be unsent for 2 minutes."
        : "Messages can be edited for 15 minutes.",
    )
  return body === null
    ? {
        body: null,
        deletedAt: now,
        purgeAt: new Date(now.getTime() + 30 * 86_400_000),
      }
    : { body, editedAt: body === message.body ? undefined : now }
}

type Actor = { id: string; role: string }

export function registerMessageActions(
  router: Router,
  handlers: {
    refresh: (actor: Actor, id: string, ids: string[]) => Promise<unknown[]>
    change: (
      actor: Actor,
      id: string,
      messageId: string,
      body: string | null,
    ) => Promise<unknown>
  },
) {
  router.param("messageId", recordIdParam("Invalid message ID."))
  router.get("/:id/messages", async (request, response) => {
    const ids =
      typeof request.query.ids === "string" ? request.query.ids.split(",") : []
    if (!ids.length || ids.length > 50 || !ids.every(isRecordId))
      fail(400, "Invalid message IDs.")
    response.json({
      messages: await handlers.refresh(
        request.auth!.user,
        String(request.params.id),
        ids,
      ),
    })
  })
  router.patch("/:id/messages/:messageId", async (request, response) => {
    const input: unknown = request.body
    if (
      !input ||
      typeof input !== "object" ||
      !("body" in input) ||
      !isMessageBody(input.body)
    )
      fail(400, "Enter a message of 1–4000 characters.")
    response.json({
      message: await handlers.change(
        request.auth!.user,
        String(request.params.id),
        String(request.params.messageId),
        input.body.trim(),
      ),
    })
  })
  router.delete("/:id/messages/:messageId", async (request, response) => {
    response.json({
      message: await handlers.change(
        request.auth!.user,
        String(request.params.id),
        String(request.params.messageId),
        null,
      ),
    })
  })
}
