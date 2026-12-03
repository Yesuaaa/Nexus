import { defineConfig, devices } from "@playwright/test"

const integration = process.env.PG038_MODE === "integration"
const proxy = integration ? "http://127.0.0.1:5386" : "http://127.0.0.1:1"
if (
  process.env.PG038_ORIGIN !== "http://127.0.0.1:5385" ||
  process.env.NEXUS_E2E_LIVE !== "0" ||
  process.env.API_PROXY_TARGET !== proxy ||
  (integration && !/^[a-f0-9]{32}$/.test(process.env.PG038_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-038 mocked browser requires the verified local selection")
}

export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-reports.pg038.spec.ts"
    : ["**/payroll-reports.pg038.spec.ts", "**/payroll-reports.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 90000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.PG038_ORIGIN,
    channel: "chromium",
    trace: "off",
    screenshot: "off",
    video: "off",
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        "--disable-background-networking",
      ],
    },
  },
})
