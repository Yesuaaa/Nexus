import type { RequestHandler } from "express"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import type { ConversationTopic } from "./request-conversations.realtime.js"

export function conversationTyping(
  authorize: (
    userId: string,
    id: string,
  ) => Promise<{ id: string; canSend: boolean }>,
  topic: ConversationTopic,
): RequestHandler {
  return async (request, response) => {
    const userId = request.auth!.user.id
    const { id, canSend } = await authorize(userId, String(request.params.id))
    if (!canSend) fail(409, "Messaging is unavailable.")
    const [available] = await getPrisma()!.$queryRaw<{ available: boolean }[]>`
      SELECT to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NOT NULL AS available
    `
    if (available?.available) {
      await getPrisma()!.$executeRaw`
        SELECT realtime.send(jsonb_build_object('senderId', ${userId}::text),
          'typing', ${`${topic}:${id}`}, true)
      `
    }
    response.status(204).end()
  }
}
