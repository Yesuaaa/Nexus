import { defineConfig, devices } from "@playwright/test"

const origin = process.env.PG043_ORIGIN ?? ""
const proxy = process.env.API_PROXY_TARGET ?? ""
const mode = process.env.PG043_MODE
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin) ||
  origin === proxy ||
  (mode === "mock"
    ? proxy !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(proxy) ||
      !/^[a-f0-9]{32}$/.test(process.env.PG043_BROWSER_KEY ?? ""))
)
  throw new Error("PG-043 requires explicitly owned loopback processes")

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/service-operation-logs.pg043.spec.ts"
      : [
          "**/service-operation-logs.spec.ts",
          "**/service-operation-logs.pg043.spec.ts",
        ],
  workers: 1,
  retries: 0,
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: "chromium" },
    },
  ],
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
})
