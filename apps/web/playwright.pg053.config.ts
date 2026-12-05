import { defineConfig, devices } from "@playwright/test"

const origin = process.env.PG053_ORIGIN
const target = process.env.API_PROXY_TARGET
const mode = process.env.PG053_MODE
if (
  process.env.NEXUS_E2E_LIVE !== "0" ||
  (mode === "mock"
    ? origin !== "http://127.0.0.1:31787" || target !== "http://127.0.0.1:1"
    : mode !== "integration" ||
      origin !== "http://127.0.0.1:31788" ||
      target !== "http://127.0.0.1:31789" ||
      !/^[a-f0-9]{32}$/.test(process.env.PG053_BROWSER_KEY ?? ""))
) {
  throw new Error("PG-053 requires its owned loopback endpoints")
}

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg053-project-workspace.spec.ts"
      : [
          "**/projects/project-workspace-directory.spec.ts",
          "**/projects/pg053-project-workspace.spec.ts",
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
