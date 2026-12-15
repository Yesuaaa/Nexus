import { randomUUID } from "node:crypto"
import type { Prisma } from "../../generated/prisma/client.js"

export const deliverableAttachmentMessage = "Attached a deliverable."

export function isProjectBalanceReminder(value: Prisma.JsonValue | null) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    value.kind === "balance-reminder",
  )
}

export function readDeliverableCard(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  if (
    typeof value.id !== "string" ||
    typeof value.title !== "string" ||
    (value.kind !== "submission" && value.kind !== "delivery") ||
    !(
      (typeof value.fileName === "string" &&
        typeof value.fileId === "string") ||
      (value.kind === "delivery" &&
        value.fileName === null &&
        value.fileId === null)
    )
  )
    return null
  return {
    id: value.id,
    title: value.title,
    fileName: value.fileName,
    fileId: value.fileId,
    kind: value.kind,
  }
}

/** The workspace write and its chat card commit together. Files stay in WorkflowFile. */
export async function recordProjectDeliverableMessage(
  tx: Prisma.TransactionClient,
  input: {
    projectId: string
    senderId: string
    deliverableId: string
    title: string
    note?: string
    uploadId?: string
    sha256?: string
    deliveryHash?: string
    internalConversationId?: string
  } & (
    | { kind: "submission"; fileId: string; fileName: string }
    | { kind: "delivery"; fileId: string | null; fileName: string | null }
  ),
) {
  const message = {
    senderId: input.senderId,
    clientMessageId: input.uploadId ?? randomUUID(),
    body:
      input.note ||
      (input.kind === "submission"
        ? deliverableAttachmentMessage
        : "Shared a deliverable."),
    deliverable: {
      id: input.deliverableId,
      title: input.title,
      fileId: input.fileId,
      fileName: input.fileName,
      kind: input.kind,
      ...(input.sha256 ? { sha256: input.sha256 } : {}),
      ...(input.deliveryHash ? { deliveryHash: input.deliveryHash } : {}),
    },
  }
  if (input.internalConversationId) {
    await tx.internalConversation.update({
      where: { id: input.internalConversationId },
      data: { updatedAt: new Date() },
    })
    return tx.internalMessage.create({
      data: { ...message, conversationId: input.internalConversationId },
    })
  }
  return tx.projectMessage.create({
    data: {
      ...message,
      projectId: input.projectId,
      clientVisible: input.kind === "delivery",
    },
  })
}
