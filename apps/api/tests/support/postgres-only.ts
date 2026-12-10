/**
 * Opt-in guard for tests that need a real, disposable PostgreSQL server
 * (cross-connection locking and snapshot behaviour PGlite cannot reproduce).
 *
 * The default runner (`scripts/run-tests.mjs`) and CI provide no such server,
 * so these tests are reported as SKIPPED with a reason that names the
 * variable to set, never as passed. A job that does provision PostgreSQL sets
 * `NEXUS_REQUIRE_POSTGRES_TESTS=1`, which turns a missing variable into a
 * failure so a renamed or forgotten variable cannot skip silently.
 */
export const requirePostgresTestsVariable = "NEXUS_REQUIRE_POSTGRES_TESTS"

/** node:test `skip` option: `false` when `variable` is set, else the reason. */
export function postgresOnly(variable: string, requirement: string) {
  if (process.env[variable]) return false
  const reason = `PostgreSQL-only test: set ${variable} to ${requirement}`
  if (process.env[requirePostgresTestsVariable] === "1")
    throw new Error(
      `${reason} (${requirePostgresTestsVariable}=1 forbids skipping it)`,
    )
  return reason
}

/**
 * `postgresOnly` for a test that also needs the runtime DATABASE_URL and
 * DIRECT_URL to name its database. `scripts/run-tests.mjs` replaces both with
 * an embedded placeholder for test-file runs, so such a test runs only through
 * its `--fixture` entry, which keeps the environment; a test-file run skips
 * it with that command even in strict mode, because its variable is set.
 */
export function postgresFixtureOnly(
  variable: string,
  requirement: string,
  fixture: string,
) {
  const command = `node scripts/run-tests.mjs --fixture ${fixture}`
  const missing = postgresOnly(variable, `${requirement}, then run ${command}`)
  if (missing !== false) return missing
  if (process.env.DATABASE_URL === process.env[variable]) return false
  return `PostgreSQL-only test: run ${command}; test-file runs replace DATABASE_URL and DIRECT_URL`
}
