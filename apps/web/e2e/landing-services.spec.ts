import { expect, test } from "@playwright/test"
import { responseGate } from "./support/pg021-response-gate"
import { verifyPg060InquiryFocus } from "./support/pg060-inquiry-focus"

test.afterEach(async ({ page }, info) => {
  if (
    info.title !==
    "a selected service leads to guest intake and shows the API receipt"
  )
    return
  info.setTimeout(90_000)
  await verifyPg060InquiryFocus(page)
})

test("public service pagination uses the shared footer styling", async ({
  page,
}) => {
  await page.goto("/explore/services")
  const pagination = page.getByRole("navigation", { name: "Service pages" })
  const footer = pagination.locator("..")
  await expect(footer.getByRole("status")).toHaveCSS(
    "color",
    "rgb(96, 120, 158)",
  )
  await expect(
    pagination.getByRole("button", { name: "Previous page" }),
  ).toHaveCSS("opacity", "0.35")
  await expect(footer).toHaveCSS("min-height", "62px")
  await expect(footer).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("public catalog filters match the page background", async ({ page }) => {
  await page.goto("/explore/services")
  const search = page.getByRole("searchbox", { name: "Search services" })
  const container = search.locator("..")
  const category = page.getByRole("combobox", {
    name: "Filter services by category",
  })
  await expect(container).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await search.focus()
  await expect(container).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(category).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})

test("public catalog has space inside the hero frame", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 })
  await page.goto("/explore/services")
  const filters = page.getByRole("search")
  const bounds = await filters.boundingBox()
  expect(bounds).not.toBeNull()
  expect(bounds!.x).toBeCloseTo(360, 0)
  expect(bounds!.width).toBeCloseTo(1200, 0)
})

test("catalog frame continues the hero lines at each viewport width", async ({
  page,
}) => {
  await page.goto("/explore/services")
  for (const width of [1920, 1100, 800, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const divider = await page.locator("[data-catalog-divider]").boundingBox()
    expect(divider).not.toBeNull()
    expect(divider!.x).toBeCloseTo(0, 0)
    expect(divider!.width).toBeCloseTo(width, 0)
    for (const side of ["left", "right"]) {
      const hero = await page
        .locator(`[data-services-hero-line="${side}"]`)
        .boundingBox()
      const catalog = await page
        .locator(`[data-catalog-frame="${side}"]`)
        .boundingBox()
      expect(hero).not.toBeNull()
      expect(catalog).not.toBeNull()
      expect(catalog!.x).toBeCloseTo(hero!.x, 0)
    }
  }
})
test("the public services hero and idle cards are styled on a direct visit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/explore/services")

  const hero = page.getByRole("region", { name: /beyond design/i })
  await expect(hero).toHaveCSS("min-height", "800px")
  await expect(hero.getByRole("heading")).toHaveCSS("text-align", "center")
  await expect(page.getByRole("link", { name: "Skip to content" })).toHaveCSS(
    "position",
    "fixed",
  )

  const card = page.getByRole("link", { name: "View details for Test Service" })
  await expect(card).toHaveCSS("background-color", "rgb(41, 76, 150)")
  await expect(card.getByText("Test Service", { exact: true })).toHaveCSS(
    "color",
    "rgb(255, 255, 255)",
  )
})

test("the services navbar keeps its border and shadow at the top", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/explore/services")
  const header = page.getByRole("banner")
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await expect(header).not.toHaveCSS("box-shadow", "none")
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await expect(header).not.toHaveCSS("box-shadow", "none")
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
})

test("the home hero arranges services and the featured project", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/")

  const hero = page.getByRole("region", { name: /beyond design/i })
  const services = hero.getByRole("link", { name: "Explore Services" })
  const project = hero.getByRole("link", {
    name: "Explore projects",
  })
  await expect(services).toHaveAttribute("href", "/explore/services")
  await expect(project).toHaveAttribute("href", "/explore/projects")

  const desktopServices = (await services.boundingBox())!
  const desktopProject = (await project.boundingBox())!
  expect(desktopServices.x + desktopServices.width).toBeLessThan(
    desktopProject.x,
  )

  await page.setViewportSize({ width: 390, height: 844 })
  const mobileServices = (await services.boundingBox())!
  const mobileProject = (await project.boundingBox())!
  expect(mobileServices.y + mobileServices.height).toBeLessThan(mobileProject.y)
})

