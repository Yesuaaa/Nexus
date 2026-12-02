import { defineConfig, devices } from "@playwright/test"

const integration = process.env.PG032_MODE === "integration"
export default defineConfig({
  testDir: integration ? "./e2e-integrated" : "./e2e",
  testMatch: integration
    ? "**/pg032-logs.spec.ts"
    : ["**/pg032.spec.ts", "**/superadmin-attendance.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:5323",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
})
