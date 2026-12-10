import { expect, test, type Page } from "@playwright/test"
import { Permissions } from "../../src/features/auth/model/permissions"
import {
  configureRegressionTest,
  live,
  regressionAppearance,
  restoreSession,
  storedTokens,
} from "../regression-support"

configureRegressionTest()

/** Opens a service row's ⋯ menu and picks an action, e.g. "Edit". */
async function chooseServiceAction(
  page: Page,
  service: string,
  action: string,
) {
  await page
    .getByRole("button", { name: `More actions for ${service}`, exact: true })
    .click()
  await page.getByRole("menuitem", { name: action, exact: true }).click()
}

test.describe("Service management", () => {
  test.skip(live, "Live mode uses the supplied accounts against the real API")

  test("read-only service permission hides every mutation action", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN", {
      account: {
        permissions: [Permissions.SERVICES_READ, Permissions.DEPARTMENTS_READ],
      },
    })
    await page.goto("/services")
    await expect(
      page.getByRole("rowheader", { name: "Test Service" }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Create Service", exact: true }),
    ).toHaveCount(0)
    await page
      .getByRole("button", {
        name: "More actions for Test Service",
        exact: true,
      })
      .click()
    // Read-only users get a menu with only the view action.
    await expect(page.getByRole("menuitem")).toHaveCount(1)
    for (const name of [
      "Edit",
      "Activate service",
      "Deactivate service",
      "Delete service",
    ]) {
      await expect(
        page.getByRole("menuitem", { name, exact: true }),
      ).toHaveCount(0)
    }
    await page
      .getByRole("menuitem", { name: "View service", exact: true })
      .click()
    const detailsPanel = page.getByRole("dialog")
    await expect(detailsPanel).toContainText(
      "A service used by the regression suite.",
    )
    await expect(
      detailsPanel.getByRole("button", { name: "Edit service", exact: true }),
    ).toHaveCount(0)
    const panelBounds = await detailsPanel.boundingBox()
    expect(panelBounds).not.toBeNull()
    expect(panelBounds?.x).toBeGreaterThan(600)
    expect(panelBounds?.width).toBeLessThan(620)
  })

  test("service image picker accepts JPEG, PNG, and WebP files", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    await page
      .getByRole("button", { name: "Create Service", exact: true })
      .click()
    const dialog = page.getByRole("dialog")
    const input = dialog.locator("#service-image")
    await expect(input).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp",
    )
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lY4AAAAASUVORK5CYII=",
      "base64",
    )
    for (const [extension, mimeType] of [
      ["jpg", "image/jpeg"],
      ["png", "image/png"],
      ["webp", "image/webp"],
    ] as const) {
      await input.setInputFiles({
        name: `service.${extension}`,
        mimeType,
        buffer: image,
      })
      await expect(
        dialog.getByRole("button", { name: "Remove image", exact: true }),
      ).toBeVisible()
      await expect(dialog.getByRole("alert")).toHaveCount(0)
      await dialog
        .getByRole("button", { name: "Remove image", exact: true })
        .click()
    }

    for (const invalidFile of [
      {
        name: "animated.gif",
        mimeType: "image/gif",
        buffer: Buffer.from("GIF89a"),
      },
      {
        name: "vector.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
      },
      {
        name: "empty.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(0),
      },
      {
        name: "oversized.webp",
        mimeType: "image/webp",
        buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
      },
    ]) {
      await input.setInputFiles(invalidFile)
      await expect(dialog.getByRole("alert")).toContainText(
        "Choose a JPEG, PNG, or WebP image up to 2 MB",
      )
      await expect(
        dialog.getByRole("button", { name: "Remove image", exact: true }),
      ).toHaveCount(0)
    }
  })

  test("service search shows aligned skeleton rows before its empty result", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    const table = page.getByRole("table", { name: "Services", exact: true })
    await expect(
      table.getByRole("rowheader", { name: "Test Service", exact: true }),
    ).toBeVisible()

    await page.clock.install()
    await page.clock.pauseAt(new Date())
    await page
      .getByRole("searchbox", { name: "Search services", exact: true })
      .fill("missing service for skeleton test")
    await expect(table).toHaveAttribute("aria-busy", "true")
    await expect(table.getByRole("status")).toHaveText("Loading services…")
    const skeletonRows = table.getByRole("rowgroup").nth(1).getByRole("row")
    await expect(skeletonRows).toHaveCount(10)
    await expect(skeletonRows.first().getByRole("cell")).toHaveCount(6)

    await page.clock.runFor(200)
    await expect(table.getByRole("status")).toContainText("No results for")
  })

  test("service wizard persists consultation and a single recurring package after reload", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    await chooseServiceAction(page, "Test Service", "Edit")
    const dialog = page.getByRole("dialog")
    const selectStep = (name: string) =>
      dialog
        .getByRole("navigation", { name: "Service form progress" })
        .getByRole("button", { name })
        .click()
    await selectStep("Benefits")
    await dialog.getByRole("button", { name: "Add Benefit" }).click()
    await dialog.getByLabel("Benefit Title").fill("Launch with confidence")
    await dialog
      .getByLabel("Benefit Description")
      .fill("A guided process from discovery through delivery.")
    await page.mouse.click(2, 2)
    await page.keyboard.press("Escape")
    await expect(dialog.getByLabel("Benefit Title")).toHaveValue(
      "Launch with confidence",
    )
    await selectStep("Requirements")
    await dialog
      .getByRole("textbox", { name: /Client Requirements/ })
      .fill("  Brand guide  \n\nProject brief")
    await dialog
      .getByLabel("Consultation is required before proceeding")
      .check()
    await dialog.getByLabel("Consultation Notes").fill("Discuss project scope")
    await selectStep("Packages")
    await expect(dialog.getByLabel("Package Name")).toHaveValue(
      "Standard service",
    )
    await dialog.getByLabel("Package Name").fill("Monthly support")
    await dialog
      .getByLabel("Included feature 1 for Monthly support")
      .fill("Monthly review")
    await dialog.getByLabel("Pricing Model", { exact: true }).click()
    await page.getByRole("option", { name: "Recurring", exact: true }).click()
    await dialog.getByLabel("Amount (PHP)").fill("1500.50")
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      "Select a billing interval for package 1",
    )
    await dialog.getByLabel("Billing Interval").click()
    await page.getByRole("option", { name: "Monthly", exact: true }).click()
    const saved = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        new URL(request.url()).pathname === "/api/services/service-1",
    )
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    expect((await saved).postDataJSON()).toMatchObject({
      clientRequirements: ["Brand guide", "Project brief"],
      requiresConsultation: true,
      consultationNotes: "Discuss project scope",
      keyBenefits: [
        {
          title: "Launch with confidence",
          description: "A guided process from discovery through delivery.",
        },
      ],
      pricingTemplateId: null,
      pricingTemplate: null,
      packages: [
        expect.objectContaining({
          name: "Monthly support",
          pricingModel: "RECURRING",
          amount: 1500.5,
          currency: "PHP",
          billingInterval: "MONTHLY",
          isPricingPublic: true,
        }),
      ],
    })
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await chooseServiceAction(page, "Test Service", "View service")
    for (const text of [
      "Brand guide; Project brief",
      "Discuss project scope",
    ]) {
      await expect(dialog).toContainText(text)
    }
    const packageCard = dialog
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "Monthly support" }) })
    const dark = regressionAppearance === "dark"
    const packageTextColor = dark ? "rgb(164, 179, 203)" : "rgb(82, 102, 134)"
    await expect(packageCard).toHaveCSS(
      "border-top-color",
      dark ? "rgb(41, 53, 72)" : "rgb(232, 235, 239)",
    )
    await expect(
      packageCard.getByText("A service used by the regression suite.", {
        exact: true,
      }),
    ).toHaveCSS("color", packageTextColor)
    await expect(packageCard.getByText("Monthly review")).toHaveCSS(
      "color",
      packageTextColor,
    )
    await dialog.getByRole("button", { name: "Close details" }).click()
    await chooseServiceAction(page, "Test Service", "Edit")
    await selectStep("Benefits")
    await expect(dialog.getByLabel("Benefit Title")).toHaveValue(
      "Launch with confidence",
    )
    await selectStep("Requirements")
    await expect(dialog.getByLabel("Consultation Notes")).toHaveValue(
      "Discuss project scope",
    )
    await dialog
      .getByLabel("Consultation is required before proceeding")
      .uncheck()
    await selectStep("Packages")
    await expect(dialog.getByLabel("Package Name")).toHaveValue(
      "Monthly support",
    )
    await expect(dialog.getByLabel("Billing Interval")).toContainText("Monthly")
    const updated = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        new URL(request.url()).pathname === "/api/services/service-1",
    )
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    // Only what changed is sent, so nothing else can be overwritten.
    expect((await updated).postDataJSON()).toEqual({
      requiresConsultation: false,
      consultationNotes: null,
      updatedAt: "2026-01-01T00:00:00.000Z",
    })
    await expect(dialog).toHaveCount(0)
  })

  test("a stale service edit loads the latest version and keeps what was typed", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    const saves: unknown[] = []
    const latest = {
      id: "service-1",
      name: "Test Service",
      description: "Changed by another admin.",
      iconKey: "sparkles",
      imageUrl: null,
      imageAltText: null,
      clientRequirements: [],
      requiresConsultation: false,
      consultationNotes: null,
      keyBenefits: [],
      isActive: false,
      pricingTemplateId: null,
      pricingTemplate: null,
      packages: [],
      departments: [
        { id: "dept-1", name: "Engineering", code: "ENG", color: "teal" },
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    }
    await page.route("**/api/services/service-1", async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({ json: { service: latest } })
      saves.push(route.request().postDataJSON())
      return saves.length === 1
        ? route.fulfill({
            status: 409,
            json: {
              error:
                "Someone else changed this service. Review the latest version and save again.",
              code: "SERVICE_CHANGED",
            },
          })
        : route.fulfill({
            json: { service: { ...latest, name: "Renamed Service" } },
          })
    })
    await page.goto("/services")
    await chooseServiceAction(page, "Test Service", "Edit")
    const dialog = page.getByRole("dialog")
    const selectStep = (name: string) =>
      dialog
        .getByRole("navigation", { name: "Service form progress" })
        .getByRole("button", { name })
        .click()
    await dialog.getByLabel("Service Name").fill("Renamed Service")
    await selectStep("Packages")
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(dialog.getByRole("alert")).toContainText(
      "Someone else changed this service.",
    )
    await selectStep("Details")
    await expect(dialog.getByLabel("Service Name")).toHaveValue(
      "Renamed Service",
    )
    await expect(dialog.getByLabel("Description")).toHaveValue(
      "Changed by another admin.",
    )
    await selectStep("Packages")
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(dialog).toHaveCount(0)
    expect(saves).toEqual([
      { name: "Renamed Service", updatedAt: "2026-01-01T00:00:00.000Z" },
      { name: "Renamed Service", updatedAt: "2026-02-01T00:00:00.000Z" },
    ])
    await expect(
      page.getByRole("row").filter({ hasText: "Renamed Service" }),
    ).toContainText("Inactive")
  })

  test("service packages can be added and reduced to one during editing", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    await chooseServiceAction(page, "Test Service", "Edit")
    const dialog = page.getByRole("dialog")
    const selectStep = (name: string) =>
      dialog
        .getByRole("navigation", { name: "Service form progress" })
        .getByRole("button", { name })
        .click()
    await selectStep("Packages")
    await expect(dialog.getByLabel("Package Name")).toHaveCount(1)
    await dialog.getByRole("button", { name: "Add Package" }).click()
    await dialog.getByRole("button", { name: "Add Package" }).click()
    await expect(
      dialog.getByRole("button", { name: "Add Package" }),
    ).toBeDisabled()
    await dialog.getByRole("button", { name: "Actions for Package 3" }).click()
    await page.getByRole("menuitem", { name: "Remove package" }).click()
    await expect(
      dialog.getByRole("button", { name: "Add Package" }),
    ).toBeEnabled()
    for (const [index, name] of ["Starter", "Premium"].entries()) {
      await dialog.getByLabel("Package Name").nth(index).fill(name)
      await dialog
        .getByLabel("Description", { exact: true })
        .nth(index)
        .fill(`${name} support package`)
      await dialog
        .getByLabel(`Included feature 1 for ${name}`)
        .fill(" Email support ")
      await dialog
        .getByRole("region", { name: `General information for ${name}` })
        .getByRole("button", { name: "Add feature" })
        .click()
      await dialog
        .getByLabel(`Included feature 2 for ${name}`)
        .fill("Monthly review")
    }
    await dialog.getByLabel("Recommended", { exact: true }).first().check()
    await dialog
      .getByRole("button", { name: /Starter.*Custom quotation/ })
      .click()
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    const source = dialog.getByRole("button", { name: "Reorder Premium" })
    const target = dialog.getByRole("button", { name: "Reorder Starter" })
    await source.scrollIntoViewIfNeeded()
    const from = await source.boundingBox()
    const to = await target.boundingBox()
    if (!from || !to) throw new Error("Package drag handles are unavailable")
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
      steps: 20,
    })
    await page.mouse.up()
    await expect(
      dialog.getByRole("button", { name: /Premium.*Custom quotation/ }),
    ).toHaveAttribute("aria-expanded", "false")
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    await dialog
      .getByRole("button", { name: /Starter.*Custom quotation/ })
      .click()
    await expect(dialog.getByLabel("Package Name").first()).toHaveValue(
      "Premium",
    )
    await dialog.getByRole("button", { name: "Reorder Premium" }).focus()
    await page.keyboard.press("ArrowDown")
    await expect(dialog.getByLabel("Package Name").first()).toHaveValue(
      "Starter",
    )
    await dialog.getByRole("button", { name: "Actions for Premium" }).click()
    await page.getByRole("menuitem", { name: "Move up" }).click()
    await expect(dialog.getByLabel("Package Name").first()).toHaveValue(
      "Premium",
    )
    await dialog.getByRole("button", { name: "Actions for Premium" }).click()
    await page.getByRole("menuitem", { name: "Move down" }).click()
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    await expect(
      dialog.getByRole("button", { name: /Premium.*Custom quotation/ }),
    ).toHaveAttribute("aria-expanded", "false")
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    await dialog.getByLabel("Included feature 1 for Premium").clear()
    await dialog.getByLabel("Included feature 2 for Premium").clear()
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      "Add at least one included feature to package 2",
    )
    await expect(
      dialog.getByRole("button", { name: /Premium.*Custom quotation/ }),
    ).toHaveAttribute("aria-expanded", "true")
    await dialog
      .getByLabel("Included feature 1 for Premium")
      .fill("Email support")
    await dialog
      .getByLabel("Included feature 2 for Premium")
      .fill("Monthly review")
    const saved = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        new URL(request.url()).pathname === "/api/services/service-1",
    )
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    expect((await saved).postDataJSON()).toMatchObject({
      pricingTemplateId: null,
      pricingTemplate: null,
      packages: [
        expect.objectContaining({
          name: "Starter",
          includedFeatures: ["Email support", "Monthly review"],
          isRecommended: true,
          displayOrder: 0,
        }),
        expect.objectContaining({ name: "Premium", displayOrder: 1 }),
      ],
    })
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await chooseServiceAction(page, "Test Service", "Edit")
    await selectStep("Packages")
    await expect(dialog.getByLabel("Package Name").first()).toHaveValue(
      "Starter",
    )
    await dialog
      .getByRole("button", { name: /Premium.*Custom quotation/ })
      .click()
    await expect(dialog.getByLabel("Package Name").last()).toHaveValue(
      "Premium",
    )
    await dialog.getByRole("button", { name: "Actions for Premium" }).click()
    await page.getByRole("menuitem", { name: "Remove package" }).click()
    const updated = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        new URL(request.url()).pathname === "/api/services/service-1",
    )
    await dialog.getByRole("button", { name: "Save Changes" }).click()
    expect((await updated).postDataJSON()).toMatchObject({
      packages: [expect.objectContaining({ name: "Starter" })],
    })
    await expect(dialog).toHaveCount(0)
  })

  test("service deletion requires deactivation and explicit confirmation", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    const actions = page.getByRole("button", {
      name: "More actions for Test Service",
    })
    await actions.click()
    await expect(
      page.getByRole("menuitem", { name: "Delete service" }),
    ).toHaveCount(0)
    await page.getByRole("menuitem", { name: "Deactivate service" }).click()
    await page
      .getByRole("button", { name: "Deactivate Service", exact: true })
      .click()
    await expect(
      page.getByRole("row").filter({ hasText: "Test Service" }),
    ).toContainText("Inactive")
    await actions.click()
    await page.getByRole("menuitem", { name: "Delete service" }).click()
    await page.getByRole("button", { name: "Cancel", exact: true }).click()
    await expect(
      page.getByRole("rowheader", { name: "Test Service" }),
    ).toBeVisible()
    await actions.click()
    await page.getByRole("menuitem", { name: "Delete service" }).click()
    await page
      .getByRole("button", { name: "Delete service", exact: true })
      .click()
    await expect(
      page.getByText("No services have been created yet."),
    ).toBeVisible()
  })

  test("service descriptions render untrusted markup as text", async ({
    page,
  }) => {
    const payload = '<img src=x onerror="window.__regressionXss=true">'
    await restoreSession(page, "ADMIN", {
      initialServices: [
        {
          id: "unsafe",
          name: "Untrusted service",
          description: payload,
          iconKey: "sparkles",
          imageUrl: null,
          imageAltText: null,
          clientRequirements: [],
          requiresConsultation: false,
          consultationNotes: null,
          keyBenefits: [],
          isActive: true,
          pricingTemplateId: null,
          pricingTemplate: null,
          packages: [],
          departments: [],
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    })
    await page.goto("/services")
    await expect(page.getByText(payload, { exact: true })).toBeVisible()
    await chooseServiceAction(page, "Untrusted service", "View service")
    await expect(page.getByRole("dialog")).toContainText(payload)
    expect(
      await page.evaluate(() => Reflect.get(window, "__regressionXss")),
    ).toBeUndefined()
    await expect(page.locator('img[src="x"]')).toHaveCount(0)
  })

  for (const status of [403, 500]) {
    test(`service list handles HTTP ${status} and recovers on retry`, async ({
      page,
    }) => {
      await restoreSession(page, "ADMIN")
      let allowRetry = false
      await page.route("**/api/services", async (route) => {
        if (allowRetry) {
          await route.fallback()
          return
        }

        await route.fulfill({
          status,
          json: { error: "Service list unavailable" },
        })
      })
      await page.goto("/services")
      await expect(
        page.getByRole("table", { name: "Services" }).getByRole("alert"),
      ).toContainText("Service list unavailable")
      expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
      await expect(
        page.getByRole("rowheader", { name: "Test Service" }),
      ).toHaveCount(0)
      allowRetry = true
      await page.getByRole("button", { name: "Try again" }).click()
      await expect(
        page.getByRole("rowheader", { name: "Test Service" }),
      ).toBeVisible()
    })
  }

  for (const packageCount of [1, 2]) {
    test(`service creation with ${packageCount} package(s) validates department selection and preserves rejected edits`, async ({
      page,
    }) => {
      await restoreSession(page, "ADMIN")
      await page.goto("/services")
      await page
        .getByRole("button", { name: "Create Service", exact: true })
        .click()
      const dialog = page.getByRole("dialog")
      await dialog.getByLabel("Service Name").fill("Consulting")
      const type = packageCount === 1 ? "image/jpeg" : "image/png"
      const base64 = await page.evaluate((mimeType) => {
        const canvas = document.createElement("canvas")
        canvas.width = 10
        canvas.height = 10
        canvas.getContext("2d")!.fillRect(0, 0, 10, 10)
        return canvas.toDataURL(mimeType).split(",")[1]!
      }, type)
      await dialog.locator('input[type="file"]').setInputFiles({
        name: packageCount === 1 ? "cover.jpg" : "cover.png",
        mimeType: type,
        buffer: Buffer.from(base64, "base64"),
      })
      await expect(
        dialog.locator('img[src^="data:image/webp;base64,"]'),
      ).toBeVisible()
      await dialog
        .getByLabel("Description", { exact: false })
        .fill("Business consulting")
      await dialog
        .getByRole("button", { name: "Continue", exact: true })
        .click()
      await expect(dialog.getByRole("alert")).toHaveText(
        "Please select at least one responsible department",
      )
      await page
        .getByRole("button", { name: "Select responsible departments" })
        .click()
      await page.getByRole("menuitemcheckbox", { name: "Engineering" }).click()
      await page.keyboard.press("Escape")
      for (let step = 0; step < 3; step++) {
        await dialog
          .getByRole("button", { name: "Continue", exact: true })
          .click()
      }
      await expect(dialog.getByText(/Step 4 of 4/)).toBeVisible()
      const packageNames = ["Starter", "Premium"].slice(0, packageCount)
      if (packageCount === 2)
        await dialog.getByRole("button", { name: "Add Package" }).click()
      for (const [index, name] of packageNames.entries()) {
        await dialog.getByLabel("Package Name").nth(index).fill(name)
        await dialog
          .getByLabel("Description", { exact: true })
          .nth(index)
          .fill(`${name} consulting`)
        await dialog
          .getByLabel(`Included feature 1 for ${name}`)
          .fill("Business analysis")
      }
      const created = page.waitForRequest(
        (request) =>
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/services",
      )
      await dialog
        .getByRole("button", { name: "Create Service", exact: true })
        .click()
      expect((await created).postDataJSON()).toEqual({
        name: "Consulting",
        description: "Business consulting",
        iconKey: "sparkles",
        departmentIds: ["dept-1"],
        isActive: true,
        imageDataUrl: expect.stringMatching(/^data:image\/webp;base64,/),
        imageAltText: "Consulting image",
        removeImage: false,
        clientRequirements: [],
        requiresConsultation: false,
        requiresAgreement: true,
        requiresPayment: true,
        requiresQuotationApproval: false,
        consultationNotes: null,
        keyBenefits: [],
        pricingTemplateId: null,
        pricingTemplate: null,
        packages: packageNames.map((name) =>
          expect.objectContaining({
            name,
            includedFeatures: ["Business analysis"],
          }),
        ),
      })
      await expect(
        page.getByRole("rowheader", { name: "Consulting", exact: true }),
      ).toBeVisible()
      await chooseServiceAction(page, "Consulting", "Edit")
      await dialog.getByLabel("Service Name").fill("Updated Consulting")
      await page.route("**/api/services/service-2", (route) =>
        route.fulfill({ status: 403, json: { error: "Permission revoked" } }),
      )
      const updates: string[] = []
      page.on("request", (request) => {
        if (
          request.method() === "PUT" &&
          new URL(request.url()).pathname === "/api/services/service-2"
        )
          updates.push(request.url())
      })
      for (let step = 0; step < 3; step++) {
        await expect(
          dialog.getByRole("button", { name: "Save Changes" }),
        ).toHaveCount(0)
        await dialog.getByRole("button", { name: "Next", exact: true }).click()
      }
      expect(updates).toEqual([])
      await dialog.getByRole("button", { name: "Save Changes" }).click()
      await expect(dialog.getByRole("alert")).toHaveText("Permission revoked")
      expect(updates).toHaveLength(1)
      await dialog
        .getByRole("navigation", { name: "Service form progress" })
        .getByRole("button", { name: "Details" })
        .click()
      await expect(dialog.getByLabel("Service Name")).toHaveValue(
        "Updated Consulting",
      )
      await dialog.getByRole("button", { name: "Close dialog" }).click()
      await page.getByRole("button", { name: "Discard changes" }).click()
      await expect(
        page.getByRole("rowheader", { name: "Consulting", exact: true }),
      ).toBeVisible()
    })
  }

  test("services cannot be created without a responsible department", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN", {
      initialDepartments: [],
      initialServices: [],
    })
    await page.goto("/services")
    await page
      .getByRole("button", { name: "Create Service", exact: true })
      .click()
    await expect(
      page.getByText("Create a department before creating a service."),
    ).toBeVisible()
    await expect(
      page
        .getByRole("dialog")
        .getByRole("button", { name: "Continue", exact: true }),
    ).toBeDisabled()
  })
})
