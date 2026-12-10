import { defineConfig, devices } from "@playwright/test"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const credentialsPath = fileURLToPath(
  new URL(".env.regression.local", import.meta.url),
)
if (existsSync(credentialsPath)) process.loadEnvFile(credentialsPath)
const live = process.env.NEXUS_E2E_LIVE === "1"
const baseURL = process.env.NEXUS_E2E_BASE_URL || "http://127.0.0.1:5273"
const zapProxy = process.env.NEXUS_E2E_ZAP_PROXY?.trim()

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: live ? 1 : undefined,
  use: {
    baseURL,
    trace: live ? "off" : "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: process.env.PLAYWRIGHT_CHANNEL,
        ...(zapProxy
          ? { proxy: { server: zapProxy, bypass: "<-loopback>" } }
          : {}),
      },
    },
  ],
  webServer: process.env.NEXUS_E2E_BASE_URL
    ? undefined
    : [
        {
          command: "node e2e/support/public-service-upstream.mjs",
          url: "http://127.0.0.1:5274/api/public/services",
          reuseExistingServer: false,
        },
        {
          command: "pnpm build && node scripts/start.mjs",
          url: "http://127.0.0.1:5273",
          env: {
            NODE_ENV: "production",
            PORT: "5273",
            HOSTNAME: "127.0.0.1",
            API_PROXY_TARGET: "http://127.0.0.1:5274",
          },
          reuseExistingServer: false,
          timeout: 120_000,
        },
      ],
})
