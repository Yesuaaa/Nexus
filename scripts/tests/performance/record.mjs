import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { runPnpm } from "../pnpm.mjs"

const profiles = new Set([
  "smoke",
  "baseline",
  "inbox",
  "submission",
  "mixed",
  "capacity",
  "stability",
  "browser",
  "sign-in",
  "mixed-browser",
])

async function record(profile) {
  if (!profiles.has(profile) || process.argv.length !== 3) {
    throw new Error(`Usage: pnpm test:perf:record <${[...profiles].join("|")}>`)
  }

  const environment = process.env.BENCHMARK_ENVIRONMENT?.trim()
  const fixture = process.env.BENCHMARK_FIXTURE?.trim()
  if (!environment || !fixture) {
    throw new Error("Set BENCHMARK_ENVIRONMENT and BENCHMARK_FIXTURE labels.")
  }

  const git = (...args) =>
    execFileSync("git", args, { encoding: "utf8" }).trim()
  const directoryRoot = resolve(".tmp/performance/runs")
  const startedAt = new Date().toISOString()
  const metadata = {
    profile,
    startedAt,
    environment,
    fixture,
    deploymentRevision:
      process.env.BENCHMARK_DEPLOYMENT_REVISION?.trim() || null,
    origin: new URL(process.env.BENCHMARK_ORIGIN || "http://localhost:5173")
      .origin,
    commit: git("rev-parse", "HEAD"),
    workingTreeDirty: Boolean(git("status", "--porcelain")),
    k6Version: execFileSync("k6", ["version"], { encoding: "utf8" }).trim(),
  }

  mkdirSync(directoryRoot, { recursive: true })
  const stamp = startedAt.replaceAll(":", "-")
  const runDirectory = mkdtempSync(join(directoryRoot, `${stamp}-${profile}-`))
  const summaryPath = join(runDirectory, "summary.json")
  const metadataPath = join(runDirectory, "run.json")
  console.log(`Benchmark output: ${relative(process.cwd(), runDirectory)}`)
  writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + "\n")
  process.env.K6_SUMMARY_EXPORT = summaryPath
  const result = await runPnpm(profile, [`test:perf:${profile}`])
  const summaryAvailable = existsSync(summaryPath)
  writeFileSync(
    metadataPath,
    JSON.stringify(
      {
        ...metadata,
        finishedAt: new Date().toISOString(),
        exitCode: result.code,
        signal: result.signal ?? null,
        summaryAvailable,
      },
      null,
      2,
    ) + "\n",
  )
  if (!summaryAvailable) {
    console.error("k6 did not write a summary for this run.")
  }
  process.exitCode = result.code || (summaryAvailable ? 0 : 1)
}

try {
  await record(process.argv[2])
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
