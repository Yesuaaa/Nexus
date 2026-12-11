import assert from "node:assert/strict"
import { test } from "node:test"
import {
  lastPage,
  settleSearch,
} from "../src/features/public-services/model/catalog-search.ts"

test("a typed search reaching the URL leaves the search box alone", () => {
  // "web " was sent as "web" while the visitor went on to type "web design".
  assert.deepEqual(settleSearch(["web"], "web"), {
    fromTyping: true,
    pending: [],
  })
  assert.deepEqual(settleSearch(["web", "web design"], "web"), {
    fromTyping: true,
    pending: ["web design"],
  })
  // A slow page can skip straight to the newest search.
  assert.deepEqual(settleSearch(["web", "web design"], "web design"), {
    fromTyping: true,
    pending: [],
  })
})

test("a search changed by the Back button or a link replaces the search box", () => {
  assert.deepEqual(settleSearch([], "video"), {
    fromTyping: false,
    pending: [],
  })
  assert.deepEqual(settleSearch(["web"], ""), {
    fromTyping: false,
    pending: [],
  })
})

test("a page past the end resolves to the last page", () => {
  assert.equal(lastPage(0, 12), 1)
  assert.equal(lastPage(12, 12), 1)
  assert.equal(lastPage(13, 12), 2)
})
