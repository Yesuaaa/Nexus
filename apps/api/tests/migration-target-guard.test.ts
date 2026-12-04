import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { dirname, resolve } from "node:path"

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
    ] as const) {
      assert.match(
        runPrisma(target, [...args]),
        /migrations are restricted to local development databases/i,
      )
    }
  },
)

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
