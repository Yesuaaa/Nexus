import { defineConfig, devices } from "@playwright/test"
if (process.env.PG035_NEXT_ORIGIN !== "http://127.0.0.1:5345")
  throw new Error("PG-035 requires its owned Next listener")
const integration = process.env.PG035_BROWSER_MODE === "integration"
export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-disbursements.pg035.spec.ts"
    : ["**/payroll-disbursements.pg035.spec.ts", "**/payroll-phase5.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 90000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.PG035_NEXT_ORIGIN,
    trace: "off",
    screenshot: "off",
    video: "off",
    actionTimeout: 12000,
    navigationTimeout: 40000,
  },
})
