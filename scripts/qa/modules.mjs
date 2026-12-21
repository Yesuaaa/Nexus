import assert from "node:assert/strict"
// First actor is a navigation candidate. Each domain must establish its own expected grant.
const profiles = {
  shared: ["/login", null, "c1"],
  service: ["/service-requests", "c1", "c2"],
  department: ["/departments", "r1", "c1"],
  employee: ["/employees", "m1", "c1"],
  account: ["/accounts", "r1", "s1"],
  project: ["/project-workspace", "s1", "c1"],
  attendance: ["/attendance/check-ins", "s1", "c1"],
  payroll: ["/module/payroll/runs", "m2", "m1"],
  billing: ["/billing-finance", "r1", "c1"],
  integration: ["/request-inbox", "h1", "s1"],
}
export function profile(name, actors) {
  assert(Object.hasOwn(profiles, name))
  const [path, actor, peer] = profiles[name]
  assert(/^\/[a-z0-9/-]+$/.test(path) && !path.includes("//"))
  const find = (id) => {
    const person = actors.find((a) => a.id === id)
    assert(person)
    return person
  }
  return {
    path,
    actor: actor ? find(actor) : null,
    peer: find(peer),
    viewports: ["desktop", "mobile"],
    workloads: [1, 2, 1],
  }
}
