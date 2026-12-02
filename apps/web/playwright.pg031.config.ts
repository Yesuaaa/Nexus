import { defineConfig, devices } from "@playwright/test"

const mode = process.env.PG031_MODE
const disabledOrigin = process.env.PG031_DISABLED_ORIGIN
if (
  mode === "disabled" &&
  (!disabledOrigin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(disabledOrigin))
)
  throw new Error(
    "PG031_DISABLED_ORIGIN must point to the owned loopback Next app with the disabled registry",
  )

const origin =
  mode === "disabled"
    ? disabledOrigin
    : process.env.PG031_PRODUCTION === "1"
      ? "http://127.0.0.1:5317"
      : "http://127.0.0.1:5313"

export default defineConfig({
  testDir: mode === "integration" ? "./e2e-integrated" : "./e2e",
  testMatch:
    mode === "integration"
      ? "**/pg031-rewrite.spec.ts"
      : mode === "disabled"
        ? "**/pg031-disabled.scenario.ts"
        : ["**/pg031.spec.ts", "**/superadmin-module-access.spec.ts"],
  workers: 1,
  retries: 0,
  timeout: 60_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: origin,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
})
