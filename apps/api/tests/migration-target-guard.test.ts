import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { dirname, resolve } from "node:path"
import { pathToFileURL } from "node:url"

function apiRoot() {
  let directory = process.cwd()
  while (
    !existsSync(resolve(directory, "node_modules/prisma/build/index.js"))
  ) {
    const parent = dirname(directory)
    if (parent === directory)
      throw new Error("Could not find the API Prisma CLI")
    directory = parent
  }
  return directory
}

function runPrisma(target: string, args: string[]) {
  try {
    execFileSync(
      process.execPath,
      [resolve(apiRoot(), "node_modules/prisma/build/index.js"), ...args],
      {
        cwd: apiRoot(),
        env: { ...process.env, DIRECT_URL: target, NO_COLOR: "1" },
        encoding: "utf8",
        timeout: 30_000,
      },
    )
    return ""
  } catch (error) {
    const output = error as { stdout?: string; stderr?: string }
    return `${output.stdout ?? ""}${output.stderr ?? ""}`
  }
}

test(
  "Prisma refuses schema-changing commands against Supabase and other remote hosts",
  { timeout: 120_000 },
  () => {
    for (const [target, args] of [
      [
        "postgresql://user:pass@db.example.supabase.co:5432/postgres",
        ["migrate", "deploy"],
      ],
      [
        "postgresql://user:pass@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres",
        ["migrate", "dev"],
      ],
      [
        "postgresql://user:pass@custom.example.test:5432/postgres",
        ["db", "push"],
      ],
      [
        "postgresql://user:pass@127.0.0.1:1/test?host=remote.example.test",
        ["migrate", "deploy"],
      ],
    ] as const) {
      assert.match(
        runPrisma(target, [...args]),
        /migrations are restricted to local development databases/i,
      )
    }
  },
)

test("the release config refuses remote commands outside the release workflow", () => {
  const target = "postgresql://user:pass@db.example.supabase.co:5432/postgres"
  assert.match(
    runPrisma(target, [
      "migrate",
      "deploy",
      "--config",
      "prisma.release.config.ts",
    ]),
    /hosted migrations require the approved release workflow/i,
  )
  assert.match(
    runPrisma(target, [
      "migrate",
      "reset",
      "--config",
      "prisma.release.config.ts",
    ]),
    /release config only runs checked-in migrations/i,
  )
  assert.match(
    runPrisma(target, [
      "migrate",
      "resolve",
      "--applied",
      "20261209010000_auth_email_runtime_policies",
      "--config",
      "prisma.release.config.ts",
    ]),
    /hosted migrations require the approved release workflow/i,
  )
  assert.match(
    runPrisma(target, [
      "migrate",
      "resolve",
      "--applied",
      "20261209000000_auth_email_challenges",
      "--config",
      "prisma.release.config.ts",
    ]),
    /release config only runs checked-in migrations/i,
  )
})

