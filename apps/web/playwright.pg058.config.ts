import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG058_MODE
const rewrite = mode === "rewrite"
const transport = mode === "transport"
const port = rewrite ? 31874 : 31873
const origin = `http://127.0.0.1:${port}`
if (
  (mode !== "mock" && !rewrite && !transport) ||
  process.env.NEXUS_E2E_LIVE !== "0" ||
  process.env.API_PROXY_TARGET !==
    (rewrite
      ? "http://127.0.0.1:31875"
      : transport
        ? "http://127.0.0.1:31876"
        : "http://127.0.0.1:1") ||
  process.env.NEXT_PUBLIC_API_URL
) {
  throw new Error("PG-058 Chromium requires isolated configuration")
}

export default defineConfig({
  testDir: rewrite ? "./e2e-integrated" : "./e2e",
  testMatch: rewrite
    ? ["**/pg058-overview.spec.ts"]
    : [
        "**/pg058-overview.spec.ts",
        "**/request-inbox/request-inbox.spec.ts",
        "**/module-scoped-navigation.spec.ts",
      ],
  grep: transport
    ? /PG-058-T015/
    : /PG-058-T|department head sees a department-scoped request overview|request overview fits at|empty request overview does not imply pending work|request overview reports errors and retries|department head keeps request and workload navigation in their approved modules/,
  grepInvert: mode === "mock" ? /PG-058-T015/ : undefined,
  workers: 1,
  retries: 0,
  use: {
    baseURL: origin,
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
    url: `${origin}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
