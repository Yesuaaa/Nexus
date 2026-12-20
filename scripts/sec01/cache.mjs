import { DatabaseSync } from "node:sqlite"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import assert from "node:assert/strict"

// Read only the two packages sections of this revision's pnpm v9 lock format.
const lock = readFileSync("pnpm-lock.yaml", "utf8").replaceAll("\r", "")
const sections = [...lock.matchAll(/^packages:\n([\s\S]*?)^snapshots:/gm)]
assert.equal(sections.length, 2)
const db = new DatabaseSync(
  join(process.env.LOCALAPPDATA, "pnpm/store/v11/index.db"),
  { readOnly: true },
)
const index = db.prepare("SELECT 1 FROM package_index WHERE key=?")
const missing = []
let checked = 0
for (const [, section] of sections) {
  for (const entry of section.split(/\n(?= {2}\S)/).filter((s) => s.trim())) {
    const name = entry.trimStart().split(":\n")[0].replaceAll("'", "")
    const integrity = entry.match(/integrity: (sha512-[A-Za-z0-9+/=]+)/)?.[1]
    assert(integrity && name.includes("@"), "unsupported lock entry")
    const matches = (field, value) => {
      const fieldValue = entry
        .split("\n")
        .find((line) => line.startsWith("    " + field + ": "))
      return !fieldValue || fieldValue.includes("[" + value + "]")
    }
    if (
      !matches("os", "linux") ||
      !matches("cpu", "x64") ||
      !matches("libc", "glibc") ||
      name.includes("linux-x64-musl")
    )
      continue
    checked++
    if (!index.get(integrity + "\t" + name)) missing.push(name)
  }
}
db.close()
console.log(JSON.stringify({ checked, missing }))
if (missing.length) process.exitCode = 2
