import { check, sleep } from "k6"
import { json, request } from "./http.js"

export const options = {
  vus: 1,
  iterations: 5,
  thresholds: {
    checks: ["rate==1"],
  },
}

export default function () {
  const response = request("GET", "/api/ready")
  check(response, {
    "API and database are ready": (res) =>
      res.status === 200 && json(res)?.status === "ok",
  })
  sleep(1)
}
