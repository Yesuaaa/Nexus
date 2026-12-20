import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"

export const revision = "65046bcc7a2060659de5f9d1447d4922fe02ad8e"
// Only the live stack runner supplies the observations. Never consume CLI attestations.
export function admitReadiness(scope) {
  assert.deepEqual(scope, {
    revision,
    action: "synthetic-readiness",
    origin: "http://127.0.0.1:5173",
    api: "http://127.0.0.1:3001",
    actors: 9,
    departments: 2,
    employees: 4,
    liveChecks: true,
  })
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  console.error(
    "DENY. No standalone target, scan or load admission. Use stack.mjs for isolated readiness only.",
  )
  process.exitCode = 3
}
