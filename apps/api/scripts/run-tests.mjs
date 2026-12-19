// Compile the existing test tree once, then use native Node. This avoids tsx's
// OS-user/IPC startup dependency in restricted Windows environments.
import { spawn } from "node:child_process"
import { mkdir, mkdtemp, cp, realpath, writeFile } from "node:fs/promises"
import { rmSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const requireApi = createRequire(join(apiRoot, "package.json"))
const args = process.argv.slice(2)
const nativePayroll = args[0] === "--payroll-postgres"
const embeddedOnly = "pg036-owned-embedded"
let datasource = { DATABASE_URL: embeddedOnly, DIRECT_URL: embeddedOnly }
if (nativePayroll) {
  const password = process.env.PAYROLL_POSTGRES_TEST_PASSWORD ?? ""
  const url = `postgresql://payroll_91b:${password}@127.0.0.1:5432/nexus_payroll_91b?sslmode=disable`
  if (
    args.length !== 2 ||
    args[1] !== "tests/features/payroll/postgres-concurrency.integration.ts" ||
    !/^[a-f0-9]{32}$/.test(password) ||
    process.env.DATABASE_URL !== url ||
    process.env.DIRECT_URL !== undefined
  ) {
    throw new Error(
      "Expected the isolated payroll verification container datasource",
    )
  }
  datasource = { DATABASE_URL: url }
}

function run(args, cwd, env = process.env) {
  return new Promise((resolveExit, reject) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: "inherit",
      windowsHide: true,
    })
    child.once("error", reject)
    child.once("exit", (code) => resolveExit(code ?? 1))
  })
}

const buildRoot = join(apiRoot, ".test-build")
await mkdir(buildRoot, { recursive: true })
const resolvedApi = await realpath(apiRoot)
const resolvedBuild = await realpath(buildRoot)
const buildRelative = relative(resolvedApi, resolvedBuild)
if (
  !buildRelative ||
  buildRelative.startsWith("..") ||
  isAbsolute(buildRelative)
)
  throw new Error("Test build directory must remain inside the API workspace")
const runRoot = await mkdtemp(join(resolvedBuild, "run-"))
const compiledApi = join(runRoot, "apps/api")
// Only this invocation's generated directory can be removed. Fixtures run in
// this process, so Playwright teardown cannot leave a child API server running.
process.once("exit", () => {
  const target = resolve(runRoot)
  if (
    dirname(target) !== resolvedBuild ||
    !target.startsWith(join(resolvedBuild, "run-"))
  )
    throw new Error("Unexpected test build cleanup target")
  rmSync(target, { recursive: true, force: true })
})

const fixture = args[0] === "--fixture"
if (
  fixture &&
  (args.length !== 2 || !/^tests\/support\/[\w-]+\.ts$/.test(args[1] ?? ""))
)
  throw new Error("Choose a fixture in tests/support")
let project = join(apiRoot, "tests/tsconfig.json")
if (nativePayroll || fixture) {
  const targeted = join(runRoot, "tsconfig.json")
  await writeFile(
    targeted,
    JSON.stringify({ extends: project, include: [join(apiRoot, args[1])] }),
  )
  project = targeted
}
const compileCode = await run(
  [
    requireApi.resolve("typescript/bin/tsc"),
    "-p",
    project,
    "--noEmit",
    "false",
    "--outDir",
    compiledApi,
  ],
  apiRoot,
)
if (compileCode !== 0) process.exit(compileCode)

// Preserve the source tree's relative asset paths without modifying the harness
// or production database TLS configuration. No environment credentials are copied.
await cp(
  join(apiRoot, "prisma/migrations"),
  join(compiledApi, "prisma/migrations"),
  { recursive: true },
)
await cp(
  join(apiRoot, "../../certs/supabase-root-2021.crt"),
  join(runRoot, "certs/supabase-root-2021.crt"),
)

await cp(
  join(apiRoot, "tests/support/payroll-worker-provider-mock.mjs"),
  join(compiledApi, "tests/support/payroll-worker-provider-mock.mjs"),
)

if (fixture) {
  const entry = args[1]
  await import(
    pathToFileURL(join(compiledApi, entry.replace(/\.ts$/, ".js"))).href
  )
} else {
  const testArgs = nativePayroll
    ? args.slice(1)
    : args.length
      ? args
      : ["tests/**/*.test.ts"]
  process.exitCode = await run(
    [
      "--test",
      "--test-concurrency=2",
      ...testArgs.map((arg) =>
        arg.endsWith(".ts") ? arg.replace(/\.ts$/, ".js") : arg,
      ),
    ],
    compiledApi,
    {
      ...process.env,
      NODE_ENV: "test",
      ...datasource,
      SHADOW_DATABASE_URL: embeddedOnly,
      PAYROLL_LOCAL_SIMULATOR: "false",
      PAYROLL_XENDIT_TEST_ENABLED: "false",
      WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "false",
      WORKFLOW_XENDIT_TEST_ENABLED: "false",
      WORKFLOW_XENDIT_LIVE_ENABLED: "false",
    },
  )
}
