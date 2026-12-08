import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG054_MODE
const origin = "http://127.0.0.1:31854"
if (
  (mode === "mock"
    ? process.env.API_PROXY_TARGET !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      process.env.API_PROXY_TARGET !== "http://127.0.0.1:31855" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG054_BROWSER_KEY ?? "")) ||
  process.env.PG054_ORIGIN !== origin ||
  process.env.NEXUS_E2E_LIVE !== "0"
) {
  throw new Error("PG-054 runs require isolated loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg054-workspace-detail.spec.ts"
      : [
          "**/projects/workspace-details.spec.ts",
          "**/projects/pg054-workspace-detail.spec.ts",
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
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
        "--disable-background-networking",
      ],
    },
  },
})
