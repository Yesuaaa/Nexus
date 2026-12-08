import { defineConfig, devices } from "@playwright/test"
if (
  !/^\.pg063-browser-[a-f0-9]{32}$/.test(
    new URL("../../", import.meta.url).pathname
      .split("/")
      .filter(Boolean)
      .at(-1) ?? "",
  )
)
  throw new Error("PG-063 rewrite config requires an owned source mirror")
if (process.env.PG063_REWRITE_ORIGIN !== "http://127.0.0.1:51965")
  throw new Error("Missing verified rewrite origin")
export default defineConfig({
  testDir: "./e2e-integrated",
  testMatch: "staff-workload.pg063.spec.ts",
  workers: 1,
  retries: 0,
  use: { trace: "off", video: "off", screenshot: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
})
