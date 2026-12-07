import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG055_MODE
const origin =
  mode === "integration" ? "http://127.0.0.1:31857" : "http://127.0.0.1:31856"
if (
  (mode === "mock"
    ? process.env.API_PROXY_TARGET !==
      (process.env.PG055_TRANSPORT === "1"
        ? "http://127.0.0.1:31859"
        : "http://127.0.0.1:1")
    : mode !== "integration" ||
      process.env.API_PROXY_TARGET !== "http://127.0.0.1:31858" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG055_BROWSER_KEY ?? "")) ||
  process.env.PG055_ORIGIN !== origin ||
  process.env.NEXUS_E2E_LIVE !== "0"
) {
  throw new Error("PG-055 runs require isolated loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg055-overview.spec.ts"
      : [
          "**/projects/project-workspace.spec.ts",
          "**/projects/pg055-overview.spec.ts",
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
