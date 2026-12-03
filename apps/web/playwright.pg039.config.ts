import { defineConfig, devices } from "@playwright/test"

const integration = process.env.PG039_MODE === "integration"
const proxy = integration ? "http://127.0.0.1:5396" : "http://127.0.0.1:1"
const origin = integration ? "http://127.0.0.1:5397" : "http://127.0.0.1:5398"
if (
  process.env.PG039_ORIGIN !== origin ||
  process.env.NEXUS_E2E_LIVE !== "0" ||
  process.env.API_PROXY_TARGET !== proxy ||
  (integration && !/^[a-f0-9]{32}$/.test(process.env.PG039_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-039 mocked browser requires the verified local selection")
}

export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-runs.pg039.spec.ts"
    : ["**/payroll-runs.pg039.spec.ts", "**/payroll-runs.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 35000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.PG039_ORIGIN,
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
