import { defineConfig, devices } from "@playwright/test"

if (process.env.PG033_NEXT_ORIGIN !== "http://127.0.0.1:5333")
  throw new Error("PG-033 requires its owned Next listener")

const integration = process.env.PG033_BROWSER_MODE === "integration"
export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-approvals.pg033.spec.ts"
    : ["**/payroll-approvals.pg033.spec.ts", "**/payroll-runs.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.PG033_NEXT_ORIGIN,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
})
