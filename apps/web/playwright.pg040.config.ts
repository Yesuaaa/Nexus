import { defineConfig, devices } from "@playwright/test"

const integration = process.env.PG040_MODE === "integration"
const origin = integration ? "http://127.0.0.1:5407" : "http://127.0.0.1:5408"
const proxy = integration ? "http://127.0.0.1:5406" : "http://127.0.0.1:1"
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  process.env.PG040_ORIGIN !== origin ||
  process.env.API_PROXY_TARGET !== proxy ||
  (integration && !/^[a-f0-9]{32}$/.test(process.env.PG040_BROWSER_KEY ?? ""))
)
  throw new Error("PG-040 requires an explicitly owned local browser fixture")

export default defineConfig({
  testDir: integration ? "./e2e-integrated/payroll" : "./e2e",
  testMatch: integration
    ? "**/payroll-settings.pg040.spec.ts"
    : ["**/payroll-settings.pg040.spec.ts", "**/payroll-phase2.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: origin,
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
