import assert from "node:assert/strict"
import test from "node:test"
import {
  clearCachedAppearance,
  PORTAL_APPEARANCE_KEY,
  readCachedAppearance,
  writeCachedAppearance,
} from "../src/features/settings/model/appearance-storage.ts"

function installSessionStorage() {
  const store = new Map()
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value))
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }
  Object.defineProperty(globalThis, "sessionStorage", {
    value: storage,
    configurable: true,
    writable: true,
  })
  return store
}

test("portal appearance cache requires an active session token and clears cleanly", () => {
  const store = installSessionStorage()
  try {
    writeCachedAppearance("dark")
    assert.equal(store.has(PORTAL_APPEARANCE_KEY), false)
    assert.equal(readCachedAppearance(), null)

    store.set("nexus.auth.token", "active-token")
    writeCachedAppearance("dark")
    assert.equal(readCachedAppearance(), "dark")

    writeCachedAppearance("light")
    assert.equal(readCachedAppearance(), "light")

    store.set(PORTAL_APPEARANCE_KEY, "invalid")
    assert.equal(readCachedAppearance(), null)

    writeCachedAppearance("dark")
    clearCachedAppearance()
    assert.equal(readCachedAppearance(), null)
  } finally {
    delete globalThis.sessionStorage
  }
})
