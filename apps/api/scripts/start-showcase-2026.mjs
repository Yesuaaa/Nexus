import { randomBytes } from "node:crypto"
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { config } from "dotenv"

const flags = new Set(process.argv.slice(2))
if ([...flags].some((flag) => !["--simulator", "--build"].includes(flag))) {
  throw new Error(
    "Use --simulator to enable local simulation or --build to compile the API",
  )
}

process.chdir(fileURLToPath(new URL("../", import.meta.url)))
const { parsed } = config({
  path: [".env.local", ".env"],
  quiet: true,
  processEnv: {},
})
const target = new URL(parsed?.DATABASE_URL || parsed?.DIRECT_URL || "")
if (
  !["postgres:", "postgresql:"].includes(target.protocol) ||
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  target.port !== "5433" ||
  !["/nexus_dev", "/nexus_showcase_2026"].includes(target.pathname) ||
  !["", "?sslmode=disable"].includes(target.search)
) {
  throw new Error("Expected the local PostgreSQL connection on port 5433")
}
target.pathname = "/nexus_showcase_2026"

const demoEnvironment = {
  ...process.env,
  DATABASE_URL: target.href,
  DIRECT_URL: target.href,
  NODE_ENV: flags.has("--simulator") ? "development" : "production",
  PORT: "3003",
  WEB_ORIGIN: "http://localhost:5175",
  JWT_SECRET:
    process.env.SHOWCASE_JWT_SECRET || randomBytes(48).toString("base64url"),
  AUTH_EMAIL_ENABLED: "false",
  PAYROLL_LOCAL_SIMULATOR: flags.has("--simulator") ? "true" : "false",
  PAYROLL_SIMULATOR_SKIP_PREMIUM_REVIEW: "false",
  PAYROLL_XENDIT_TEST_ENABLED: "false",
  WORKFLOW_XENDIT_TEST_ENABLED: "false",
  WORKFLOW_XENDIT_LIVE_ENABLED: "false",
}

function runNode(args) {
  const result = spawnSync(process.execPath, args, {
    env: demoEnvironment,
    stdio: "inherit",
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

const entry = "dist-showcase-2026/index.js"
if (flags.has("--build") || !existsSync(entry)) {
  const status = runNode([
    "node_modules/typescript/lib/tsc.js",
    "--outDir",
    "dist-showcase-2026",
  ])
  if (status) process.exit(status)
}

process.exitCode = runNode([entry])
