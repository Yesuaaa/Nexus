import assert from "node:assert/strict"
import { test } from "node:test"
import { clearToken } from "../src/features/auth/api/auth-api.ts"
import {
  clearConversationDrafts,
  discardConversationDraft,
  readConversationDraft,
  readReloadPending,
  saveReloadPending,
  settleConversationDraft,
  updateConversationDraft,
} from "../src/features/request-conversations/model/conversation-drafts.ts"

const key = "account-1:internal:chat-1"

function useStorage(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage")
  const storage = {}
  for (const [name, value] of Object.entries({
    getItem: (item) => storage[item] ?? null,
    setItem: (item, text) => {
      storage[item] = String(text)
    },
    removeItem: (item) => {
      delete storage[item]
    },
  }))
    Object.defineProperty(storage, name, { value })
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: storage,
  })
  t.after(() => {
    clearConversationDrafts()
    if (original) Object.defineProperty(globalThis, "sessionStorage", original)
    else delete globalThis.sessionStorage
  })
  return storage
}

test("typed text stays with its own account and conversation, in memory only", (t) => {
  const storage = useStorage(t)
  updateConversationDraft(key, { body: "Half a thought", replyToId: "m-1" })
  assert.deepEqual(readConversationDraft(key), {
    body: "Half a thought",
    replyToId: "m-1",
    pending: null,
  })
  for (const other of [
    "account-1:internal:chat-2",
    "account-1:project:chat-1",
    "account-2:internal:chat-1",
  ])
    assert.equal(readConversationDraft(other), undefined, other)
  assert.deepEqual(Object.keys(storage), [])

  updateConversationDraft(key, { body: "", replyToId: undefined })
  assert.equal(readConversationDraft(key), undefined)
})

test("a failed send keeps its text, and a delivered one clears only itself", (t) => {
  useStorage(t)
  const sent = { body: "Hello", id: "send-1" }
  const start = () =>
    updateConversationDraft(key, { body: "Hello ", pending: sent })

  start()
  settleConversationDraft(key, sent, false)
  assert.deepEqual(readConversationDraft(key), {
    body: "Hello ",
    pending: null,
  })

  start()
  settleConversationDraft(key, sent, true)
  assert.equal(readConversationDraft(key), undefined)

  // Text typed after reopening the chat is not part of the delivered message.
  start()
  updateConversationDraft(key, { body: "Something newer" })
  settleConversationDraft(key, sent, true)
  assert.deepEqual(readConversationDraft(key), {
    body: "Something newer",
    pending: null,
  })

  // A late answer to an older send leaves the current one alone.
  const next = { body: "Again", id: "send-2" }
  updateConversationDraft(key, { body: "Again", pending: next })
  settleConversationDraft(key, sent, true)
  assert.equal(readConversationDraft(key)?.pending, next)
})

test("signing out removes drafts and unsent messages from the device", (t) => {
  const storage = useStorage(t)
  const pending = { body: "Private question", id: "send-1", replyToId: "m-1" }
  updateConversationDraft(key, { body: pending.body, pending })
  saveReloadPending(key, pending)
  storage["nexus.other"] = "kept"
  assert.deepEqual(readReloadPending(key), pending)

  clearToken()
  assert.equal(readConversationDraft(key), undefined)
  assert.equal(readReloadPending(key), null)
  assert.deepEqual(Object.keys(storage), ["nexus.other"])

  // An answer that arrives after signing out must not bring the text back.
  settleConversationDraft(key, pending, false)
  assert.equal(readConversationDraft(key), undefined)
  assert.deepEqual(Object.keys(storage), ["nexus.other"])
})

test("losing access discards the text, and damaged saved data is ignored", (t) => {
  const storage = useStorage(t)
  const pending = { body: "Question", id: "send-1" }
  updateConversationDraft(key, { body: pending.body, pending })
  saveReloadPending(key, pending)
  discardConversationDraft(key)
  assert.equal(readConversationDraft(key), undefined)
  assert.deepEqual(Object.keys(storage), [])

  for (const value of ["{", "null", '{"body":1,"id":"a"}', '{"body":"a"}']) {
    storage[`nexus.inquiry.pending:${key}`] = value
    assert.equal(readReloadPending(key), null, value)
  }
})
