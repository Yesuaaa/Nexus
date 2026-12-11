/** A send whose outcome is still unknown. Reusing its ID makes a retry safe. */
export type PendingMessage = { body: string; id: string; replyToId?: string }

export type ConversationDraft = {
  body: string
  replyToId?: string
  pending: PendingMessage | null
}

// Memory only, so typed text ends with the page or the session.
const drafts = new Map<string, ConversationDraft>()
// Inquiry chats also keep a pending send through a page reload in this tab.
const reloadPrefix = "nexus.inquiry.pending:"

/** Keys must start with the account ID so accounts never share a draft. */
export function readConversationDraft(key: string) {
  return drafts.get(key)
}

export function updateConversationDraft(
  key: string,
  change: Partial<ConversationDraft>,
) {
  const next = { body: "", pending: null, ...drafts.get(key), ...change }
  if (next.body || next.replyToId || next.pending) drafts.set(key, next)
  else drafts.delete(key)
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
  const saved = drafts.get(key)
  if (saved?.pending?.id !== sent.id) return
  removeReloadPending(key)
  const unchanged =
    saved.body.trim() === sent.body && saved.replyToId === sent.replyToId
  if (delivered && unchanged) drafts.delete(key)
  else updateConversationDraft(key, { pending: null })
}

export function discardConversationDraft(key: string) {
  drafts.delete(key)
  removeReloadPending(key)
}

/** Message text must not stay on the device after the session ends. */
export function clearConversationDrafts() {
  drafts.clear()
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(reloadPrefix)) sessionStorage.removeItem(key)
  } catch {
    // A blocked storage API cannot hold a message to clear.
  }
}

export function saveReloadPending(key: string, pending: PendingMessage) {
  try {
    sessionStorage.setItem(reloadPrefix + key, JSON.stringify(pending))
  } catch {
    // The in-memory retry still works if storage is unavailable.
  }
}

export function readReloadPending(key: string): PendingMessage | null {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(reloadPrefix + key) ?? "null",
    )
    if (
      !saved ||
      typeof saved !== "object" ||
      !("body" in saved) ||
      typeof saved.body !== "string" ||
      !("id" in saved) ||
      typeof saved.id !== "string"
    )
      return null
    if (!("replyToId" in saved)) return { body: saved.body, id: saved.id }
    return typeof saved.replyToId === "string"
      ? { body: saved.body, id: saved.id, replyToId: saved.replyToId }
      : null
  } catch {
    // Storage can be unavailable in private browsing.
    return null
  }
}

function removeReloadPending(key: string) {
  try {
    sessionStorage.removeItem(reloadPrefix + key)
  } catch {
    // A blocked storage API cannot hold a message to remove.
  }
}
