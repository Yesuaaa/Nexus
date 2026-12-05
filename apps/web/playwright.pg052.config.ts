import { defineConfig, devices } from "@playwright/test"

const origin = process.env.PG052_ORIGIN
const target = process.env.API_PROXY_TARGET
const mode = process.env.PG052_MODE
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  (mode === "mock"
    ? origin !== "http://127.0.0.1:31777" || target !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      origin !== "http://127.0.0.1:31778" ||
      target !== "http://127.0.0.1:31779" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG052_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-052 requires its owned loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg052-client-deliverable.spec.ts"
      : [
          "**/projects/page-23-client-deliverable-details.spec.ts",
          "**/projects/pg052-client-deliverable.spec.ts",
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
