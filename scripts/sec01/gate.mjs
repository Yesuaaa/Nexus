import assert from "node:assert/strict"
import { pathToFileURL } from "node:url"

export const revision = "3d3383515209ac2f1bd7434f792b66982fa04cc8"
export const qaRevision = "82cbcd6c62b836bdbb14aa499ecd29bd10285fba"
// Only the live stack runner supplies the observations. Never consume CLI attestations.
export function admitReadiness(scope) {
  assert(
    [
      "session-regression",
      "qa-ready",
      "frontend-lab",
      "workflow-lab",
      "matrix-lab",
      "closure",
      "contracts",
      "benchmark",
      "relationships",
      "populated-ui",
    ].includes(scope.action),
  )
  assert.deepEqual(scope, {
    revision: scope.action === "qa-ready" ? qaRevision : revision,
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
