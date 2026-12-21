import { createHash } from "node:crypto"
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { qaRevision } from "../sec01/gate.mjs"
const dir = "docs/qa/testing-toolchain"
const manifest = dir + "/integrity.json"
const files = ["scripts/qa", dir]
  .flatMap((folder) => readdirSync(folder).map((file) => folder + "/" + file))
  .filter((file) => file !== manifest)
files.push(
  ...[
    "stack.mjs",
    "gate.mjs",
    "browser.cjs",
    "frontend.cjs",
    "transport.cjs",
  ].map((file) => "scripts/sec01/" + file),
  "pnpm-lock.yaml",
  "apps/api/tests/service-verification.test.ts",
)
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n")
const hashes = Object.fromEntries(
  files
    .sort()
    .map((path) => [
      path,
      createHash("sha256").update(read(path)).digest("hex"),
    ]),
)
const packages = Object.fromEntries(
  ["package.json", "apps/api/package.json", "apps/web/package.json"].map(
    (path) => {
      const { dependencies, devDependencies } = JSON.parse(read(path))
      return [path, { ...dependencies, ...devDependencies }]
    },
  ),
)
const data = {
  baseline: qaRevision,
  normalization: "UTF-8 LF",
  sha256: hashes,
  directDependencies: packages,
}
if (process.argv[2] === "--write") {
  assert.equal(
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    qaRevision,
  )
  writeFileSync(manifest, JSON.stringify(data, null, 2) + "\n")
}
assert.deepEqual(JSON.parse(read(manifest)), data)
console.log("verified", files.length, "files and direct dependencies")