test("Explore Services moves the panel and text together when the catalog is ready", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  let releaseServices = () => {}
  const servicesReady = new Promise<void>((resolve) => {
    releaseServices = resolve
  })
  await page.route("**/explore/services?*", async (route) => {
    await servicesReady
    await route.continue()
  })
  await page.goto("/")
  const explore = page.getByRole("link", {
    name: "Explore Services",
    exact: true,
  })
  await expect(explore).toBeVisible()
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)

  const overlay = page.locator("[data-services-hero-overlay]")
  const panel = overlay.locator("[data-services-hero-moving-panel]")
  const source = page.locator("[data-services-hero-surface]")
  const sourceWidth = (await source.boundingBox())!.width
  try {
    await explore.click()
    await expect(overlay).toBeAttached()
    await expect(
      overlay.locator("[data-services-hero-moving-copy]"),
    ).toHaveCount(3)
    await expect(page.locator("[data-services-hero-destination]")).toHaveCount(
      0,
    )
  } finally {
    releaseServices()
  }
  await expect
    .poll(async () => (await panel.boundingBox())?.width ?? 0)
    .toBeGreaterThan(sourceWidth)
  await expect(page).toHaveURL("/explore/services")
  await expect(overlay).toHaveCount(0)
  const hero = page.getByRole("region", { name: /beyond design/i })
  await expect(hero).toHaveCSS("min-height", "800px")
  expect((await hero.boundingBox())?.width).toBe(1280)
  await expect(page.getByRole("banner")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  )
})

for (const linkName of ["Flow", "Contact"]) {
  test(`footer navigation to ${linkName} from services stays client-side`, async ({
    page,
  }) => {
    await page.goto("/explore/services")

    let rootDocumentRequests = 0
    page.on("request", (request) => {
      if (
        request.isNavigationRequest() &&
        new URL(request.url()).pathname === "/"
      ) {
        rootDocumentRequests += 1
      }
    })

    await page
      .getByRole("navigation", { name: "Footer navigation" })
      .getByRole("link", { name: linkName })
      .click()

    const target = linkName === "Flow" ? "approach" : "contact"
    await expect(page).toHaveURL(new RegExp(`/#${target}$`))
    await expect(page.locator(`#${target}`)).toBeAttached()
    expect(rootDocumentRequests).toBe(0)
  })
}

test("landing preview shows the selected thumbnail until the cover loads", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const coverUrl = "/api/service-images/preview-fixture.webp"
  const services = [
    {
      id: "first",
      slug: "first-service",
      name: "First service",
      description: "First description",
      imageUrl: null,
    },
    {
      id: "second",
      slug: "second-service",
      name: "Second service",
      description: "Second description",
      imageUrl: coverUrl,
    },
  ]
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({ json: { services, total: 2, page: 1, pageSize: 12 } }),
  )
  const coverRequest = Promise.withResolvers<void>()
  await page.route(`**${coverUrl}`, async (route) => {
    await coverRequest.promise
    await route.continue()
  })

  try {
    await page.goto("/")
    const section = page.locator("#expertise")
    const thumbnail = section.locator('img[alt=""]')
    await expect
      .poll(() =>
        thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0)
    await expect(thumbnail).toHaveCSS("opacity", "0")

    await section.getByRole("link", { name: /second service/i }).focus()
    const cover = section.getByRole("img", { name: "Second service" })
    await expect(thumbnail).toHaveCSS("opacity", "1")
    await expect(cover).toHaveCSS("opacity", "0")

    coverRequest.resolve()
    await expect(cover).toHaveCSS("opacity", "1")
  } finally {
    coverRequest.resolve()
  }
})

