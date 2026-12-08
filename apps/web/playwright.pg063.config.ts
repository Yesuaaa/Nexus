import { defineConfig, devices } from "@playwright/test"
import { existsSync, readdirSync } from "node:fs"
import { dirname, resolve } from "node:path"

const web = import.meta.dirname
const listOnly = process.argv.includes("--list")
const suppliedOrigin = process.env.PG063_MOCK_ORIGIN

if (process.env.NEXUS_E2E_LIVE === "1") {
  throw new Error("PG-063 mocked Chromium cannot use live regression mode")
}
if (!listOnly) {
  const root = resolve(web, "../..")
  if (
    !/^\.pg063-browser-[a-f0-9]{32}$/i.test(root.split(/[\\/]/).at(-1) ?? "")
  ) {
    throw new Error("Run PG-063 Chromium in its task-owned source mirror")
  }
  for (const directory of [web, dirname(web), root]) {
    if (
      existsSync(directory) &&
      readdirSync(directory).some((name) => /^\.env(?:$|\.)/i.test(name))
    ) {
      throw new Error("Unexpected inherited environment file in PG-063 mirror")
    }
  }
  if (
    !suppliedOrigin ||
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(suppliedOrigin)
  ) {
    throw new Error(
      "PG-063 Chromium requires a separately verified owned listener",
    )
  }
}

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["staff-workload/*.spec.ts", "auth/portal-regression.spec.ts"],
  retries: 0,
  workers: 1,
  use: {
    baseURL: suppliedOrigin,
    trace: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
})
