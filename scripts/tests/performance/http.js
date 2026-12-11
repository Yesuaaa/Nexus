/* global __ENV */
import http from "k6/http"

export const origin = (
  __ENV.BENCHMARK_ORIGIN || "http://localhost:5173"
).replace(/\/$/, "")

if (!/^https?:\/\/(?:\[[\da-f:]+\]|[\w.-]+)(?::\d+)?$/i.test(origin)) {
  throw new Error("BENCHMARK_ORIGIN must be an HTTP(S) origin without a path.")
}

export function request(method, path, body = null, headers = {}) {
  return http.request(method, origin + path, body, {
    headers,
    redirects: 0,
    timeout: "5s",
  })
}

export function json(response) {
  try {
    return response.json()
  } catch {
    return null
  }
}