test("landing preview uses catalog services and links to the selected service", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({
      json: {
        services: [
          {
            id: "first",
            slug: "first-service",
            name: "First service",
            description: "First description",
            imageUrl: null,
          },
          {
            id: "second",
            slug: "second-service",
            name: "Second service",
            description: "Second description",
            imageUrl: null,
          },
          {
            id: "third",
            slug: "third-service",
            name: "Third service",
            description: "Third description",
            imageUrl: null,
          },
          {
            id: "fourth",
            slug: "fourth-service",
            name: "Fourth service",
            description: "Fourth description",
            imageUrl: null,
          },
          {
            id: "fifth",
            slug: "fifth-service",
            name: "Fifth service",
            description: "Fifth description",
            imageUrl: null,
          },
          {
            id: "sixth",
            slug: "sixth-service",
            name: "Sixth service",
            description: "Sixth description",
            imageUrl: null,
          },
        ],
        total: 6,
        page: 1,
        pageSize: 12,
      },
    }),
  )
  await page.goto("/")
  const section = page.locator("#expertise")
  await expect(
    section.getByRole("link", { name: /first service/i }),
  ).toBeVisible()
  await expect(
    section.getByRole("link", { name: /fifth service/i }),
  ).toBeVisible()
  await expect(
    section.getByRole("link", { name: /sixth service/i }),
  ).toHaveCount(0)
  const serviceLink = section.getByRole("link", { name: /second service/i })
  await serviceLink.hover()
  await expect(section.getByText("Second description")).toBeVisible()
  await expect(
    section.getByRole("link", { name: "View service" }),
  ).toHaveAttribute("href", "/explore/services/second-service")
  await expect(serviceLink).toHaveAttribute(
    "href",
    "/explore/services/second-service",
  )

  const nextService = section.getByRole("link", { name: /third service/i })
  const current = (await serviceLink.boundingBox())!
  const next = (await nextService.boundingBox())!
  const stationaryCursor = {
    clientX: Math.round(current.x + current.width / 2),
    clientY: Math.round(current.y + current.height / 2),
  }
  await page.mouse.move(stationaryCursor.clientX, stationaryCursor.clientY)
  await page.evaluate(
    (top) => window.scrollBy({ top, behavior: "instant" }),
    next.y - current.y,
  )
  // A hover target can change during scroll without any mouse movement.
  await nextService.dispatchEvent("pointermove", stationaryCursor)
  await expect(section.getByText("Second description")).toBeVisible()

  await page.mouse.move(stationaryCursor.clientX + 16, stationaryCursor.clientY)
  await expect(section.getByText("Third description")).toBeVisible()
})

test("landing preview provides retry when the catalog is unavailable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({ status: 503, json: {} }),
  )
  await page.goto("/")
  const section = page.locator("#expertise")
  await expect(section.getByRole("alert")).toBeVisible()
  await expect(section.getByRole("button", { name: "Try again" })).toBeVisible()
})

test("a slow service opens without an expanding reveal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/explore/services")
  const card = page.getByRole("link", { name: "View details for Test Service" })
  const icon = card.locator("svg.lucide-palette").locator("..")
  const content = icon.locator("..")
  await expect(icon).toHaveCSS("width", "56px")
  await expect(icon).toHaveCSS("height", "56px")
  await expect(content).toHaveCSS("display", "flex")
  await expect(content).toHaveCSS("flex-direction", "column")
  const cardBox = await card.boundingBox()
  const nameBox = await card
    .getByText("Test Service", { exact: true })
    .boundingBox()
  expect(cardBox).not.toBeNull()
  expect(nameBox).not.toBeNull()
  expect(nameBox!.y).toBeGreaterThan(cardBox!.y + cardBox!.height / 2)
  await card.click()
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Test Service" }),
  ).toBeVisible()
  await expect(
    page.getByText("A clearer identity", { exact: true }),
  ).toBeVisible()
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(
    page.getByRole("link", { name: "Start your Inquiry" }),
  ).toHaveAttribute("href", "/explore/services/test-service/inquire")
})

test("a service card reveals a blurred cover and opens details without a shared transition", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const coverUrl = "/landing/converyn-product-discover.webp"
  const coverRequest = responseGate()
  await page.route(`**${coverUrl}`, async (route) => {
    await coverRequest.promise
    await route.continue()
  })
  await page.goto("/explore/services")
  const card = page.getByRole("link", { name: "View details for Test Service" })
  const thumbnail = card.locator('img[src^="/_next/image"]')
  const cover = card.locator(`img[src$="${coverUrl}"]`)
  try {
    await card.hover()
    await expect(thumbnail).toHaveCSS("opacity", "1")
    await expect(thumbnail).toHaveCSS("filter", "blur(6px)")
    await expect(thumbnail.locator("..")).not.toHaveCSS(
      "clip-path",
      /^circle\(0px/,
    )
    await expect(cover).toHaveCSS("opacity", "0")
  } finally {
    coverRequest.resolve()
  }
  await expect(cover).toHaveCSS("opacity", "1")
  await card.click()
  const overlay = page.locator("[data-service-image-overlay]")
  await expect(overlay).toHaveCount(0)
  await expect(page).toHaveURL("/explore/services/test-service")
  const header = page.getByRole("banner")
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await expect(header).not.toHaveCSS("box-shadow", "none")
  await expect(header).toHaveCSS("transition-property", "none")
  await expect(page.getByRole("img", { name: "Service preview" })).toBeVisible()
})

