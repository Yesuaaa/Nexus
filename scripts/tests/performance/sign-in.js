import { check } from "k6"
import { Trend } from "k6/metrics"
import { assertReady, openSession, signOut } from "./session.js"

const loginDuration = new Trend("sign_in_ms", true)

export const options = {
  scenarios: {
    sign_in: {
      executor: "constant-arrival-rate",
      rate: 1,
      timeUnit: "3s",
      duration: "30s",
      preAllocatedVUs: 1,
      gracefulStop: "11s",
    },
  },
  thresholds: {
    checks: ["rate==1"],
    dropped_iterations: ["count==0"],
    iterations: ["count>=9"],
    sign_in_ms: ["p(95)<1000"],
  },
}

export const setup = assertReady

export default function () {
  let completed = false
  try {
    const session = openSession("STAFF")
    loginDuration.add(session.loginMs)
    signOut(session)
    completed = true
  } finally {
    check(completed, {
      "staff session opened and signed out": (value) => value,
    })
  }
}
