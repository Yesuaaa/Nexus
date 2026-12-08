import { safeLog } from "../../shared/safe-logger.js"
import { requestId } from "../../shared/request-context.js"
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
  ) => Promise<{ id: string; canSeeStaffMessages?: boolean }>,
  realtime: ConversationRealtime = conversationRealtime,
  topic?: ConversationTopic,
): RequestHandler {
  return async (request, response) => {
    const id = String(request.params.id)
    const { user, sessionId } = request.auth!
    const { id: conversationId, canSeeStaffMessages } = await authorize(
      user,
      id,
    )
    let closed = false
    let headersReady = false
    let release: (() => Promise<void>) | undefined
    let releaseAccess: (() => Promise<void>) | undefined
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
      void releaseAccess?.().catch(() => {})
      response.end()
    }
    function event(name: string) {
      if (closed || !headersReady) return
      if (!response.write(`event: ${name}\ndata: {}\n\n`)) close()
    }
    let checking = false
    type Update =
      | "messages-changed"
      | "staff-messages-changed"
      | "typing"
      | "access-changed"
    const pending = new Set<Update>()
    async function validateAndNotify(name: Update | "heartbeat") {
      if (closed) return
      if (checking) {
        if (name !== "heartbeat") pending.add(name)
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
        const access = await authorize(user, id)
        if (
          (name !== "access-changed" || topic === "inquiry-inbox") &&
          (name !== "staff-messages-changed" || access.canSeeStaffMessages)
        )
          event(
            name === "staff-messages-changed" || name === "access-changed"
              ? "messages-changed"
              : name,
          )
      } catch (error) {
        if (error instanceof HttpError && [403, 404].includes(error.status))
          event("access-revoked")
        else {
          event("reconnecting")
          safeLog(
            "error",
            "conversation.stream_check_failed",
            { requestId: requestId(response), conversationId },
            error,
          )
        }
        close()
      } finally {
        checking = false
        const next = pending.values().next().value
        if (next && !closed) {
          pending.delete(next)
          void validateAndNotify(next)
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
        canSeeStaffMessages
          ? () => void validateAndNotify("staff-messages-changed")
          : undefined,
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
      }, 5_000)
      // Bound every stream; reconnect uses the shared automatic token refresh.
      expiry = setTimeout(close, 55_000)
      void realtime
        .subscribeAccess?.(
          user.id,
          () => void validateAndNotify("access-changed"),
        )
        .then(async (unsubscribe) => {
          if (closed) {
            await unsubscribe()
            return
          }
          releaseAccess = unsubscribe
          // Cover a change committed before the access channel finished joining.
          void validateAndNotify("access-changed")
        })
        .catch(() => {
          // The heartbeat still checks access if this channel is unavailable.
        })
    } catch (error) {
      response.removeListener("close", close)
      closed = true
      await release?.()
      throw error
    }
  }
}
