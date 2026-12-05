import { defineConfig, devices } from "@playwright/test"

const origin = process.env.PG050_ORIGIN
const target = process.env.API_PROXY_TARGET
const mode = process.env.PG050_MODE
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  (mode === "mock"
    ? origin !== "http://127.0.0.1:31764" || target !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      origin !== "http://127.0.0.1:31765" ||
      target !== "http://127.0.0.1:31766" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG050_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-050 requires its owned loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg050-client-projects.spec.ts"
      : [
          "**/projects/page-22-my-projects.spec.ts",
          "**/projects/pg050-client-projects.spec.ts",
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
