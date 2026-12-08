import { defineConfig, devices } from "@playwright/test"

const origin = process.env.PG051_ORIGIN
const target = process.env.API_PROXY_TARGET
const mode = process.env.PG051_MODE
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  (mode === "mock"
    ? origin !== "http://127.0.0.1:31767" || target !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      origin !== "http://127.0.0.1:31768" ||
      target !== "http://127.0.0.1:31769" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG051_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-051 requires its owned loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg051-project-details.spec.ts"
      : [
          "**/projects/project-details-regression.spec.ts",
          "**/projects/pg051-project-details.spec.ts",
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
