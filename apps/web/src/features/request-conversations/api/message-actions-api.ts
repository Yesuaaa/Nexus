import { apiRequest } from "@/features/auth/api/auth-api"
import type { RequestMessage } from "./request-conversations-api"

export function messageActionsApi(path: (id: string) => string) {
  return {
    async refreshMessages(id: string, ids: string[], signal: AbortSignal) {
      const query = new URLSearchParams({ ids: ids.join(",") })
      const result = await apiRequest<{ messages: RequestMessage[] }>(
        `${path(id)}/messages?${query}`,
        { signal },
      )
      return result.messages
    },
    async changeMessage(id: string, messageId: string, body: string | null) {
      const result = await apiRequest<{ message: RequestMessage }>(
        `${path(id)}/messages/${encodeURIComponent(messageId)}`,
        body === null
          ? { method: "DELETE" }
          : { method: "PATCH", body: JSON.stringify({ body }) },
      )
      return result.message
    },
  }
}
