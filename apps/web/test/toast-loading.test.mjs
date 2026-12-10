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
