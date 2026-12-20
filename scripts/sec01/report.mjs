import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
const root = "docs/qa/security-performance/"
const hash = (value) => createHash("sha256").update(value).digest("hex")
const archive = JSON.parse(
  readFileSync(root + "checkpoint-01.json", "utf8").trim(),
)
const prior = archive[root + "integrity.json"]
assert.equal(
  hash(prior),
  "d42688324b81de3486736bd7e99b723e0e6e68cd53d204c460339e105aac7c29",
)
const original = JSON.parse(prior.trim())
assert.equal(Object.keys(original.sha256).length, 10)
for (const [path, digest] of Object.entries(original.sha256))
  assert.equal(hash(archive[path]), digest)
const paths = [
  root + "SEC06_AUTHENTICATION_SESSION_VERIFICATION.md",
  root + "SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md",
  root + "PERF01_FRONTEND_BENCHMARK.md",
  root + "PERF02_API_BENCHMARK.md",
  root + "PERF04_DATABASE_BENCHMARK.md",
  root + "REL01_RECOVERY_VERIFICATION.md",
  root + "frontend-9476091c.json",
  root + "functional-9476091c.json",
  root + "regression-9476091c.json",
  "scripts/sec01/frontend.cjs",
  "scripts/sec01/workflows.cjs",
  "scripts/sec01/matrix.cjs",
  "scripts/sec01/transactions.cjs",
  ...Object.keys(original.sha256),
  root + "checkpoint-01.json",
  root + "SEC01_FULL_STACK_READINESS_REPORT.md",
  "scripts/sec01/cache.mjs",
  "scripts/sec01/gate.mjs",
  "scripts/sec01/inventory.ps1",
  "scripts/sec01/browser.cjs",
  "scripts/sec01/stack.mjs",
  root + "SECURITY_FINDINGS.md",
  root + "SEC02_EXECUTION.md",
  root + "SEC03_EXECUTION.md",
  root + "SEC04_EXECUTION.md",
  root + "STATIC_SECURITY_ASSESSMENT_SUMMARY.md",
  root + "SESSION_AND_PERFORMANCE_REGRESSION.md",
  root + "SEC05_PASSIVE_SECURITY_ASSESSMENT.md",
  root + "readiness-65046bcc.json",
  "scripts/sec01/transport.cjs",
]
const sha256 = Object.fromEntries(
  paths
    .sort()
    .map((path) => [
      path,
      hash(
        path === "scripts/sec01/inventory.ps1"
          ? readFileSync(path, "utf8").replaceAll("\r\n", "\n")
          : readFileSync(path),
      ),
    ]),
)
const head = execFileSync("git", ["rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim()
assert.equal(head, "9476091cf0ec66ef14d5616d1cfdeb644b846373")
const record = {
  phase: "Functional verification",
  kind: "file integrity only",
  head,
  sha256,
}
if (process.argv[2] === "--verify") {
  assert.deepEqual(
    JSON.parse(readFileSync(root + "integrity.json", "utf8").trim()),
    record,
  )
  console.log(
    "Verified",
    paths.length,
    "current artifacts and 11 archived originals",
  )
} else console.log(JSON.stringify(record, null, 2))
