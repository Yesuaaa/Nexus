import assert from "node:assert/strict"

/** The runner's non-URL sentinel is safe; ambient database credentials are not. */
export function assertOfflineBootstrapEnvironment(
  env: NodeJS.ProcessEnv = process.env,
) {
  assert.equal(env.NODE_ENV, "test")
  for (const name of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.ok(
      env[name] === undefined || env[name] === "pg036-owned-embedded",
      `${name} must be absent or the offline runner sentinel`,
    )
  }
}
