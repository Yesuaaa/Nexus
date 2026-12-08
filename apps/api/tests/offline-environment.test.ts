import assert from "node:assert/strict"
import { test } from "node:test"
import { assertOfflineBootstrapEnvironment } from "./support/offline-environment.js"

test("offline bootstrap accepts only absent database settings or the runner sentinel", () => {
  assert.doesNotThrow(() =>
    assertOfflineBootstrapEnvironment({ NODE_ENV: "test" }),
  )
  assert.doesNotThrow(() =>
    assertOfflineBootstrapEnvironment({
      NODE_ENV: "test",
      DATABASE_URL: "pg036-owned-embedded",
      DIRECT_URL: "pg036-owned-embedded",
      SHADOW_DATABASE_URL: "pg036-owned-embedded",
    }),
  )
  for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    for (const value of [
      "postgresql://user:secret@localhost/database",
      "postgresql://user:secret@remote.example/database",
      "",
      "other-sentinel",
    ])
      assert.throws(
        () =>
          assertOfflineBootstrapEnvironment({
            NODE_ENV: "test",
            [name]: value,
          }),
        /offline runner sentinel/,
      )
  }
  assert.throws(() =>
    assertOfflineBootstrapEnvironment({ NODE_ENV: "production" }),
  )
})
