import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG057_MODE
const rewrite = mode === "rewrite"
const port = rewrite ? 31864 : 31863
if (
  (mode !== "mock" && !rewrite) ||
  process.env.API_PROXY_TARGET !==
    (rewrite ? "http://127.0.0.1:31865" : "http://127.0.0.1:1") ||
  process.env.NEXUS_E2E_LIVE !== "0"
) {
  throw new Error("PG-057 requires isolated loopback configuration")
}
const baseURL = `http://127.0.0.1:${port}`
export default defineConfig({
  testDir: rewrite ? "./e2e-integrated" : "./e2e/request-inbox",
  testMatch: rewrite
    ? "**/pg057-inbox.spec.ts"
    : [
        "**/request-inbox.spec.ts",
        "**/request-inbox-contract-recovery.spec.ts",
        "**/pg057-inbox.spec.ts",
        "**/pg057-inbox-support.spec.ts",
      ],
  grepInvert: /request overview|overview fits|request overview reports/,
  workers: 1,
  retries: 0,
  use: {
    baseURL,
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
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chromium" },
    },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
