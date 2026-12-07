import { defineConfig } from "@playwright/test"
import base from "./playwright.pg021.config"

export default defineConfig({
  ...base,
  testMatch: "**/pg029-oversight.spec.ts",
  use: {
    ...base.use,
    baseURL: "http://127.0.0.1:5301",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: [
    {
      command:
        "node ../api/scripts/run-tests.mjs --fixture tests/support/pg029-browser-server.ts",
      url: "http://127.0.0.1:5302/__pg029",
      env: {
        SESSION_GEOLOCATION: "off",
        DATABASE_URL: "pg029-unbound",
        DIRECT_URL: "pg029-unbound",
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm build && node scripts/start.mjs",
      url: "http://127.0.0.1:5301",
      env: {
        NODE_ENV: "production",
        PORT: "5301",
        HOSTNAME: "127.0.0.1",
        API_PROXY_TARGET: "http://127.0.0.1:5302",
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
