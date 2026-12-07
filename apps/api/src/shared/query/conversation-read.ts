import { fail } from "../http-error.js"
import { isRecordId } from "../validation.js"

// Requests without a message ID retain the existing mark-all operation.
export function readMessageId(input: unknown) {
  if (input === undefined) return undefined
  if (!input || typeof input !== "object") fail(400, "Invalid read marker")
  if (!("messageId" in input)) return undefined
  if (!isRecordId(input.messageId)) fail(400, "Invalid read marker")
  return input.messageId
}

export function afterReadMarker(readAt: Date | null, messageId: string | null) {
  if (!readAt) return {}
  return {
    OR: [
      { createdAt: { gt: readAt } },
      ...(messageId ? [{ createdAt: readAt, id: { gt: messageId } }] : []),
    ],
  }
}
