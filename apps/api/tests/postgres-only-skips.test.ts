import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import {
  postgresFixtureOnly,
  postgresOnly,
  requirePostgresTestsVariable,
} from "./support/postgres-only.js"

const testsRoot = fileURLToPath(new URL(".", import.meta.url))
const variable = "NEXUS_POSTGRES_ONLY_SELF_TEST_URL"

function withEnv(values: Record<string, string | undefined>, run: () => void) {
  const previous = Object.fromEntries(
    Object.keys(values).map((name) => [name, process.env[name]]),
  )
  const apply = (next: Record<string, string | undefined>) => {
    for (const [name, value] of Object.entries(next)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
  apply(values)
  try {
    run()
  } finally {
    apply(previous)
  }
}

test("PostgreSQL-only skips name the variable to set", () => {
  withEnv(
    { [variable]: undefined, [requirePostgresTestsVariable]: undefined },
    () => {
      const reason = postgresOnly(variable, "a disposable database")
      assert.equal(typeof reason, "string")
      assert.match(String(reason), new RegExp(`\\b${variable}\\b`))
      assert.match(String(reason), /a disposable database/)
    },
  )
  withEnv({ [variable]: "postgresql://127.0.0.1:5432/x" }, () => {
    assert.equal(postgresOnly(variable, "a disposable database"), false)
  })
})

test("a PostgreSQL job can forbid silent skips", () => {
  withEnv(
    { [variable]: undefined, [requirePostgresTestsVariable]: "1" },
    () => {
      assert.throws(
        () => postgresOnly(variable, "a disposable database"),
        new RegExp(`${variable}[\\s\\S]*${requirePostgresTestsVariable}=1`),
      )
    },
  )
})

test("a fixture-only PostgreSQL test names its fixture and passes strict mode", () => {
  const fixture = "tests/support/self-test-native.ts"
  const command = `node scripts/run-tests.mjs --fixture ${fixture}`
  const target = "postgresql://127.0.0.1:5432/x"
  const skip = () =>
    postgresFixtureOnly(variable, "a disposable database", fixture)
  withEnv(
    { [variable]: undefined, [requirePostgresTestsVariable]: undefined },
    () => {
      const reason = String(skip())
      assert.match(reason, new RegExp(`\\b${variable}\\b`))
      assert.ok(reason.includes(command))
    },
  )
  withEnv({ [variable]: undefined, [requirePostgresTestsVariable]: "1" }, () =>
    assert.throws(skip, new RegExp(`${variable}[\\s\\S]*${command}`)),
  )
  // The test runner replaces DATABASE_URL, so a test-file run points to the
  // fixture instead of failing, even when strict mode is on.
  for (const strict of [undefined, "1"])
    withEnv(
      {
        [variable]: target,
        DATABASE_URL: "pg036-owned-embedded",
        [requirePostgresTestsVariable]: strict,
      },
      () => assert.ok(String(skip()).includes(command)),
    )
  withEnv(
    {
      [variable]: target,
      DATABASE_URL: target,
      [requirePostgresTestsVariable]: "1",
    },
    () => assert.equal(skip(), false),
  )
})

async function testFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return testFiles(path)
      return /\.test\.(js|ts)$/.test(entry.name) ? [path] : []
    }),
  )
  return nested.flat()
}

test("no test is skipped by a bare boolean without a reason", async () => {
  const files = await testFiles(testsRoot)
  assert.ok(files.length > 0)
  const silent: string[] = []
  for (const file of files) {
    const source = await readFile(file, "utf8")
    if (/\bskip\s*:\s*!/.test(source))
      silent.push(relative(testsRoot, file).replaceAll("\\", "/"))
  }
  assert.deepEqual(
    silent,
    [],
    "Use postgresOnly(<ENV_VAR>, <requirement>) so the skip names its variable",
  )
})

test("each PostgreSQL-only variable names one test file's database", async () => {
  // Two tests sharing a variable share one database, and tests that migrate
  // or require an empty database then fail depending on which runs first.
  const users = new Map<string, string[]>()
  for (const file of await testFiles(testsRoot)) {
    const source = await readFile(file, "utf8")
    const path = relative(testsRoot, file).replaceAll("\\", "/")
    for (const [, name = ""] of source.matchAll(
      /postgres(?:Fixture)?Only\(\s*"(\w+)"/g,
    ))
      users.set(name, [...(users.get(name) ?? []), path])
  }
  assert.ok(users.has("BILLING_TEST_DATABASE_URL"))
  assert.ok(users.has("BILLING_REVALIDATION_TEST_URL"))
  assert.deepEqual(
    [...users].filter(([, files]) => new Set(files).size > 1),
    [],
  )
})
