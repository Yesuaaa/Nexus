import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"
import { observeReads, workspace } from "./support/pg031-module"

configureRegressionTest()

test("PG-031-F001-A001-T002 disabled module returns not found", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const reads = observeReads(page)
  const response = await page.goto("/module/service-operations")
  await expect(workspace(page)).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Service Operations", exact: true }),
  ).toHaveCount(0)
  expect
    .soft(reads.filter((path) => path.startsWith("/api/modules")))
    .toEqual([])
  expect(response?.status()).toBe(404)
})
