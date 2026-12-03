import { defineConfig, devices } from "@playwright/test"

if (process.env.PG034_NEXT_ORIGIN !== "http://127.0.0.1:5343")
  throw new Error("PG-034 requires its owned Next listener")

const integration = process.env.PG034_BROWSER_MODE === "integration"
export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-compensation.pg034.spec.ts"
    : [
        "**/payroll-compensation.pg034.spec.ts",
        "**/payroll-phase2.spec.ts",
        "**/superadmin-module-access.spec.ts",
      ],
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.PG034_NEXT_ORIGIN,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
})
