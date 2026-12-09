/* global __ENV */
import { json, request } from "./http.js"

export function assertReady() {
  const readiness = request("GET", "/api/ready")
  if (readiness.status !== 200 || json(readiness)?.status !== "ok") {
    throw new Error(`Readiness check failed (HTTP ${readiness.status}).`)
  }
}

export function signIn(role, prefix = "BENCHMARK") {
  assertReady()
  return openSession(role, prefix)
}

export function openSession(role, prefix = "BENCHMARK") {
  const email = __ENV[`${prefix}_EMAIL`]
  const password = __ENV[`${prefix}_PASSWORD`]
  if (!email || !password) {
    throw new Error(
      `Set ${prefix}_EMAIL and ${prefix}_PASSWORD for a test account.`,
    )
  }

  const login = request(
    "POST",
    "/api/auth/login",
    JSON.stringify({ email, password }),
    { "Content-Type": "application/json" },
  )
  const session = json(login)
  if (
    login.status !== 200 ||
    typeof session?.token !== "string" ||
    !session.token
  ) {
    throw new Error(`Benchmark login failed (HTTP ${login.status}).`)
  }

  const data = { token: session.token, loginMs: login.timings.duration }
  if (session.user?.role !== role) {
    signOut(data)
    throw new Error(`Use a ${role} test account for this benchmark.`)
  }
  return data
}

export function signOut({ token }) {
  const logout = request("POST", "/api/auth/logout", null, {
    Authorization: `Bearer ${token}`,
  })
  if (logout.status !== 204) {
    throw new Error(`Benchmark logout failed (HTTP ${logout.status}).`)
  }
}
