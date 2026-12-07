import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG056_MODE
const port = mode === "rewrite" ? 31861 : 31860
const apiTarget =
  mode === "rewrite" ? "http://127.0.0.1:31862" : "http://127.0.0.1:1"
if (
  (mode !== "rewrite" && mode !== "mock") ||
  process.env.API_PROXY_TARGET !== apiTarget ||
  process.env.NEXUS_E2E_LIVE !== "0" ||
  (mode === "rewrite" &&
    !/^[a-f0-9]{32}$/.test(process.env.PG056_OBSERVER_KEY ?? ""))
)
  throw new Error("PG-056 isolated browser configuration required")

const baseURL = `http://127.0.0.1:${port}`
export default defineConfig({
  testDir: mode === "rewrite" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "rewrite"
      ? "**/pg056-registration.spec.ts"
      : [
          "**/auth/registration-validation.spec.ts",
          "**/auth/pg056-registration.spec.ts",
        ],
  workers: 1,
  retries: 0,
  outputDir: process.env.PG056_RESULTS_DIR,
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/register`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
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
    },
  ],
})
