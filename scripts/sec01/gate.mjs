import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
const head = "4ce0bdbe2eb235710e5bd7e10dae98ed0b9a6f03"
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim()
assert.equal(git("rev-parse", "HEAD"), head)
assert.equal(git("status", "--porcelain", "--untracked-files=no"), "")
assert.equal(
  createHash("sha256").update(readFileSync("pnpm-lock.yaml")).digest("hex"),
  "96f9c8055ceea9d1adaa7ace9f4c1ca0a4506b1686d57688077d2268ce767562",
)
assert.equal(process.argv.length, 2, "No target overrides accepted")
// No runtime observer or approved build exists. Never accept user-supplied assertions.
const pending = [
  "approved target and port",
  "current web and API image IDs",
  "DB owner, cluster and application marker",
  "network membership and egress denial",
  "integration suppression",
  "synthetic actor and record inventory",
  "CPU, memory and rate limits",
  "execution deadline",
  "run ownership",
]
console.error(
  "SEC-01 DENY. Missing independent evidence for " + pending.join(", "),
)
process.exitCode = 3