test("hosted connections match the release project and restrict migration ports", async () => {
  const {
    hostedDatabaseTarget,
  }: {
    hostedDatabaseTarget: (
      url: string,
      connection: "runtime" | "migration",
      env: NodeJS.ProcessEnv,
    ) => { role: string }
  } = await import(
    pathToFileURL(resolve(apiRoot(), "scripts/migration-targets.mjs")).href
  )
  const project = "abcdefghijklmnopqrst"
  const pooler = "aws-0-ap-northeast-1.pooler.supabase.com"
  const env = {
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: "refs/heads/main",
    GITHUB_REPOSITORY: "example/nexus",
    GITHUB_WORKFLOW_REF:
      "example/nexus/.github/workflows/release.yml@refs/heads/main",
    NEXUS_MIGRATION_ENVIRONMENT: "production",
    SUPABASE_PROJECT_REF: project,
    SUPABASE_POOLER_HOST: pooler,
  }
  const direct = `postgresql://migrator:fixture@db.${project}.supabase.co:5432/postgres`
  const session = `postgresql://migrator.${project}:fixture@${pooler}:5432/postgres?sslmode=verify-full`
  const transaction = `postgresql://runtime.${project}:fixture@${pooler}:6543/postgres?pgbouncer=true`

  assert.equal(hostedDatabaseTarget(direct, "migration", env).role, "migrator")
  assert.equal(hostedDatabaseTarget(session, "migration", env).role, "migrator")
  assert.equal(
    hostedDatabaseTarget(transaction, "runtime", env).role,
    "runtime",
  )
  assert.throws(() => hostedDatabaseTarget(transaction, "migration", env))
  assert.throws(() =>
    hostedDatabaseTarget(session, "migration", {
      ...env,
      SUPABASE_PROJECT_REF: "aaaaaaaaaaaaaaaaaaaa",
    }),
  )
  assert.throws(() =>
    hostedDatabaseTarget(session, "migration", {
      ...env,
      SUPABASE_POOLER_HOST: "wrong.pooler.supabase.com",
    }),
  )
  assert.throws(() =>
    hostedDatabaseTarget(direct + "?host=other.example.test", "migration", env),
  )
  assert.throws(() =>
    hostedDatabaseTarget(session + "&sslmode=disable", "migration", env),
  )
  assert.throws(() =>
    hostedDatabaseTarget(direct, "migration", {
      ...env,
      GITHUB_REF: "refs/heads/development",
    }),
  )
  assert.throws(() =>
    hostedDatabaseTarget(direct, "migration", {
      ...env,
      NEXUS_MIGRATION_ENVIRONMENT: "staging",
    }),
  )
  assert.throws(() =>
    hostedDatabaseTarget(direct, "migration", {
      ...env,
      GITHUB_WORKFLOW_REF:
        "example/nexus/.github/workflows/ci.yml@refs/heads/main",
    }),
  )
})

test("the production seed accepts only its main-branch dispatch and the approved project", async () => {
  const {
    hostedSeedDatabaseTarget,
  }: {
    hostedSeedDatabaseTarget: (
      url: string | undefined,
      env: NodeJS.ProcessEnv,
    ) => { role: string }
  } = await import(
    pathToFileURL(resolve(apiRoot(), "scripts/migration-targets.mjs")).href
  )
  const project = "abcdefghijklmnopqrst"
  const pooler = "aws-0-ap-northeast-1.pooler.supabase.com"
  const direct = `postgresql://runtime:fixture@db.${project}.supabase.co/postgres`
  const pooled = `postgresql://runtime.${project}:fixture@${pooler}:6543/postgres?pgbouncer=true`
  const env = {
    GITHUB_ACTIONS: "true",
    GITHUB_EVENT_NAME: "workflow_dispatch",
    GITHUB_REF: "refs/heads/main",
    GITHUB_REPOSITORY: "example/nexus",
    GITHUB_WORKFLOW_REF:
      "example/nexus/.github/workflows/seed.yml@refs/heads/main",
    SUPABASE_PROJECT_REF: project,
    SUPABASE_POOLER_HOST: pooler,
  }

  assert.equal(hostedSeedDatabaseTarget(direct, env).role, "runtime")
  assert.equal(hostedSeedDatabaseTarget(pooled, env).role, "runtime")
  assert.throws(() => hostedSeedDatabaseTarget(undefined, env))
  assert.throws(() =>
    hostedSeedDatabaseTarget(pooled, {
      ...env,
      SUPABASE_PROJECT_REF: "aaaaaaaaaaaaaaaaaaaa",
    }),
  )
  assert.throws(() =>
    hostedSeedDatabaseTarget(direct, { ...env, GITHUB_REF: "refs/heads/dev" }),
  )
  assert.throws(() =>
    hostedSeedDatabaseTarget(direct, { ...env, GITHUB_EVENT_NAME: "push" }),
  )
  assert.throws(() =>
    hostedSeedDatabaseTarget(direct, {
      ...env,
      GITHUB_WORKFLOW_REF:
        "example/nexus/.github/workflows/release.yml@refs/heads/main",
    }),
  )
})

test(
  "Prisma allows a local migration target to reach connection validation",
  { timeout: 60_000 },
  () => {
    const output = runPrisma("postgresql://user:pass@127.0.0.1:1/test", [
      "migrate",
      "deploy",
    ])
    assert.doesNotMatch(
      output,
      /migrations are restricted to local development databases/i,
    )
    assert.match(output, /127\.0\.0\.1:1/)
  },
)
