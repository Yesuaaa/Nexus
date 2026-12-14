/** A send whose outcome is still unknown. Reusing its ID makes a retry safe. */
export type PendingMessage = { body: string; id: string; replyToId?: string }

export type ConversationDraft = {
  body: string
  replyToId?: string
  pending: PendingMessage | null
}

const drafts = new Map<string, ConversationDraft>()
// A copy for this tab, because a reload (or opening another chat while offline)
// empties the page's memory. It goes when the message is sent, on sign-out, and
// when the tab closes.
const storagePrefix = "nexus.chat.draft:"

/** Keys must start with the account ID so accounts never share a draft. */
export function readConversationDraft(key: string) {
  const draft = drafts.get(key) ?? readStored(key)
  if (draft) drafts.set(key, draft)
  return draft
}

export function updateConversationDraft(
  key: string,
  change: Partial<ConversationDraft>,
) {
  const next = {
    body: "",
    pending: null,
    ...readConversationDraft(key),
    ...change,
  }
  if (!next.body && !next.replyToId && !next.pending) {
    discardConversationDraft(key)
    return
  }
  drafts.set(key, next)
  try {
    sessionStorage.setItem(storagePrefix + key, JSON.stringify(next))
  } catch {
    // The copy in memory still works if storage is unavailable.
  }
}

/**
 * Closes a send once the server has answered. The chat may have been closed or
 * reopened in the meantime, so text typed after the send is left alone.
 */
export function settleConversationDraft(
  key: string,
  sent: PendingMessage,
  delivered: boolean,
) {
  const saved = readConversationDraft(key)
  if (saved?.pending?.id !== sent.id) return
  const unchanged =
    saved.body.trim() === sent.body && saved.replyToId === sent.replyToId
  if (delivered && unchanged) discardConversationDraft(key)
  else updateConversationDraft(key, { pending: null })
}

export function discardConversationDraft(key: string) {
  drafts.delete(key)
  try {
    sessionStorage.removeItem(storagePrefix + key)
  } catch {
    // A blocked storage API cannot hold a message to remove.
  }
}

/** Message text must not stay on the device after the session ends. */
export function clearConversationDrafts() {
  drafts.clear()
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(storagePrefix)) sessionStorage.removeItem(key)
  } catch {
    // A blocked storage API cannot hold a message to clear.
  }
}

/** The text and reply shared by a draft and a pending send, if undamaged. */
function readMessage(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("body" in value) ||
    typeof value.body !== "string"
  )
    return null
  if (!("replyToId" in value)) return { body: value.body }
  return typeof value.replyToId === "string"
    ? { body: value.body, replyToId: value.replyToId }
    : null
}

function readStored(key: string): ConversationDraft | undefined {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(storagePrefix + key) ?? "null",
    )
    const message = readMessage(saved)
    if (!message) return
    const pending =
      saved && typeof saved === "object" && "pending" in saved
        ? saved.pending
        : null
    const sent = readMessage(pending)
    return {
      ...message,
      pending:
        sent &&
        pending &&
        typeof pending === "object" &&
        "id" in pending &&
        typeof pending.id === "string"
          ? { ...sent, id: pending.id }
          : null,
    }
  } catch {
    // Storage can be unavailable in private browsing.
    return
  }
}
