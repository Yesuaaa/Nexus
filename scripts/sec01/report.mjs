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
const baseline = JSON.parse(
  execFileSync(
    "git",
    [
      "show",
      "50887abf808fe1a532e9d2801c6d6b6143ce3213:" + root + "integrity.json",
    ],
    { encoding: "utf8" },
  ).trim(),
)
assert.equal(Object.keys(baseline.sha256).length, 39)
for (const [file, expected] of Object.entries(baseline.sha256)) {
  assert.equal(
    hash(
      execFileSync("git", [
        "show",
        "50887abf808fe1a532e9d2801c6d6b6143ce3213:" + file,
      ]),
    ),
    expected,
  )
}
const paths = [
  root + "QA-94760-01_RECONCILIATION.md",
  root + "PERF03_CONCURRENCY_ASSESSMENT.md",
  root + "REMAINING_VERIFICATION_GAPS.md",
  root + "closure-3d338351.json",
  root + "populated-ui-3d338351.json",
  "scripts/sec01/benchmark.mjs",
  "scripts/sec01/closure.mjs",
  "scripts/sec01/series.cjs",
  "scripts/sec01/fixture-access.sql",
  "scripts/sec01/relationships.sql",
  "scripts/sec01/populated.sql",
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
assert.equal(head, "3d3383515209ac2f1bd7434f792b66982fa04cc8")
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
    "current artifacts, 39 baseline files and 11 archived originals",
  )
} else console.log(JSON.stringify(record, null, 2))