test("old service links redirect to details that work without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
  })
  try {
    const page = await context.newPage()
    expect((await page.goto("/explore/services/service-1"))?.status()).toBe(200)
    await expect(page).toHaveURL("/explore/services/test-service")
    await expect(
      page.getByRole("heading", { name: "Test Service" }),
    ).toBeVisible()
    const benefit = page.getByText("A clearer identity", { exact: true })
    const description = page.getByText("Stand out.", { exact: true })
    await expect(description).toBeHidden()
    await benefit.click()
    await expect(description).toBeVisible()
  } finally {
    await context.close()
  }
})

test("missing service returns 404 and links back to the catalog", async ({
  page,
}) => {
  expect((await page.goto("/explore/services/missing-service"))?.status()).toBe(
    404,
  )
  await expect(
    page.getByRole("heading", { name: "Service not found" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Explore services", exact: true }),
  ).toHaveAttribute("href", "/explore/services")
})

test("Go Back restores the service search and page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.route("**/api/public/services?*", async (route) => {
    const { searchParams } = new URL(route.request().url())
    await route.fulfill({
      json: {
        services: [
          {
            id: "service-1",
            slug: "test-service",
            name: "Test Service",
            description: "Description",
            imageUrl: null,
          },
        ],
        total: 13,
        pageSize: 12,
        page: Number(searchParams.get("page")),
      },
    })
  })
  await page.goto("/explore/services")
  await page.getByRole("searchbox", { name: "Search services" }).fill("Test")
  await expect(page).toHaveURL("/explore/services?q=Test")
  await page
    .getByRole("combobox", { name: "Filter services by category" })
    .click()
  await page.getByRole("option", { name: "Web & Development" }).click()
  await expect(page).toHaveURL("/explore/services?q=Test&category=code")
  await page.getByRole("button", { name: "Next page" }).click()
  await expect(page.getByRole("button", { name: "Page 2" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await page
    .getByRole("link", { name: "View details for Test Service" })
    .click()
  await expect(page).toHaveURL("/explore/services/test-service")
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await page.getByRole("link", { name: "Go Back" }).click()
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(page).toHaveURL("/explore/services?q=Test&page=2&category=code")
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(
    page.getByRole("searchbox", { name: "Search services" }),
  ).toHaveValue("Test")
  await expect(
    page.getByRole("combobox", { name: "Filter services by category" }),
  ).toContainText("Web & Development")
  await expect(page.getByRole("button", { name: "Page 2" })).toHaveAttribute(
    "aria-current",
    "page",
  )
})

test("a selected service leads to guest intake and shows the API receipt", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" })
  const pageErrors: Error[] = []
  page.on("pageerror", (error) => pageErrors.push(error))
  const keys: string[] = []
  const retryResponse = responseGate()
  await page.route(
    "**/api/public/services/service-1/inquiries",
    async (route) => {
      const body = route.request().postDataJSON()
      keys.push(body.submissionKey)
      expect(body).toMatchObject({
        fullName: "Alex Rivera III",
        email: "alex@example.com",
        agreed: true,
        termsAccepted: true,
        termsVersion: "1",
        website: "",
      })
      if (keys.length === 2) await retryResponse.promise
      await route.fulfill(
        keys.length === 1
          ? { status: 503, json: { error: "Please try again." } }
          : {
              status: 201,
              json: { inquiry: { id: "inquiry-123", status: "PENDING" } },
            },
      )
    },
  )

  await page.goto("/explore/services/test-service")
  await page.getByRole("link", { name: "Start your Inquiry" }).click()
  await expect(page).toHaveURL("/explore/services/test-service/inquire")
  await page.reload()
  const back = page.getByRole("link", { name: "Back to Test Service service" })
  await expect(back).toHaveAttribute("href", "/explore/services/test-service")
  await expect(back).toHaveCSS("color", "rgb(32, 63, 140)")
  await expect(back).toHaveCSS("border-top-width", "0px")
  await back.click()
  await expect(page).toHaveURL("/explore/services/test-service")
  await page.getByRole("link", { name: "Start your Inquiry" }).click()
  await expect(page.getByText("Selected service", { exact: false })).toHaveCSS(
    "border-inline-start-color",
    "rgb(47, 91, 255)",
  )
  await expect(
    page.getByRole("heading", { name: "Let's talk about your project." }),
  ).toBeVisible()
  await expect(page.getByLabel("Email")).toHaveAttribute(
    "placeholder",
    "you@example.com",
  )
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.getByLabel("Message")).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  const submit = page.getByRole("button", { name: "Send inquiry" })
  await submit.click()
  await expect(page.getByLabel("First name")).toBeFocused()
  await expect(page.getByLabel("First name")).toHaveCSS("outline-style", "none")
  await expect(page.getByLabel("First name")).toHaveCSS(
    "border-color",
    "rgb(180, 35, 24)",
  )
  await page.getByLabel("First name").fill("Alex")
  await page.getByLabel("Last name").fill("Rivera")
  await page.getByLabel("Suffix (optional)").fill("III")
  await page.getByLabel("Email").fill("alex@example.com")
  await page.getByLabel("Contact number").fill("09123456789")
  await page.getByLabel("Subject").fill("Design project")
  await page
    .getByLabel("Message")
    .fill("I would like to discuss a design project.")
  await expect(submit).toHaveCSS("background-color", "rgb(32, 63, 140)")
  await expect(
    page.getByRole("link", { name: "Sign in to make a service request" }),
  ).toHaveCSS("color", "rgb(32, 63, 140)")
  const form = page.locator("form")
  await expect(
    form.getByRole("link", { name: "Terms of Use" }),
  ).toHaveAttribute("href", "/terms-of-use")
  await expect(
    form.getByRole("link", { name: "Privacy Policy" }),
  ).toHaveAttribute("href", "/privacy-policy")
  await submit.click()
  await expect(
    page.getByRole("alert").filter({ hasText: "Agree to the terms" }),
  ).toBeVisible()
  expect(keys).toHaveLength(0)
  await page
    .getByRole("checkbox", { name: /I agree to the Terms of Use/ })
    .check()
  await submit.click()
  await expect(
    page.getByRole("alert").filter({
      hasText: "Acknowledge that an inquiry does not confirm a booking.",
    }),
  ).toBeVisible()
  expect(keys).toHaveLength(0)
  await page
    .getByRole("checkbox", {
      name: "I understand that an inquiry does not confirm a booking.",
    })
    .check()
  await submit.click()
  await expect(
    page.getByRole("alert").filter({ hasText: "Please try again." }),
  ).toBeVisible()
  try {
    await submit.click()
    await expect(
      page.getByRole("button", { name: "Sending inquiry…" }),
    ).toBeDisabled()
    await expect(
      page.getByRole("status").filter({ hasText: "Sending inquiry…" }),
    ).toHaveCount(1)
  } finally {
    retryResponse.resolve()
  }
  await expect(
    page.getByRole("heading", { name: "Inquiry received" }),
  ).toBeFocused()
  await expect(page.getByText("INQ-inquiry-123", { exact: true })).toBeVisible()
  await expect(
    page.getByText("Keep this reference for future follow-ups with our team."),
  ).toBeVisible()
  await expect(page.getByText("Received", { exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveCSS("color-scheme", "light")
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  const copy = page.getByRole("button", { name: "Copy inquiry reference" })
  await copy.focus()
  await page.keyboard.press("Enter")
  await expect(
    page.getByRole("status").filter({ hasText: "Copied" }),
  ).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "INQ-inquiry-123",
  )
  await expect(page.getByText("Copied", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Test Service", { exact: true })).toBeVisible()
  const returnLink = page.getByRole("link", { name: "Browse services" })
  const confirmationHeading = page.getByRole("heading", {
    name: "Inquiry received",
  })
  await expect(returnLink).toHaveCSS("background-color", "rgb(32, 63, 140)")
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(returnLink).toBeVisible()
    const icon = await confirmationHeading.locator("svg").boundingBox()
    const text = await confirmationHeading
      .getByText("Inquiry received")
      .boundingBox()
    expect(icon!.x + icon!.width).toBeLessThan(text!.x)
    expect(
      Math.abs(icon!.y + icon!.height / 2 - text!.y - text!.height / 2),
    ).toBeLessThan(2)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  expect(keys).toEqual([keys[0], keys[0]])
  expect(pageErrors).toEqual([])
  await returnLink.click()
  await expect(page).toHaveURL("/explore/services")
})

test("public entry points retain light styling under dark system preference", async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ colorScheme: "dark" })
  for (const path of [
    "/",
    "/explore/services",
    "/explore/services/test-service",
    "/explore/services/test-service/inquire",
    "/login",
    "/register",
  ]) {
    expect((await page.goto(path))?.ok()).toBe(true)
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-portal-appearance",
    )
    await expect(page.locator("body")).toHaveCSS("color-scheme", "light")
  }
})
