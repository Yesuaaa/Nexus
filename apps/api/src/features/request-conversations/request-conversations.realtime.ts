import {
  createClient,
  type RealtimeChannel,
  type SupabaseClient,
} from "@supabase/supabase-js"
import { ServiceRequestsError } from "../service-requests/service-requests.service.js"

export type ConversationTopic =
  | "request-conversation"
  | "inquiry-conversation"
  | "inquiry-inbox"
  | "internal-conversation"
  | "project-conversation"
  | "conversation-access"

export interface ConversationRealtime {
  subscribe(
    requestId: string,
    onChange: () => void,
    onStatus: (connected: boolean) => void,
    topic?: ConversationTopic,
    onTyping?: (senderId: string) => void,
    onStaffChange?: () => void,
  ): Promise<() => Promise<void>>
  subscribeAccess?(
    userId: string,
    onChange: () => void,
  ): Promise<() => Promise<void>>
  shutdown?(): Promise<void>
}

type Listener = {
  onChange: () => void
  onStatus: (connected: boolean) => void
  onTyping?: (senderId: string) => void
  onStaffChange?: () => void
}
type Room = {
  channel: RealtimeChannel
  listeners: Set<Listener>
  ready: Promise<void>
  connected: boolean
  closing?: Promise<void>
}

// One Supabase connection per API process, with one channel per open conversation.
// Only the server uses the privileged key. Browsers receive authenticated SSE.
export function createConversationRealtime(): ConversationRealtime {
  let client: SupabaseClient | undefined
  const rooms = new Map<string, Room>()
  const manager: ConversationRealtime = {
    subscribeAccess(userId, onChange) {
      return manager.subscribe(
        userId,
        onChange,
        () => {},
        "conversation-access",
      )
    },
    async subscribe(
      conversationId,
      onChange,
      onStatus,
      topic = "request-conversation",
      onTyping,
      onStaffChange,
    ) {
      const roomKey = `${topic}:${conversationId}`
      if (!client) {
        const url = process.env.SUPABASE_URL?.trim()
        const key =
          process.env.SUPABASE_SECRET_KEY?.trim() ||
          process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        if (!url || !key)
          throw new ServiceRequestsError(
            503,
            "Live messaging is temporarily unavailable. You can refresh to check for messages.",
          )
        client = createClient(url, key, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
        })
      }
      let room = rooms.get(roomKey)
      if (room?.closing) {
        await room.closing
        return manager.subscribe(
          conversationId,
          onChange,
          onStatus,
          topic,
          onTyping,
          onStaffChange,
        )
      }
      if (!room) {
        const channel = client.channel(roomKey, {
          config: { private: true },
        })
        let resolveReady: () => void
        let rejectReady: (reason: Error) => void
        const ready = new Promise<void>((resolve, reject) => {
          resolveReady = resolve
          rejectReady = reject
        })
        room = { channel, listeners: new Set(), ready, connected: false }
        rooms.set(roomKey, room)
        const current = room
        const timeout = setTimeout(
          () =>
            rejectReady(
              new ServiceRequestsError(
                503,
                "Live messaging could not connect. Try again.",
              ),
            ),
          8000,
        )
        channel
          .on("broadcast", { event: "messages-changed" }, () => {
            for (const listener of current.listeners) listener.onChange()
          })
          .on("broadcast", { event: "staff-messages-changed" }, () => {
            for (const listener of current.listeners) listener.onStaffChange?.()
          })
          .on("broadcast", { event: "typing" }, ({ payload }) => {
            if (!payload || typeof payload.senderId !== "string") return
            for (const listener of current.listeners)
              listener.onTyping?.(payload.senderId)
          })
          .subscribe((status) => {
            current.connected = status === "SUBSCRIBED"
            for (const listener of current.listeners)
              listener.onStatus(current.connected)
            if (current.connected) {
              clearTimeout(timeout)
              resolveReady()
            } else if (
              status === "CHANNEL_ERROR" ||
              status === "TIMED_OUT" ||
              status === "CLOSED"
            ) {
              clearTimeout(timeout)
              rejectReady(
                new ServiceRequestsError(
                  503,
                  "Live messaging disconnected. Try again.",
                ),
              )
            }
          })
      }
      const listener = { onChange, onStatus, onTyping, onStaffChange }
      room.listeners.add(listener)
      const current = room
      const release = async () => {
        current.listeners.delete(listener)
        if (!current.listeners.size && rooms.get(roomKey) === current) {
          current.closing ??= (async () => {
            try {
              await client!.removeChannel(current.channel)
            } finally {
              if (rooms.get(roomKey) === current) rooms.delete(roomKey)
            }
          })()
          await current.closing
        }
      }
      try {
        await current.ready
        if (!current.connected)
          throw new ServiceRequestsError(
            503,
            "Live messaging disconnected. Try again.",
          )
        onStatus(current.connected)
        return release
      } catch (error) {
        await release()
        throw error
      }
    },
    async shutdown() {
      const currentClient = client
      if (!currentClient) return

      try {
        await currentClient.removeAllChannels()
        const result = await currentClient.realtime.disconnect(
          1000,
          "API server shutdown",
        )
        if (result === "timeout") {
          throw new Error("Realtime connection did not close before timeout")
        }
      } finally {
        rooms.clear()
        client = undefined
      }
    },
  }
  return manager
}

export const conversationRealtime = createConversationRealtime()
