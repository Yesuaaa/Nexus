import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"

export const revision = "9476091cf0ec66ef14d5616d1cfdeb644b846373"
// Only the live stack runner supplies the observations. Never consume CLI attestations.
export function admitReadiness(scope) {
  assert(
    [
      "session-regression",
      "frontend-lab",
      "workflow-lab",
      "matrix-lab",
    ].includes(scope.action),
  )
  assert.deepEqual(scope, {
    revision,
    action: scope.action,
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
