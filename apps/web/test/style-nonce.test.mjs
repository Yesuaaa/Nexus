import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"

test("the installed Radix scroll lock finds the page's style nonce", async (t) => {
  // Follow the real dependency chain, so an upgrade that stops reading the
  // global fails here instead of silently in production.
  let require = createRequire(import.meta.url)
  for (const name of [
    "@radix-ui/react-dialog",
    "react-remove-scroll",
    "react-style-singleton",
  ])
    require = createRequire(require.resolve(name))
  const { getNonce } = require("get-nonce")
  assert.equal(getNonce(), undefined)

  globalThis.document = {
    querySelector: (selector) =>
      selector === "script[nonce]" ? { nonce: "page-nonce" } : null,
  }
  t.after(() => {
    delete globalThis.document
    delete globalThis.__webpack_nonce__
  })
  const { styleNonce } = await import("../src/lib/style-nonce.ts")
  assert.equal(styleNonce(), "page-nonce")
  assert.equal(getNonce(), "page-nonce")

  globalThis.document.querySelector = () => null
  assert.equal(styleNonce(), undefined)
})
