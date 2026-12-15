import { randomUUID } from "node:crypto"
import { spawnSync } from "node:child_process"
import pg from "pg"
import "../src/load-env.ts"

const target = new URL(process.env.DIRECT_URL || process.env.DATABASE_URL || "")
const scenario = process.argv[2] ?? "native webhook interruption and race"
if (
  !["native webhook interruption and race", "native early reversal"].includes(
    scenario,
  )
)
  throw new Error("Unknown native webhook verification scenario")
if (target.hostname !== "127.0.0.1" || target.pathname !== "/nexus_dev")
  throw new Error("Expected the local nexus_dev connection configuration")
target.pathname = "/postgres"
const admin = new pg.Client({ connectionString: target.toString() })
const name = "payroll_dispatch_test_" + randomUUID().replaceAll("-", "")
await admin.connect()
let created = false
try {
  await admin.query("CREATE DATABASE " + name)
  created = true
  target.pathname = "/" + name
  const env = {
    ...process.env,
    DATABASE_URL: target.toString(),
    DIRECT_URL: target.toString(),
    NODE_ENV: "test",
    PAYROLL_NATIVE_DISPATCH_TEST: "1",
  }
  const migration = spawnSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env, encoding: "utf8" },
  )
  if (migration.status !== 0) throw new Error("Disposable migration failed")
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "--test-name-pattern=" + scenario,
      "tests/features/payroll/dispatch-restart.test.ts",
    ],
    { env, stdio: "inherit" },
  )
  if (result.status !== 0) throw new Error("Native worker test failed")
} finally {
  try {
    if (created) await admin.query("DROP DATABASE " + name + " WITH (FORCE)")
  } finally {
    await admin.end()
  }
}
