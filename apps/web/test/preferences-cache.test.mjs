import assert from "node:assert/strict"
import test from "node:test"
import {
  parseCachedPreferences,
  preferencesCacheKey,
  readCachedPreferences,
  writeCachedPreferences,
} from "../src/features/settings/model/preferences-cache.ts"

const cached = {
  appearance: "dark",
  preferences: {
    timeZone: "UTC",
    dateFormat: "YYYY-MM-DD",
    timeFormat: "24h",
    workflowNotifications: false,
  },
}

function memoryStorage() {
  const values = new Map()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  }
}

test("last-known preferences round-trip per account", () => {
  const storage = memoryStorage()
  writeCachedPreferences(storage, "account-a", {
    ...cached,
    // Server payloads carry extra fields; only known preferences are kept.
    preferences: { ...cached.preferences, appearance: "dark", extra: 1 },
  })
  assert.deepEqual(readCachedPreferences(storage, "account-a"), cached)
  assert.equal(readCachedPreferences(storage, "account-b"), null)
  assert.deepEqual(
    JSON.parse(storage.values.get(preferencesCacheKey("account-a"))),
    cached,
  )
})

test("invalid or tampered cache entries fall back to defaults", () => {
  const invalid = [
    null,
    "",
    "{",
    "[]",
    JSON.stringify({ ...cached, appearance: "sepia" }),
    JSON.stringify({ appearance: "dark" }),
    JSON.stringify({
      ...cached,
      preferences: { ...cached.preferences, timeZone: "Mars/Olympus_Mons" },
    }),
    JSON.stringify({
      ...cached,
      preferences: { ...cached.preferences, dateFormat: "D.M.Y" },
    }),
    JSON.stringify({
      ...cached,
      preferences: { ...cached.preferences, timeFormat: "36h" },
    }),
    JSON.stringify({
      ...cached,
      preferences: { ...cached.preferences, workflowNotifications: "yes" },
    }),
  ]
  for (const raw of invalid) assert.equal(parseCachedPreferences(raw), null)
})

test("unavailable storage never breaks rendering", () => {
  const throwing = {
    getItem: () => {
      throw new DOMException("denied", "SecurityError")
    },
    setItem: () => {
      throw new DOMException("full", "QuotaExceededError")
    },
  }
  assert.equal(readCachedPreferences(throwing, "account-a"), null)
  assert.equal(readCachedPreferences(null, "account-a"), null)
  assert.doesNotThrow(() =>
    writeCachedPreferences(throwing, "account-a", cached),
  )
  assert.doesNotThrow(() => writeCachedPreferences(null, "account-a", cached))
})
