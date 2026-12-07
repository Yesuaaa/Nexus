import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG059_MODE
const rewrite = mode === "rewrite"
const transport = mode === "transport"
const port = rewrite ? 31884 : 31883
const baseURL = `http://127.0.0.1:${port}`
if (
  (mode !== "mock" && !rewrite && !transport) ||
  process.env.NEXUS_E2E_LIVE !== "0" ||
  process.env.API_PROXY_TARGET !==
    (rewrite
      ? "http://127.0.0.1:31885"
      : transport
        ? "http://127.0.0.1:31886"
        : "http://127.0.0.1:1") ||
  process.env.NEXT_PUBLIC_API_URL
)
  throw new Error("PG-059 Chromium requires isolated configuration")

export default defineConfig({
  testDir: rewrite ? "./e2e-integrated" : "./e2e/service-requests",
  testMatch: rewrite
    ? ["**/pg059-history.spec.ts"]
    : [
        "**/pg059-history.spec.ts",
        "**/client-service-requests.spec.ts",
        "**/page-09-workflows.spec.ts",
      ],
  grep: transport ? /PG-059-T024/ : undefined,
  grepInvert: mode === "mock" ? /PG-059-T024/ : undefined,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL,
    screenshot: "off",
    trace: "off",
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
    url: `${baseURL}${mode === "mock" ? "/messages" : "/login"}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
