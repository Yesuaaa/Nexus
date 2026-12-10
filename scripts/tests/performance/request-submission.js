/* global __ENV */
import { check } from "k6"
import { json, origin, request } from "./http.js"
import { signIn, signOut } from "./session.js"

export const options = {
  scenarios: {
    submission: { executor: "shared-iterations", vus: 2, iterations: 10 },
  },
  thresholds: {
    "iterations{scenario:submission}": ["count==10"],
    "checks{scenario:submission}": ["rate==1"],
    "http_req_duration{scenario:submission}": ["p(95)<1000"],
  },
}

export const teardown = signOut

export function fixtureServiceId() {
  if (!/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) {
    throw new Error("Run the write benchmark on a disposable local stack.")
  }
  const serviceId = __ENV.BENCHMARK_SERVICE_ID?.trim()
  if (!serviceId) {
    throw new Error("Set BENCHMARK_SERVICE_ID to a disposable test service.")
  }
  return serviceId
}

export function setup() {
  const serviceId = fixtureServiceId()
  return { ...signIn("USER"), serviceId }
}

export default function ({ token, serviceId }) {
  const response = request(
    "POST",
    "/api/client/service-requests",
    JSON.stringify({
      serviceId,
      packageId: null,
      preferredSpecialistId: null,
      submissionKey: crypto.randomUUID(),
      goals: "Synthetic k6 benchmark request",
      requirements: "Measure request creation on disposable data.",
      expectedTimeline: "Within two weeks",
    }),
    { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  )
  check(response, {
    "service request was submitted": (res) => {
      if (res.status !== 201) return false
      const created = json(res)?.serviceRequest
      return typeof created?.id === "string" && created.status === "SUBMITTED"
    },
  })
}
