import assert from "node:assert/strict"
import { test } from "node:test"
import { clearToken } from "../src/features/auth/api/auth-api.ts"
import {
  clearConversationDrafts,
  discardConversationDraft,
  readConversationDraft,
  settleConversationDraft,
  updateConversationDraft,
} from "../src/features/request-conversations/model/conversation-drafts.ts"

const key = "account-1:internal:chat-1"
const storageKey = `nexus.chat.draft:${key}`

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

/** What a page reload does: memory is empty, this tab's storage is not. */
async function reloaded() {
  return import(
    `../src/features/request-conversations/model/conversation-drafts.ts?${Math.random()}`
  )
}

test("typed text stays with its own account and conversation", (t) => {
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

  updateConversationDraft(key, { body: "", replyToId: undefined })
  assert.equal(readConversationDraft(key), undefined)
  assert.deepEqual(Object.keys(storage), [])
})

test("typed text and an unfinished send survive a reload of the tab", async (t) => {
  useStorage(t)
  const pending = { body: "Half a thought", id: "send-1", replyToId: "m-1" }
  updateConversationDraft(key, {
    body: pending.body,
    replyToId: pending.replyToId,
    pending,
  })
  const page = await reloaded()
  assert.deepEqual(page.readConversationDraft(key), {
    body: pending.body,
    replyToId: pending.replyToId,
    pending,
  })
  // The answer to a send that started before the reload still clears it.
  page.settleConversationDraft(key, pending, true)
  assert.equal((await reloaded()).readConversationDraft(key), undefined)
})

test("typing still works when the browser blocks storage", (t) => {
  useStorage(t)
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("Blocked")
    },
  })
  updateConversationDraft(key, { body: "Hello" })
  assert.equal(readConversationDraft(key)?.body, "Hello")
  discardConversationDraft(key)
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
  storage["nexus.other"] = "kept"
  assert.ok(storage[storageKey].includes(pending.body))

  clearToken()
  assert.equal(readConversationDraft(key), undefined)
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
  discardConversationDraft(key)
  assert.equal(readConversationDraft(key), undefined)
  assert.deepEqual(Object.keys(storage), [])

  for (const value of ["{", "null", "[]", '{"body":1}', '{"id":"a"}']) {
    storage[storageKey] = value
    assert.equal(readConversationDraft(key), undefined, value)
  }
  storage[storageKey] = '{"body":"Kept","pending":{"body":"a","id":1}}'
  assert.deepEqual(readConversationDraft(key), { body: "Kept", pending: null })
})
