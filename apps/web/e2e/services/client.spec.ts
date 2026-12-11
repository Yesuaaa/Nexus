import { expect, test } from "@playwright/test"
import type { Service } from "../../src/features/services/api/services-api"
import {
  configureRegressionTest,
  live,
  restoreSession,
} from "../regression-support"
import { responseGate } from "../support/pg021-response-gate"

configureRegressionTest()

test.describe("Client service requests", () => {
  test.skip(live, "Live mode uses the supplied accounts against the real API")

  test("unavailable bookings stay visible with the booking control disabled", async ({
    page,
  }) => {
    const service: Service & { bookingAvailable: boolean } = {
      id: "unavailable-service",
      name: "Website Design",
      description: "Design and launch your website.",
      iconKey: "design",
      imageUrl: null,
      imageAltText: null,
      clientRequirements: [],
      requiresConsultation: false,
      consultationNotes: null,
      keyBenefits: [],
      isActive: true,
      bookingAvailable: false,
      pricingTemplateId: null,
      pricingTemplate: null,
      departments: [],
      packages: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }
    await restoreSession(page, "USER", { initialServices: [service] })
    await page.goto("/services")
    await page.getByRole("button", { name: "Explore Website Design" }).click()
    const booking = page.getByRole("button", {
      name: "Continue to requirements",
    })
    const unavailable = page.getByText("Booking is temporarily unavailable", {
      exact: true,
    })
    await expect(booking).toBeDisabled()
    await expect(unavailable).toBeVisible()
    await expect(booking).toHaveAccessibleDescription(
      "Booking is temporarily unavailable",
    )

    service.bookingAvailable = true
    await page.reload()
    await expect(booking).toBeEnabled()
    await expect(unavailable).toHaveCount(0)
  })

  for (const width of [390, 1280, 1920]) {
    for (const packageCount of [0, 1, 2]) {
      test(`client package card sizing with ${packageCount} packages at ${width}px`, async ({
        page,
      }, testInfo) => {
        await page.setViewportSize({ width, height: 1000 })
        const timestamp = "2026-01-01T00:00:00.000Z"
        await restoreSession(page, "USER", {
          initialServices: [
            {
              id: "layout-service",
              name: "Layout Service",
              description: "Support for your next project.",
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
              departments: [],
              createdAt: timestamp,
              updatedAt: timestamp,
              packages: Array.from({ length: packageCount }, (_, index) => ({
                id: `package-${index}`,
                name: `Package ${index + 1}`,
                description: "Project support.",
                includedFeatures: ["Dedicated specialist"],
                pricingModel: "CUSTOM_QUOTE",
                currency: "PHP",
                amount: null,
                billingInterval: null,
                isPricingPublic: false,
                isActive: true,
                isRecommended: packageCount !== 2 && index === 0,
                displayOrder: index,
                createdAt: timestamp,
                updatedAt: timestamp,
              })),
            },
          ],
        })
        await page.goto("/services")
        await page
          .getByRole("button", { name: "Explore Layout Service" })
          .click()
        const cards = page
          .getByRole("group", {
            name: "Packages & pricing",
          })
          .getByRole("article")
        await expect(cards).toHaveCount(packageCount === 0 ? 1 : 3)
        await expect(cards.filter({ hasText: "Not offered" })).toHaveCount(
          packageCount === 0 ? 0 : 3 - packageCount,
        )
        if (packageCount > 0) {
          await expect(
            page.getByRole("button", { name: "Select Package 1" }),
          ).toHaveAttribute("aria-pressed", "true")
        }
        if (packageCount === 1 && width >= 1280) {
          const positions = await cards.evaluateAll((elements) =>
            elements.map((element) => element.getBoundingClientRect().left),
          )
          expect(positions[1]).toBeLessThan(positions[0])
          expect(positions[0]).toBeLessThan(positions[2])
        }
        const bounds = await cards.evaluateAll((elements) =>
          elements.map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              width: rect.width,
              height: rect.height,
              overflow: element.scrollWidth > element.clientWidth,
            }
          }),
        )
        for (const card of bounds) {
          expect(card.width).toBeGreaterThanOrEqual(width >= 1280 ? 140 : 280)
          expect(card.overflow).toBe(false)
        }
        await cards.first().scrollIntoViewIfNeeded()
        await page.screenshot({ path: testInfo.outputPath("card-layout.png") })
      })
    }
  }

  for (const width of [1280, 390]) {
    test(`client selects service packages and returns to the catalog at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: 900 })
      const requestPosts: string[] = []
      page.on("request", (request) => {
        if (
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/client/service-requests"
        ) {
          requestPosts.push(request.url())
        }
      })
      const timestamp = "2026-01-01T00:00:00.000Z"
      const basePackage = {
        description: "Social media support for your business.",
        includedFeatures: ["Content calendar", "Monthly reporting"],
        pricingModel: "RECURRING" as const,
        currency: "PHP",
        amount: "2500.00",
        billingInterval: "MONTHLY" as const,
        isPricingPublic: true,
        isActive: true,
        isRecommended: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      await restoreSession(page, "USER", {
        initialServices: [
          {
            id: "social-service",
            name: "Social Media Management",
            description: "Grow your brand and connect with your audience.",
            iconKey: "social",
            imageUrl: null,
            imageAltText: null,
            clientRequirements: ["Brand guidelines", "Target audience"],
            requiresConsultation: true,
            consultationNotes:
              "We will discuss your goals and target audience.",
            keyBenefits: [],
            isActive: true,
            pricingTemplateId: null,
            pricingTemplate: null,
            departments: [],
            createdAt: timestamp,
            updatedAt: timestamp,
            packages: [
              {
                ...basePackage,
                id: "weekly",
                name: "Weekly Spark",
                displayOrder: 0,
                billingInterval: "WEEKLY",
                amount: "750.00",
                includedFeatures: [
                  "Dedicated specialist",
                  "2 rounds of revisions",
                  "48-hour response time",
                  "Source files included",
                ],
              },
              {
                ...basePackage,
                id: "starter",
                name: "Starter",
                displayOrder: 1,
                isRecommended: true,
              },
              {
                ...basePackage,
                id: "custom",
                name: "Custom plan",
                displayOrder: 2,
                isPricingPublic: false,
                amount: "99999.00",
              },
              {
                ...basePackage,
                id: "growth",
                name: "Growth plan",
                displayOrder: 3,
              },
              {
                ...basePackage,
                id: "annual",
                name: "Annual plan",
                displayOrder: 4,
                billingInterval: "YEARLY",
              },
              {
                ...basePackage,
                id: "retired",
                name: "Retired package",
                displayOrder: 0,
                isActive: false,
              },
            ],
          },
        ],
      })
      await page.route(
        "**/api/client/services/social-service/specialists",
        async (route) => {
          await route.fulfill({ json: { specialists: [] } })
        },
      )
      await page.goto("/services")
      await expect(
        page.locator(
          "#app-sidebar, [data-portal-topbar], main[aria-label='Services catalog']",
        ),
      ).toHaveCount(3)
      const shellColors =
        width === 1280
          ? await page
              .locator(
                "#app-sidebar, [data-portal-topbar], main[aria-label='Services catalog']",
              )
              .evaluateAll((elements) =>
                elements.map(
                  (element) => getComputedStyle(element).backgroundColor,
                ),
              )
          : null
      await page
        .getByRole("button", { name: "Explore Social Media Management" })
        .click()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(
        page.getByRole("heading", {
          name: "Social Media Management",
          exact: true,
        }),
      ).toBeVisible()
      await expect(page.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        "2",
      )
      await expect(page.getByText("Recommended", { exact: true })).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Select Starter", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
      if (width === 1280) {
        const ratio = await page
          .getByRole("complementary", { name: "Request summary" })
          .evaluate((summary) => {
            const grid = summary.parentElement!
            const gap = Number.parseFloat(getComputedStyle(grid).columnGap)
            return (
              summary.getBoundingClientRect().width /
              (grid.getBoundingClientRect().width - gap)
            )
          })
        expect(ratio).toBeCloseTo(0.25, 2)
      }
      await expect(
        page.getByText("Retired package", { exact: true }),
      ).toHaveCount(0)
      await expect(page.getByText(/99,999/)).toHaveCount(0)
      await expect(
        page.getByRole("button", { name: "Continue to requirements" }),
      ).toBeEnabled()
      const packageCards = page
        .getByRole("group", { name: "Packages & pricing" })
        .getByRole("article")
      await expect(packageCards).toHaveCount(5)
      await expect(
        packageCards.filter({
          has: page.getByRole("heading", { name: "Starter", exact: true }),
        }),
      ).not.toContainText("Dedicated specialist")
      const cardLayout = await packageCards.evaluateAll((cards) =>
        cards.map((card) => {
          const bounds = card.getBoundingClientRect()
          return {
            left: bounds.left,
            right: bounds.right,
            top: bounds.top,
            width: bounds.width,
            buttonTop: card.querySelector("button")!.getBoundingClientRect()
              .top,
          }
        }),
      )
      const firstRow = cardLayout.filter(
        (card) => Math.abs(card.top - cardLayout[0].top) < 1,
      )
      for (const card of cardLayout) {
        expect(Math.abs(card.width - cardLayout[0].width)).toBeLessThan(1)
      }
      for (const card of firstRow) {
        expect(Math.abs(card.buttonTop - firstRow[0].buttonTop)).toBeLessThan(1)
      }
      await expect(
        page.getByRole("button", { name: "Select Starter", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
      await expect(
        page.getByRole("complementary", { name: "Request summary" }),
      ).toContainText("Starter")
      await expect(page.getByRole("status")).toContainText("₱2,500")
      await expect(page.getByRole("status")).toContainText("/ month")
      await page.getByRole("group", { name: "Packages & pricing" }).screenshot({
        path: testInfo.outputPath("packages.png"),
      })
      await expect(
        page.getByRole("button", { name: "Select Starter", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
      await page
        .getByRole("button", { name: "Select Custom plan", exact: true })
        .click()
      await expect(page.getByRole("status")).toContainText(
        "Pricing will be confirmed",
      )
      await expect(
        page.getByText("Consultation required", { exact: true }),
      ).toBeVisible()
      await page
        .getByRole("button", { name: "Continue to requirements" })
        .click()
      await expect(
        page.getByRole("heading", {
          name: "Share Your Requirements",
          exact: true,
        }),
      ).toBeVisible()
      await expect(page.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        "3",
      )
      await expect(
        page.getByRole("complementary", { name: "Project context" }),
      ).toContainText("Custom plan")
      await expect(
        page.getByText("Brand guidelines", { exact: true }),
      ).toBeVisible()
      await page
        .getByRole("textbox", { name: "Project goals", exact: true })
        .scrollIntoViewIfNeeded()
      await page.screenshot({ path: testInfo.outputPath("requirements.png") })
      await page
        .getByRole("button", { name: "Save requirements", exact: true })
        .click()
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(3)
      const submitRequest = page.getByRole("button", {
        name: "Submit service request for review",
        exact: true,
      })
      await submitRequest.click()
      await expect(page.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        "3",
      )
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(3)
      await expect(
        page.getByRole("textbox", { name: "Project goals", exact: true }),
      ).toBeFocused()
      await page
        .getByRole("textbox", { name: "Project goals", exact: true })
        .fill("Increase awareness and generate qualified leads.")
      await page
        .getByRole("textbox", { name: "Project requirements", exact: true })
        .fill("Create a content calendar and 12 posts each month.")
      await page
        .getByRole("textbox", { name: "Expected timeline", exact: true })
        .fill("Launch within six weeks, with a flexible start date.")
      await page
        .getByRole("textbox", { name: /^Additional details/ })
        .fill(
          "Our audience is small business owners. Follow our existing brand colors.",
        )
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0)
      await page
        .getByRole("button", { name: "Save requirements", exact: true })
        .click()
      await expect(page.getByRole("status")).toContainText(
        "Saved in this browser tab.",
      )
      await page.getByRole("button", { name: "Back to packages" }).click()
      await expect(
        page.getByRole("button", { name: "Select Custom plan", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
      await page
        .getByRole("button", { name: "Select Starter", exact: true })
        .click()
      await page
        .getByRole("button", { name: "Continue to requirements" })
        .click()
      await expect(
        page.getByRole("textbox", { name: "Project goals", exact: true }),
      ).toHaveValue("Increase awareness and generate qualified leads.")
      await expect(
        page.getByRole("textbox", {
          name: "Project requirements",
          exact: true,
        }),
      ).toHaveValue("Create a content calendar and 12 posts each month.")
      await expect(
        page.getByRole("textbox", { name: "Expected timeline", exact: true }),
      ).toHaveValue("Launch within six weeks, with a flexible start date.")
      await expect(
        page.getByRole("textbox", { name: /^Additional details/ }),
      ).toHaveValue(
        "Our audience is small business owners. Follow our existing brand colors.",
      )
      await expect(
        page.getByRole("complementary", { name: "Project context" }),
      ).toContainText("Starter")
      await page
        .getByRole("textbox", { name: "Project goals", exact: true })
        .fill("Grow our online community.")
      await expect(page.getByRole("status")).toHaveCount(0)
      let specialistResponse: "error" | "populated" | "empty" = "error"
      await page.route(
        "**/api/client/services/social-service/specialists",
        async (route) => {
          if (specialistResponse === "error") {
            await route.fulfill({ status: 503, json: { error: "Unavailable" } })
          } else {
            await route.fulfill({
              json: {
                specialists:
                  specialistResponse === "empty"
                    ? []
                    : [
                        {
                          id: "specialist-1",
                          fullName: "Alex Santos",
                          position: "Social Media Specialist",
                          department: { id: "marketing", name: "Marketing" },
                        },
                        {
                          id: "specialist-2",
                          fullName: "Jamie Reyes",
                          position: "Content Strategist",
                          department: { id: "marketing", name: "Marketing" },
                        },
                      ],
              },
            })
          }
        },
      )
      await page.getByRole("button", { name: "Back to packages" }).click()
      await page
        .getByRole("button", { name: "Continue to requirements" })
        .click()
      await expect(page.getByRole("main").getByRole("alert")).toContainText(
        "couldn’t load",
      )
      await expect(submitRequest).toBeEnabled()
      specialistResponse = "populated"
      await page.getByRole("button", { name: "Retry specialists" }).click()
      await page
        .getByRole("searchbox", { name: "Search specialists" })
        .fill("Alex")
      await expect(
        page.getByRole("radio", { name: "Prefer Jamie Reyes" }),
      ).toHaveCount(0)
      await page.getByRole("searchbox", { name: "Search specialists" }).clear()
      await page
        .getByRole("radio", { name: "Prefer Alex Santos", exact: true })
        .check()
      await expect(
        page.getByRole("complementary", {
          name: "Project context",
        }),
      ).toContainText("Alex Santos")
      await expect(
        page.getByText(
          "The department confirms who will work on your request during review.",
          {
            exact: true,
          },
        ),
      ).toBeVisible()
      await page.screenshot({ path: testInfo.outputPath("specialist.png") })
      await expect(
        page.getByRole("textbox", { name: "Project goals", exact: true }),
      ).toHaveValue("Grow our online community.")
      await expect(
        page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }),
      ).toBeChecked()
      await page
        .getByRole("radio", { name: "Prefer Jamie Reyes", exact: true })
        .check()
      await expect(page.getByRole("status")).toHaveCount(0)
      specialistResponse = "empty"
      await page.getByRole("button", { name: "Back to packages" }).click()
      await page
        .getByRole("button", { name: "Continue to requirements" })
        .click()
      await expect(
        page.getByText(/No specialists are currently listed/),
      ).toBeVisible()
      await expect(
        page.getByRole("button", {
          name: "Submit service request for review",
          exact: true,
        }),
      ).toBeDisabled()
      await page
        .getByRole("radio", { name: /Let the department assign a specialist/ })
        .check()
      await page.getByRole("button", { name: "Back to packages" }).click()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      specialistResponse = "populated"
      await page
        .getByRole("button", { name: "Continue to requirements" })
        .click()
      await expect(
        page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }),
      ).toBeVisible()
      if (width === 1280)
        await page
          .getByRole("radio", { name: "Prefer Alex Santos", exact: true })
          .check()
      const submissions: Record<string, unknown>[] = []
      let releaseSubmission: (() => void) | undefined
      await page.route("**/api/client/service-requests", async (route) => {
        submissions.push(
          route.request().postDataJSON() as Record<string, unknown>,
        )
        if (submissions.length === 1) {
          await route.fulfill({
            status: 503,
            json: {
              error: "Submission temporarily unavailable. Please try again.",
            },
          })
        } else {
          await new Promise<void>((resolve) => {
            releaseSubmission = resolve
          })
          await route.fulfill({
            status: 201,
            json: {
              serviceRequest: {
                id: "request-123",
                status: "SUBMITTED",
                createdAt: timestamp,
              },
            },
          })
        }
      })
      await expect(page.getByRole("progressbar")).toHaveAttribute(
        "aria-valuemax",
        "3",
      )
      await expect(page.getByText("Step 3 of 3", { exact: true })).toBeVisible()
      expect(requestPosts).toHaveLength(0)
      await page
        .getByRole("button", {
          name: "Submit service request for review",
          exact: true,
        })
        .click()
      await expect(page.getByRole("main").getByRole("alert")).toContainText(
        "Submission temporarily unavailable",
      )
      await page
        .getByRole("button", {
          name: "Submit service request for review",
          exact: true,
        })
        .click()
      await expect.poll(() => submissions.length).toBe(2)
      await expect(
        page.getByRole("button", { name: "Submitting request…", exact: true }),
      ).toBeDisabled()
      await expect(
        page.getByRole("button", { name: "Back to packages" }),
      ).toBeDisabled()
      await expect(
        page.getByRole("textbox", { name: "Project goals", exact: true }),
      ).toBeDisabled()
      await expect(
        page.getByRole("radio", { name: "Prefer Alex Santos", exact: true }),
      ).toBeDisabled()
      expect(submissions[0].submissionKey).toBe(submissions[1].submissionKey)
      expect(submissions[1]).toMatchObject({
        serviceId: "social-service",
        packageId: "starter",
        preferredSpecialistId: width === 1280 ? "specialist-1" : null,
        goals: "Grow our online community.",
        requirements: "Create a content calendar and 12 posts each month.",
        expectedTimeline:
          "Launch within six weeks, with a flexible start date.",
        additionalDetails:
          "Our audience is small business owners. Follow our existing brand colors.",
      })
      expect(submissions[1]).not.toHaveProperty("clientId")
      releaseSubmission!()
      await expect(
        page
          .locator('[data-sileo-viewport][aria-live="polite"]')
          .getByText("Service request submitted for review", { exact: true }),
      ).toBeVisible()
      await expect(
        page.getByRole("heading", {
          name: "Request submitted",
          exact: true,
        }),
      ).toBeVisible()
      await expect(page.getByText("request-123", { exact: true })).toBeVisible()
      await expect(page.getByText("Pending", { exact: true })).toBeVisible()
      if (shellColors) {
        const submittedColors = await page
          .locator(
            "#app-sidebar, [data-portal-topbar], main[aria-label='Services catalog']",
          )
          .evaluateAll((elements) =>
            elements.map(
              (element) => getComputedStyle(element).backgroundColor,
            ),
          )
        expect(submittedColors).toEqual(shellColors)
      }
      await expect(
        page.getByText(/Once they accept your request, you can discuss/),
      ).toBeVisible()
      await expect(
        page.getByText("Request not confirmed", { exact: true }),
      ).toBeHidden()
      await expect(
        page.getByRole("button", {
          name: "Submit service request for review",
          exact: true,
        }),
      ).toHaveCount(0)
      await page.screenshot({
        path: testInfo.outputPath("request-submitted.png"),
      })
      await page
        .getByRole("button", { name: "Back to services", exact: true })
        .click()
      await expect(page.getByRole("progressbar")).toHaveAttribute(
        "aria-valuenow",
        "1",
      )
      await expect(
        page.getByRole("button", { name: "Explore Social Media Management" }),
      ).toBeVisible()
    })
  }

  test("client catalog retries failures and resets pagination when filtering", async ({
    page,
  }) => {
    const timestamp = "2026-10-30T00:00:00.000Z"
    const services: Service[] = Array.from({ length: 10 }, (_, index) => ({
      id: `catalog-${index}`,
      name: `Catalog Service ${index + 1}`,
      description: "Business support",
      iconKey: index < 8 ? "code" : "advertising",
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
      departments: [
        {
          id: index < 8 ? "engineering" : "marketing",
          name: index < 8 ? "Engineering" : "Marketing",
          code: null,
          color: "teal",
        },
      ],
      createdAt: timestamp,
      updatedAt: timestamp,
    }))
    await restoreSession(page, "USER", { initialServices: services })
    await page.route(
      "**/api/client/services",
      (route) =>
        route.fulfill({
          status: 503,
          json: { error: "Catalog temporarily unavailable" },
        }),
      { times: 1 },
    )
    await page.goto("/services")
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Catalog temporarily unavailable",
    )
    await page.getByRole("button", { name: "Try again", exact: true }).click()
    await expect(
      page.getByRole("button", { name: /^Explore Catalog Service/ }),
    ).toHaveCount(8)
    await page.getByRole("button", { name: "Next page", exact: true }).click()
    await expect(
      page.getByRole("button", { name: /^Explore Catalog Service/ }),
    ).toHaveCount(2)
    await page
      .getByRole("combobox", { name: "Filter services by category" })
      .click()
    await page
      .getByRole("option", { name: "Web & Development", exact: true })
      .click()
    await expect(
      page.getByRole("button", { name: "Page 1", exact: true }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      page.getByRole("button", { name: /^Explore Catalog Service/ }),
    ).toHaveCount(8)
    await page
      .getByRole("searchbox", { name: "Search services" })
      .fill("' OR 1=1 --")
    await expect(
      page.getByText("No services found", { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: /^Explore Catalog Service/ }),
    ).toHaveCount(0)
    await page
      .getByRole("searchbox", { name: "Search services" })
      .fill("Catalog Service 3")
    await expect(
      page.getByRole("button", { name: /^Explore Catalog Service/ }),
    ).toHaveCount(1)
    await expect(
      page.getByRole("button", {
        name: "Explore Catalog Service 3",
        exact: true,
      }),
    ).toBeVisible()
    await test.step("PG-060 T016 exact nine-service catalog and local filtering", async () => {
      const fresh = await page.context().newPage()
      try {
        await restoreSession(fresh, "USER", {
          initialServices: services.slice(0, 9),
        })
        const catalogRequests: string[] = []
        fresh.on("request", (request) => {
          if (new URL(request.url()).pathname === "/api/client/services")
            catalogRequests.push(request.url())
        })
        const response = responseGate()
        await fresh.route(
          "**/api/client/services",
          async (route) => {
            await response.promise
            await route.fulfill({
              status: 503,
              json: { error: "Catalog temporarily unavailable" },
            })
          },
          { times: 1 },
        )
        await fresh.goto("/services")
        try {
          const skeletons = fresh.locator(
            "main[aria-label='Services catalog'] .animate-pulse[aria-hidden='true']",
          )
          await expect(skeletons).toHaveCount(8)
          await expect(skeletons.first()).toBeVisible()
        } finally {
          response.resolve()
        }
        await expect(fresh.getByRole("main").getByRole("alert")).toContainText(
          "Catalog temporarily unavailable",
        )
        await fresh
          .getByRole("button", { name: "Try again", exact: true })
          .click()
        const buttons = fresh.getByRole("button", {
          name: /^Explore Catalog Service/,
        })
        await expect
          .poll(() =>
            buttons.evaluateAll((elements) =>
              elements.map((element) => element.getAttribute("aria-label")),
            ),
          )
          .toEqual(
            Array.from(
              { length: 8 },
              (_, index) => `Explore Catalog Service ${index + 1}`,
            ),
          )
        await fresh
          .getByRole("button", { name: "Next page", exact: true })
          .click()
        await expect(buttons).toHaveCount(1)
        await expect(buttons.first()).toHaveAccessibleName(
          "Explore Catalog Service 9",
        )
        await fresh
          .getByRole("combobox", { name: "Filter services by category" })
          .click()
        await fresh
          .getByRole("option", { name: "Web & Development", exact: true })
          .click()
        const search = fresh.getByRole("searchbox", { name: "Search services" })
        await search.fill("Engineering")
        await expect(buttons).toHaveCount(8)
        await search.fill("Marketing")
        await expect(
          fresh.getByText("No services found", { exact: true }),
        ).toBeVisible()
        await expect(buttons).toHaveCount(0)
        await expect(fresh.getByText(/^Showing [1-9]/)).toHaveCount(0)
        expect(catalogRequests).toHaveLength(2)
      } finally {
        await fresh.close()
      }
    })
  })
})
