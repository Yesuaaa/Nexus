import assert from "node:assert/strict"
import test from "node:test"
import {
  getCurrentToast,
  getToastSnapshot,
  sileo,
  subscribeToasts,
} from "../src/lib/toast.ts"

test("the first lazy notification survives until the viewport mounts", async () => {
  assert.equal(getToastSnapshot(), false)
  let activations = 0
  const unsubscribe = subscribeToasts(() => {
    activations += 1
  })
  const loadingId = sileo.loading({ title: "Saving" })
  assert.equal(getToastSnapshot(), true)
  assert.equal(activations, 1)
  assert.equal(getCurrentToast().state, "loading")
  sileo.resolve(loadingId, "error", {
    title: "First request failed",
    description: "Please try again.",
  })
  assert.equal(getCurrentToast().id, loadingId)
  assert.equal(getCurrentToast().state, "error")
  assert.equal(getCurrentToast().description, "Please try again.")
  const errorId = await sileo.error({ title: "Another request failed" })
  sileo.dismiss(loadingId)
  assert.equal(getCurrentToast().id, errorId)
  sileo.dismiss(errorId)
  assert.equal(getCurrentToast(), null)
  sileo.resolve(loadingId, "success", { title: "Saved" })
  assert.equal(getCurrentToast(), null)
  unsubscribe()
})

test("closing a loading notification still shows how the request ended", async () => {
  const closed = sileo.loading({ title: "Signing in", dismissLabel: "Isara" })
  sileo.dismiss(closed)
  assert.equal(getCurrentToast(), null)
  sileo.resolve(closed, "error", { title: "Sign-in failed" })
  const shown = getCurrentToast()
  assert.equal(shown.title, "Sign-in failed")
  assert.equal(shown.state, "error")
  assert.equal(shown.dismissLabel, "Isara")

  // The result is shown once, and never replaces a newer notification.
  sileo.dismiss(shown.id)
  sileo.resolve(closed, "error", { title: "Sign-in failed" })
  assert.equal(getCurrentToast(), null)
  const replaced = sileo.loading({ title: "Saving" })
  sileo.dismiss(replaced)
  const newer = await sileo.success({ title: "Copied" })
  sileo.resolve(replaced, "error", { title: "Not saved" })
  assert.equal(getCurrentToast().id, newer)
})
