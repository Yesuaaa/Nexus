import { defineConfig, devices } from "@playwright/test"

const mark = process.env.PG036_BROWSER_KEY ?? ""
if (
  !/^[a-f0-9]{32}$/.test(mark) ||
  process.env.PG036_NEXT_ORIGIN !== "http://127.0.0.1:5365" ||
  process.env.PG036_EXPRESS_ORIGIN !== "http://127.0.0.1:5366" ||
  process.env.API_PROXY_TARGET !== process.env.PG036_EXPRESS_ORIGIN ||
  process.env.NEXUS_E2E_LIVE !== "0"
)
  throw new Error("PG-036 requires the explicit owned browser preflight")

const integration = process.env.PG036_BROWSER_MODE === "integration"
export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-payslips.pg036.spec.ts"
    : [
        "**/payroll-payslips.pg036.spec.ts",
        "**/payroll-phase5.spec.ts",
        "**/payroll-request-details.spec.ts",
      ],
  workers: 1,
  retries: 0,
  timeout: 100000,
  use: {
    ...devices["Desktop Chrome"],
    channel: "chromium",
    baseURL: process.env.PG036_NEXT_ORIGIN,
    trace: "off",
    screenshot: "off",
    video: "off",
    actionTimeout: 12000,
    navigationTimeout: 45000,
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        "--disable-background-networking",
      ],
    },
  },
})
