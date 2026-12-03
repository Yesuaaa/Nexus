import type { RequestHandler } from "express"
import { getPrisma } from "../../lib/db.js"
import { activeAccount } from "../../shared/query/accounts.js"
import { HttpError } from "../../shared/http-error.js"
import { verifyAccessToken } from "../auth/auth.jwt.js"
import {
  conversationRealtime,
  type ConversationRealtime,
  type ConversationTopic,
} from "./request-conversations.realtime.js"

export function conversationEvents(
  authorize: (
    user: { id: string; role: string },
    id: string,
  ) => Promise<{ id: string }>,
  realtime: ConversationRealtime = conversationRealtime,
  topic?: ConversationTopic,
): RequestHandler {
  return async (request, response) => {
    const id = String(request.params.id)
    const { user, sessionId } = request.auth!
    const { id: conversationId } = await authorize(user, id)
    let closed = false
    let headersReady = false
    let release: (() => Promise<void>) | undefined
    let heartbeat: ReturnType<typeof setInterval> | undefined
    let keepAlive: ReturnType<typeof setInterval> | undefined
    let expiry: ReturnType<typeof setTimeout> | undefined
    function close() {
      if (closed) return
      closed = true
      clearInterval(heartbeat)
      clearInterval(keepAlive)
      clearTimeout(expiry)
      void release?.().catch(() => {})
      response.end()
    }
    function event(name: string) {
      if (closed || !headersReady) return
      if (!response.write(`event: ${name}\ndata: {}\n\n`)) close()
    }
    let checking = false
    let pendingChange = false
    let pendingTyping = false
    async function validateAndNotify(name: string) {
      if (closed) return
      if (checking) {
        if (name === "messages-changed") pendingChange = true
        if (name === "typing") pendingTyping = true
        return
      }
      checking = true
      try {
        await verifyAccessToken(request.header("authorization")!.slice(7))
        const session = await getPrisma()!.session.findFirst({
          where: {
            id: sessionId,
            userId: user.id,
            expiresAt: { gt: new Date() },
            user: activeAccount,
          },
          select: { id: true },
        })
        if (!session) {
          event("access-revoked")
          close()
          return
        }
        await authorize(user, id)
        event(name)
      } catch (error) {
        if (error instanceof HttpError && [403, 404].includes(error.status))
          event("access-revoked")
        else {
          event("reconnecting")
          console.error(
            "Conversation stream check failed:",
            conversationId,
            error,
          )
        }
        close()
      } finally {
        checking = false
        if (pendingChange && !closed) {
          pendingChange = false
          void validateAndNotify("messages-changed")
        } else if (pendingTyping && !closed) {
          pendingTyping = false
          void validateAndNotify("typing")
        }
      }
    }
    response.once("close", close)
    try {
      release = await realtime.subscribe(
        conversationId,
        () => {
          void validateAndNotify("messages-changed")
        },
        (connected) => {
          if (!connected && headersReady) {
            event("reconnecting")
            close()
          }
        },
        topic,
        (senderId) => {
          if (senderId !== user.id) void validateAndNotify("typing")
        },
      )
      if (closed) {
        await release()
        return
      }
      // Recheck access after waiting for Supabase before opening the stream.
      await authorize(user, id)
      if (closed) {
        await release()
        return
      }
      response.status(200).set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      })
      response.flushHeaders()
      headersReady = true
      // Keep the proxy socket active even while a database access check is slow.
      // Comments carry no private data and do not replace authorization checks.
      keepAlive = setInterval(() => {
        if (!closed && !response.write(": keep-alive\n\n")) close()
      }, 10_000)
      event("connected")
      // Resync after subscribing to cover messages written during the handshake.
      event("messages-changed")
      heartbeat = setInterval(() => {
        void validateAndNotify("heartbeat")
      }, 15_000)
      // Bound every stream; reconnect uses the shared automatic token refresh.
      expiry = setTimeout(close, 55_000)
    } catch (error) {
      response.removeListener("close", close)
      closed = true
      await release?.()
      throw error
    }
  }
}
