import { once } from "node:events"
import { createServer } from "node:http"
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test"
import type { ProjectWorkspace } from "../../src/features/projects/api/projects-api"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
const path = "/projects/pg051-a"
const peer = "/projects/pg051-b"
const endpoint = "/api" + path
const stamp = "2026-03-01T00:00:00.000Z"
const project: ProjectWorkspace = {
  id: "pg051-a",
  name: "Synthetic Project A",
  description: "Synthetic brief A",
  status: "IN_PROGRESS",
  startDate: stamp,
  createdAt: stamp,
  request: {
    id: "r-a",
    referenceNumber: "REF-A",
    service: { name: "Synthetic service A" },
  },
  workspaceManaged: false,
  canManage: false,
  canReviewChanges: false,
  progress: { completed: 2, total: 3 },
  milestones: [],
  changeRequests: [],
  notes: [],
  deliverables: [],
}
const note = {
  id: "n-a",
  content: "Approved synthetic note A",
  submittedAt: stamp,
  reviewedAt: stamp,
  author: { fullName: "Synthetic Reviewer" },
}
const deliverable = {
  id: "child-a",
  title: "Shared synthetic file A",
  description: "Some synthetic content",
  expectedFileType: "Text",
  sentToClientAt: stamp,
  workflowFile: {
    id: "file-a",
    name: "synthetic.txt",
    mimeType: "text/plain",
    size: 5,
    createdAt: stamp,
  },
  clientReviews: [],
}
const milestone = {
  id: "m-a",
  title: "Milestone A",
  completedAt: null,
  deliveryStatus: "NOT_SUBMITTED" as const,
  sentToClientAt: null,
}
const change = {
  id: "c-a",
  kind: "CHANGE" as const,
  details: "Synthetic change request",
  status: "PENDING" as const,
  responseNote: null,
  createdAt: stamp,
  reviewedAt: null,
  requestedBy: { fullName: "Synthetic Owner" },
}
const heading = (page: Page, name = project.name) =>
  page.getByRole("heading", { name, exact: true })
const status = (page: Page) =>
  page.getByRole("progressbar", { name: "Task progress" })
const brief = (page: Page) =>
  page.getByRole("button", { name: "Edit brief", exact: true })
const newRequest = (page: Page) =>
  page.getByRole("button", { name: "New project request", exact: true })
const pathname = (url: string) => new URL(url).pathname
const refresh = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("nexus:data-changed")))

async function setup(
  page: Page,
  role: "USER" | "STAFF" | "ADMIN" | "SUPERADMIN" = "USER",
  body: ProjectWorkspace = project,
) {
  await restoreSession(
    page,
    role,
    role === "STAFF"
      ? { account: { headOf: { id: "d-a", name: "Synthetic Department" } } }
      : undefined,
  )
  await page.route("**" + endpoint, (route) => route.fulfill({ json: body }))
}

async function lanes<T>(
  values: readonly T[],
  work: (value: T) => Promise<void>,
) {
  const errors: unknown[] = []
  for (const value of values) {
    try {
      await test.step(JSON.stringify(value), () => work(value))
      console.log("PG051 lane passed", JSON.stringify(value))
    } catch (error) {
      console.error("PG051 lane failed", JSON.stringify(value), error)
      errors.push(error)
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Independent PG-051 lanes failed")
}

async function tabTo(page: Page, locator: Locator) {
  await expect(locator).toBeVisible({ timeout: 3000 })
  for (let i = 0; i < 100; i++) {
    if (
      await locator.evaluate(
        (node) => node === document.activeElement,
        undefined,
        { timeout: 1500 },
      )
    )
      return
    await page.keyboard.press("Tab")
  }
  await expect(locator).toBeFocused()
}

test("PG-051-T015 gates portal roles separately from direct detail", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000)
  await lanes(
    ["anonymous", "USER", "STAFF", "ADMIN", "SUPERADMIN", "foreign"] as const,
    async (role) => {
      const page = await browser.newPage({ baseURL })
      try {
        const hits: string[] = []
        page.on("request", (r) => {
          if (pathname(r.url()) === endpoint) hits.push(r.method())
        })
        if (role !== "anonymous")
          await setup(page, role === "foreign" ? "USER" : role)
        if (role === "foreign")
          await page.route("**" + endpoint, (r) =>
            r.fulfill({ status: 404, json: { error: "Project not found" } }),
          )
        await page.goto(path + (role === "STAFF" ? "?tab=notes" : ""))
        if (role === "anonymous") {
          await expect(page).toHaveURL(/\/login/)
          return
        }
        if (role === "ADMIN" || role === "SUPERADMIN") {
          await expect(page).toHaveURL(/\/module/)
          expect(hits).toEqual([])
          return
        }
        if (role === "foreign") {
          await expect(
            page.getByText("Project not found", { exact: true }),
          ).toBeVisible()
          await expect(heading(page)).toHaveCount(0)
          return
        }
        await expect(heading(page)).toBeVisible()
        if (role === "USER") await expect(brief(page)).toBeVisible()
        else
          await expect(
            page.getByRole("main", { name: "Project workspace" }),
          ).toBeVisible()
      } finally {
        await page.close()
      }
    },
  )
})

test("PG-051-T016 resolves section query values and sidebar links", async ({
  page,
}) => {
  await setup(page, "USER", {
    ...project,
    deliverables: [deliverable],
    notes: [note],
  })
  await lanes(
    [
      ["", "Project brief", "Overview"],
      ["?tab=deliverables", "Shared synthetic file A", /^Deliverables/],
      ["?tab=notes", "Project notes", "Notes"],
      ["?tab=team", "Project team", "Team"],
      ["?tab=arbitrary", "Project brief", "Overview"],
    ] as const,
    async ([suffix, text, label]) => {
      await page.goto(path + suffix)
      await expect(
        page.getByRole("main").getByText(text, { exact: true }).first(),
      ).toBeVisible()
      const link = page
        .getByRole("navigation")
        .getByRole("link", { name: label, exact: typeof label === "string" })
      if (suffix !== "?tab=arbitrary") {
        await expect(link).toHaveAttribute("href", path + suffix)
      }
      await expect(link).toHaveAttribute("aria-current", "page")
      await expect(
        page.getByRole("main", { name: "Project workspace" }),
      ).toHaveCount(0)
    },
  )
  await page.route("**/api/projects", (route) => route.fulfill({ json: [] }))
  const back = page.getByRole("link", { name: "Back to projects", exact: true })
  await expect(back).toHaveAttribute("href", "/projects")
  await back.click()
  await expect(page).toHaveURL(/\/projects$/)
})

test("PG-051-T017 renders independent progress and date boundaries", async ({
  page,
}) => {
  let model = { ...project }
  let timeZone = "UTC"
  await setup(page)
  await page.route("**" + endpoint, (route) => route.fulfill({ json: model }))
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: { timeZone, dateFormat: "YYYY-MM-DD", timeFormat: "24h" },
        sessions: [],
      },
    }),
  )
  await lanes(
    [
      [0, 0, 0],
      [1, 8, 13],
      [2, 3, 67],
      [1, 1, 100],
    ] as const,
    async ([completed, total, percent]) => {
      model = { ...project, progress: { completed, total } }
      await page.goto(path)
      await expect(status(page)).toHaveAttribute(
        "aria-valuenow",
        String(percent),
      )
      await expect(page.getByText(percent + "%", { exact: true })).toBeVisible()
      await expect(page.getByText("2026-03-01", { exact: true })).toBeVisible()
      await expect(page.getByText("REF-A", { exact: true })).toBeVisible()
    },
  )
  timeZone = "America/Los_Angeles"
  await page.reload()
  await expect(page.getByText("2026-02-28", { exact: true })).toBeVisible()
  model = { ...project, request: null, startDate: null, description: null }
  await page.reload()
  await expect(page.getByText("Not started", { exact: true })).toBeVisible()
  await expect(
    page
      .getByText("Reference No.", { exact: true })
      .locator("..")
      .locator("dd"),
  ).toHaveText("—")
  await expect(
    page.getByText("No project brief has been added yet.", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByText("No team lead assigned.", { exact: true }),
  ).toBeVisible()
  for (const count of [1, 2]) {
    model = {
      ...project,
      notes: Array.from({ length: count }, (_, index) => ({
        ...note,
        id: "n" + index,
      })),
    }
    await page.reload()
    await expect(
      page.getByText(
        count === 1
          ? "1 approved note shared with you."
          : "2 approved notes shared with you.",
        { exact: true },
      ),
    ).toBeVisible()
    await expect(
      page.getByText("Foreign project confidential marker", { exact: true }),
    ).toHaveCount(0)
  }
})

test("PG-051-T018 renders scoped related records and destination links", async ({
  page,
  browser,
  baseURL,
}) => {
  let model: ProjectWorkspace = {
    ...project,
    notes: [note],
    deliverables: [deliverable],
    team: {
      memberCount: 4,
      memberInitials: ["SR", "AC", "AM"],
      leadInitials: "SR",
    },
  }
  await setup(page)
  await page.route("**" + endpoint, (route) => route.fulfill({ json: model }))
  let appearance = "light"
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({ json: { preferences: { appearance }, sessions: [] } }),
  )
  await page.goto(path)
  const progressFill = status(page).locator(":scope > div")
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "light",
  )
  const blue = await page.evaluate(() => {
    const reference = document.createElement("div")
    reference.style.backgroundColor = "var(--color-blue-500)"
    document.body.append(reference)
    const color = getComputedStyle(reference).backgroundColor
    reference.remove()
    return color
  })
  expect(blue).not.toBe("rgba(0, 0, 0, 0)")
  await expect(progressFill).toHaveCSS("background-color", blue)
  const hero = page.locator("section").filter({ has: heading(page) })
  const sidebar = page.getByRole("navigation", { name: "Main menu" })
  await expect(
    sidebar.getByText("Project Workspace", { exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Project Workspace", exact: true }),
  ).toHaveAttribute("href", "/projects")
  const activity = page.getByRole("region", { name: "Project activity" })
  const briefPanel = page.getByRole("region", { name: "Project brief" })
  await expect(hero).toHaveCSS("background-color", "rgb(255, 255, 255)")
  const metric = activity.locator("article > div").first()
  await expect(metric).toHaveCSS("background-color", "rgb(37, 70, 141)")
  await expect(metric).toHaveCSS("border-radius", "12px")
  await expect(activity).toHaveCSS("gap", "8px")
  const briefHeading = briefPanel.getByRole("heading", {
    name: "Project brief",
  })
  await expect(briefHeading).toHaveCSS("text-transform", "uppercase")
  await expect(briefHeading.locator("../..")).toHaveCSS(
    "border-bottom-width",
    "1px",
  )
  await expect(hero.locator("..")).toHaveCSS("column-gap", "8px")
  await expect(
    page.getByRole("link", { name: "View deliverables" }),
  ).toHaveAttribute("href", path + "?tab=deliverables")
  await expect(
    page.getByRole("link", { name: "Open deliverable" }),
  ).toHaveAttribute("href", path + "/deliverables/child-a")
  const timeline = page.getByRole("region", { name: "Project timeline" })
  expect(
    await briefPanel.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).toBe(
    await timeline.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  )
  await expect(timeline.locator('[aria-current="step"]')).toContainText(
    "Client review",
  )
  const timelineBlue = await timeline.evaluate((element) => {
    const probe = document.createElement("span")
    probe.style.backgroundColor = "var(--portal-brand,#244993)"
    element.append(probe)
    const color = getComputedStyle(probe).backgroundColor
    probe.remove()
    return color
  })
  const steps = timeline.locator("ol > li")
  await expect(steps.first().locator(":scope > span").first()).toHaveCSS(
    "background-color",
    timelineBlue,
  )
  await expect(steps.first().locator(":scope > span").last()).toHaveCSS(
    "background-color",
    timelineBlue,
  )
  const lastTrack = steps.nth(2).locator(":scope > span").first()
  const completeMarker = steps.last().locator(":scope > span")
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    const [track, marker] = await Promise.all([
      lastTrack.boundingBox(),
      completeMarker.boundingBox(),
    ])
    expect(track).not.toBeNull()
    expect(marker).not.toBeNull()
    expect(
      Math.abs(track!.x + track!.width - (marker!.x + marker!.width / 2)),
    ).toBeLessThan(1)
    await expect(
      steps.last().getByText("Complete", { exact: true }),
    ).toBeInViewport()
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(
    page.getByRole("region", { name: "Project team" }).getByText("4 members"),
  ).toBeVisible()
  appearance = "dark"
  await page.reload()
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  await expect(progressFill).toHaveCSS("background-color", "rgb(255, 255, 255)")
  await page.goto(path + "?tab=notes")
  await expect(page.getByText(note.content, { exact: true })).toBeVisible()
  await expect(page.getByText(/Synthetic Reviewer/)).toBeVisible()
  await page.goto(path + "?tab=deliverables")
  await expect(
    page.getByRole("link", { name: "View " + deliverable.title }),
  ).toHaveAttribute("href", path + "/deliverables/child-a")
  await expect(
    page.getByText(deliverable.workflowFile.name, { exact: false }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Open project chat" }),
  ).toHaveAttribute("href", "/messages?scope=project&project=pg051-a")
  await page.route("**" + endpoint + "/deliverables/child-a/file", (route) =>
    route.fulfill({ contentType: "text/plain", body: "abcde" }),
  )
  await page
    .getByRole("link", { name: "View " + deliverable.title, exact: true })
    .click()
  await expect(page).toHaveURL(/\/projects\/pg051-a\/deliverables\/child-a$/, {
    timeout: 15000,
  })
  model = { ...project, notes: [], deliverables: [] }
  await page.goto(path + "?tab=notes")
  await expect(
    page.getByText("No notes shared yet", { exact: true }),
  ).toBeVisible()
  await page.goto(path + "?tab=deliverables")
  await expect(
    page.getByText("No deliverables shared yet", { exact: true }),
  ).toBeVisible()
  model = {
    ...project,
    id: "pg051 a",
    notes: [note],
    deliverables: [{ ...deliverable, id: "child#1" }],
  }
  await page.reload()
  await expect(
    page.getByRole("link", { name: "View " + deliverable.title, exact: true }),
  ).toHaveAttribute("href", "/projects/pg051%20a/deliverables/child%231")
  const contributor = await browser.newPage({ baseURL })
  try {
    await restoreSession(contributor, "STAFF")
    await contributor.route("**" + endpoint, (route) =>
      route.fulfill({ json: { ...project, milestones: [milestone] } }),
    )
    await contributor.goto(path)
    await expect(heading(contributor)).toBeVisible()
    await expect(
      contributor.getByRole("link", { name: "View service conversation" }),
    ).toHaveCount(0)
  } finally {
    await contributor.close()
  }
})

test("PG-051-T019 renders staff flag-specific milestone actions", async ({
  page,
}) => {
  let model: ProjectWorkspace = {
    ...project,
    canManage: true,
    canReviewChanges: true,
    milestones: [
      milestone,
      {
        ...milestone,
        id: "m-b",
        title: "Milestone B",
        completedAt: stamp,
        deliveryStatus: "SENT_TO_CLIENT",
      },
    ],
    changeRequests: [change],
  }
  await setup(page, "STAFF")
  await page.route("**" + endpoint, (route) => route.fulfill({ json: model }))
  await page.route("**/api/auth/settings", (route) =>
    route.fulfill({
      json: {
        preferences: {
          timeZone: "UTC",
          dateFormat: "YYYY-MM-DD",
          timeFormat: "24h",
        },
        sessions: [],
      },
    }),
  )
  await page.goto(path)
  await expect(page.getByText("1/2 completed", { exact: true })).toBeVisible()
  await expect(
    page.getByText("Completed 2026-03-01", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Mark complete", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Client project requests" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "View service conversation" }),
  ).toHaveAttribute("href", "/messages?request=r-a")
  model = {
    ...model,
    workspaceManaged: true,
    canManage: false,
    canReviewChanges: false,
  }
  await page.reload()
  await expect(page.getByText("1/2 sent", { exact: true })).toBeVisible()
  await expect(page.getByText("Sent to client", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Mark complete", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: "Client project requests" }),
  ).toHaveCount(0)
  model = { ...model, milestones: [] }
  await page.reload()
  await expect(
    page.getByText("No milestones have been set for this project.", {
      exact: true,
    }),
  ).toBeVisible()
  model = {
    ...model,
    canReviewChanges: true,
    changeRequests: [{ ...change, status: "ACCEPTED" }],
  }
  await page.reload()
  await expect(
    page.getByRole("heading", { name: "Client project requests" }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Accept request", exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Not approve", exact: true }),
  ).toHaveCount(0)
})

test("PG-051-T020 submits brief and both exact client request bodies", async ({
  page,
}) => {
  test.setTimeout(75000)
  await setup(page)
  let briefAttempts = 0
  await page.route("**" + endpoint + "/brief", async (route) => {
    expect(route.request().method()).toBe("PATCH")
    expect(route.request().postDataJSON()).toEqual({
      name: "Renamed A",
      description: project.description,
    })
    await route.fulfill(
      ++briefAttempts === 1
        ? { status: 503, json: { error: "Synthetic brief failure" } }
        : { json: { ...project, name: "Renamed A" } },
    )
  })
  await page.goto(path)
  await brief(page).click()
  const panel = page.getByRole("dialog", { name: "Edit project brief" })
  await expect(panel.getByLabel("Project name")).toHaveValue(project.name)
  await expect(
    panel.getByRole("textbox", { name: /^Project brief/ }),
  ).toHaveValue(project.description ?? "")
  await panel.getByLabel("Project name").fill(" a ")
  await panel.getByRole("button", { name: "Save brief", exact: true }).click()
  await expect(
    panel.getByText("Use a project name between 2 and 160 characters.", {
      exact: true,
    }),
  ).toBeVisible()
  await panel.getByLabel("Project name").fill(" Renamed A ")
  await panel.getByRole("button", { name: "Save brief" }).click()
  await expect(
    page.getByText("Couldn't update the brief", { exact: true }),
  ).toBeVisible()
  await expect(panel.getByLabel("Project name")).toHaveValue(" Renamed A ")
  await panel.getByRole("button", { name: "Save brief" }).click()
  await expect(panel).toHaveCount(0)
  await expect(heading(page, "Renamed A")).toBeVisible()
  await tabTo(page, newRequest(page))
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(newRequest(page)).toBeFocused()
  for (const [segment, kind, button] of [
    ["change-requests", "Request a change", "Send change request"],
    [
      "cancellation-requests",
      "Request cancellation",
      "Send cancellation request",
    ],
  ]) {
    let attempts = 0
    let release!: () => void
    const pendingResponse = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route("**" + endpoint + "/" + segment, async (route) => {
      expect(route.request().method()).toBe("POST")
      expect(route.request().postDataJSON()).toEqual({
        details: "Synthetic request text",
      })
      if (attempts === 0) await pendingResponse
      await route.fulfill(
        ++attempts === 1
          ? { status: 503, json: { error: "Synthetic request failure" } }
          : { status: 201, json: { ...project, name: "Renamed A" } },
      )
    })
    await newRequest(page).click()
    const dialog = page.getByRole("dialog")
    const combo = dialog.getByRole("combobox", { name: "Project request type" })
    if (segment === "cancellation-requests") {
      await combo.click()
      await page.getByRole("option", { name: kind, exact: true }).click()
    }
    const text = dialog.getByRole("textbox")
    await text.fill("short")
    await expect(
      dialog.getByRole("button", { name: button, exact: true }),
    ).toBeDisabled()
    await text.fill(" Synthetic request text ")
    try {
      await dialog.getByRole("button", { name: button, exact: true }).click()
      await expect(
        dialog.getByRole("button", { name: /Sending/ }),
      ).toBeDisabled()
      await page.keyboard.press("Escape")
      await expect(dialog).toBeVisible()
    } finally {
      release()
    }
    await expect(
      page.getByText(
        segment === "change-requests"
          ? "Couldn't send the change request"
          : "Couldn't send the cancellation request",
        { exact: true },
      ),
    ).toBeVisible()
    await expect(text).toHaveValue(" Synthetic request text ")
    await dialog.getByRole("button", { name: button, exact: true }).click()
    await expect(dialog).toHaveCount(0)
  }
  await page.route("**" + endpoint, (route) =>
    route.fulfill({
      json: {
        ...project,
        changeRequests: [{ ...change, kind: "CANCELLATION" }],
      },
    }),
  )
  await page.route("**" + endpoint + "/change-requests", (route) =>
    route.fulfill({
      status: 409,
      json: {
        error:
          "Change requests are paused while the cancellation request is under review",
      },
    }),
  )
  await page.goto(path)
  await expect(brief(page)).toHaveCount(0)
  await newRequest(page).click()
  const conflicting = page.getByRole("dialog")
  await conflicting
    .getByRole("textbox")
    .fill("Synthetic request during pending cancellation")
  await conflicting
    .getByRole("button", { name: "Send change request", exact: true })
    .click()
  await expect(
    page.getByText(
      "Change requests are paused while the cancellation request is under review",
      { exact: true },
    ),
  ).toBeVisible()
  await expect(conflicting.getByRole("textbox")).toHaveValue(
    "Synthetic request during pending cancellation",
  )
  await page.route("**" + endpoint, (route) =>
    route.fulfill({ json: { ...project, request: null } }),
  )
  await page.goto(path)
  await newRequest(page).click()
  const standalone = page.getByRole("dialog")
  await standalone
    .getByRole("combobox", { name: "Project request type" })
    .click()
  await expect(
    page.getByRole("option", { name: "Request cancellation", exact: true }),
  ).toBeDisabled()
})

test("PG-051-T021 updates milestones using exact staff mutation bodies", async ({
  page,
}) => {
  test.setTimeout(75000)
  let completed = false
  let attempts = 0
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const body = () => ({
    ...project,
    canManage: true,
    canReviewChanges: true,
    milestones: [
      { ...milestone, completedAt: completed ? stamp : null },
      { ...milestone, id: "m-b", title: "Milestone B" },
    ],
    changeRequests: [change],
  })
  await setup(page, "STAFF", body())
  await page.route("**" + endpoint + "/milestones/m-a", async (route) => {
    expect(route.request().method()).toBe("PATCH")
    expect(route.request().postDataJSON()).toEqual({ completed: !completed })
    if (++attempts === 1) {
      await held
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic milestone failure" },
      })
      return
    }
    completed = !completed
    await route.fulfill({ json: body() })
  })
  await page.goto(path)
  const milestoneA = page
    .getByRole("listitem")
    .filter({ hasText: "Milestone A" })
  const milestoneB = page
    .getByRole("listitem")
    .filter({ hasText: "Milestone B" })
  try {
    await milestoneA
      .getByRole("button", { name: "Mark complete", exact: true })
      .click()
    await expect(
      milestoneB.getByRole("button", { name: "Mark complete", exact: true }),
    ).toBeDisabled()
  } finally {
    release()
  }
  await expect(
    page.getByText("Couldn't update milestone", { exact: true }),
  ).toBeVisible()
  await milestoneA
    .getByRole("button", { name: "Mark complete", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Reopen", exact: true }).click()
  await expect(
    milestoneA.getByRole("button", { name: "Mark complete", exact: true }),
  ).toBeVisible()
  await lanes(
    [
      ["CHANGE", "ACCEPTED"],
      ["CHANGE", "NOT_APPROVED"],
      ["CANCELLATION", "ACCEPTED"],
      ["CANCELLATION", "NOT_APPROVED"],
    ] as const,
    async ([kind, decision]) => {
      const current = { ...body(), changeRequests: [{ ...change, kind }] }
      await page.route("**" + endpoint, (route) =>
        route.fulfill({ json: current }),
      )
      const suffix =
        kind === "CHANGE"
          ? "/change-requests/c-a"
          : "/cancellation-requests/c-a"
      let attempts = 0
      let unblock!: () => void
      const reviewPending = new Promise<void>((resolve) => {
        unblock = resolve
      })
      await page.route("**" + endpoint + suffix, async (route) => {
        expect(route.request().method()).toBe("PATCH")
        expect(route.request().postDataJSON()).toEqual({
          decision,
          responseNote: decision === "ACCEPTED" ? "" : "Synthetic reason",
        })
        if (attempts === 0) await reviewPending
        return route.fulfill(
          ++attempts === 1
            ? { status: 503, json: { error: "Synthetic review failure" } }
            : {
                json: {
                  ...current,
                  changeRequests: [{ ...change, kind, status: decision }],
                },
              },
        )
      })
      await page.goto(path)
      await page
        .getByRole("button", {
          name:
            decision === "NOT_APPROVED"
              ? "Not approve"
              : kind === "CHANGE"
                ? "Accept request"
                : "Approve cancellation",
          exact: true,
        })
        .click()
      const dialog = page.getByRole("dialog")
      const submit = dialog.getByRole("button", {
        name:
          decision === "NOT_APPROVED"
            ? kind === "CHANGE"
              ? "Not approve"
              : "Decline request"
            : kind === "CHANGE"
              ? "Accept request"
              : "Approve cancellation",
        exact: true,
      })
      if (decision === "NOT_APPROVED") {
        await dialog.getByRole("textbox").fill("ab")
        await expect(submit).toBeDisabled()
        await dialog.getByRole("textbox").fill(" Synthetic reason ")
      }
      try {
        await submit.click()
        await expect(
          dialog.getByRole("button", { name: /Saving/ }),
        ).toBeDisabled()
        await page.keyboard.press("Escape")
        await expect(dialog).toBeVisible()
      } finally {
        unblock()
      }
      await expect(
        page.getByText("Couldn't review the request", { exact: true }),
      ).toBeVisible()
      await expect(dialog).toBeVisible()
      await submit.click()
      await expect(dialog).toHaveCount(0)
      await expect(
        page.getByRole("button", { name: "Not approve", exact: true }),
      ).toHaveCount(0)
      await expect(
        page.getByRole("button", {
          name: kind === "CHANGE" ? "Accept request" : "Approve cancellation",
          exact: true,
        }),
      ).toHaveCount(0)
    },
  )
})

test("PG-051-T022 exposes controlled errors and recovers on reload", async ({
  browser,
  baseURL,
}) => {
  await lanes(["USER", "STAFF"] as const, async (role) => {
    const page = await browser.newPage({ baseURL })
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    try {
      await setup(page, role)
      const fail = async (route: Route) => {
        await held
        await route
          .fulfill({
            status: 503,
            json: { error: "Synthetic temporary failure" },
          })
          .catch((error) => {
            if (!/already handled|aborted|closed/i.test(String(error)))
              throw error
          })
      }
      await page.route("**" + endpoint, fail)
      await page.goto(path)
      if (role === "STAFF")
        await expect(page.getByText(/Loading project/)).toBeVisible()
      else
        await expect(
          page.getByRole("status", { name: "Loading project overview" }),
        ).toBeVisible()
      release()
      await expect(
        page.getByText("Synthetic temporary failure", { exact: true }),
      ).toBeVisible()
      await expect(page.getByRole("button", { name: /^Retry$/i })).toHaveCount(
        0,
      )
      if (role === "USER") {
        await page.route("**/api/projects", (route) =>
          route.fulfill({ json: [] }),
        )
        await expect(
          page.getByRole("link", { name: "Back to My Projects" }),
        ).toHaveAttribute("href", "/projects")
        await page.getByRole("link", { name: "Back to My Projects" }).click()
        await expect(page).toHaveURL(/\/projects$/)
      } else {
        await expect(
          page
            .getByRole("main", { name: "Project workspace" })
            .getByRole("alert"),
        ).toContainText("Synthetic temporary failure")
      }
      await page.unroute("**" + endpoint, fail)
      if (role === "USER") await page.goto(path)
      await page.reload()
      await expect(heading(page)).toBeVisible()
      await page.route("**" + endpoint, (route) =>
        route.fulfill({
          json: { ...project, name: "Fresh synthetic detail after refresh" },
        }),
      )
      await refresh(page)
      await expect(
        heading(page, "Fresh synthetic detail after refresh"),
      ).toBeVisible()
    } finally {
      release()
      await page.close()
    }
  })
})

test("PG-051-T023 observes real transport abort on route teardown", async ({
  page,
}) => {
  test.setTimeout(90000)
  await setup(page)
  await page.route("**/api/projects", (route) =>
    route.fulfill({
      json: [
        {
          id: "pg051-b",
          name: "Synthetic Project B",
          status: "IN_PROGRESS",
          startDate: stamp,
          updatedAt: stamp,
          request: null,
          description: null,
          completedTasks: 0,
          taskCount: 0,
          deliverableCount: 0,
        },
      ],
    }),
  )
  await page.route("**/api" + peer, (r) =>
    r.fulfill({
      json: { ...project, id: "pg051-b", name: "Synthetic Project B" },
    }),
  )
  await page.addInitScript(() => {
    const send = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (
        new URL(
          input instanceof Request ? input.url : String(input),
          location.href,
        ).pathname === "/api/projects/pg051-a"
      )
        init?.signal?.addEventListener(
          "abort",
          () => sessionStorage.setItem("pg051-abort", "true"),
          { once: true },
        )
      return send(input, init)
    }
  })
  const server = createServer()
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (
    !address ||
    typeof address === "string" ||
    address.address !== "127.0.0.1"
  )
    throw new Error("Expected owned listener")
  try {
    await lanes(
      ["section", "list to B", "other route"] as const,
      async (lane) => {
        await page.goto(path)
        await expect(heading(page)).toBeVisible()
        await page.evaluate(() => sessionStorage.removeItem("pg051-abort"))
        await page.route(
          "**" + endpoint,
          (r) => r.continue({ url: `http://127.0.0.1:${address.port}/held` }),
          { times: 1 },
        )
        const arrival = once(server, "request", {
          signal: AbortSignal.timeout(10000),
        })
        await refresh(page)
        await arrival
        const failed = page.waitForEvent("requestfailed", {
          predicate: (r) =>
            pathname(r.url()) === endpoint || pathname(r.url()) === "/held",
          timeout: 15000,
        })
        if (lane === "section") {
          await page.getByRole("link", { name: "Notes", exact: true }).click()
          await expect(page).toHaveURL(/\?tab=notes$/)
        } else {
          await page
            .getByRole("link", { name: "Back to projects", exact: true })
            .click()
          await expect(page).toHaveURL(/\/projects$/)
          if (lane === "list to B")
            await page
              .getByRole("link", { name: "Synthetic Project B", exact: true })
              .click()
        }
        expect((await failed).failure()?.errorText).toMatch(/abort|cancel/i)
        await expect
          .poll(() =>
            page.evaluate(() => sessionStorage.getItem("pg051-abort")),
          )
          .toBe("true")
        if (lane === "list to B")
          await expect(heading(page, "Synthetic Project B")).toBeVisible()
        if (lane !== "section") await expect(heading(page)).toHaveCount(0)
      },
    )
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    )
  }
})

test("PG-051-T024 proves obsolete response consumption independently of rejection", async ({
  page,
}) => {
  test.setTimeout(90000)
  let accessToken = "test-session"
  await restoreSession(page, "USER", { accessToken: () => accessToken })
  await page.route("**" + endpoint, (r) => r.fulfill({ json: project }))
  await page.route("**/api/projects", (r) =>
    r.fulfill({
      json: [
        {
          id: "pg051-b",
          name: "Synthetic Project B",
          status: "IN_PROGRESS",
          startDate: stamp,
          updatedAt: stamp,
          request: null,
          description: null,
          completedTasks: 0,
          taskCount: 0,
          deliverableCount: 0,
        },
      ],
    }),
  )
  await page.addInitScript(() => {
    const send = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (
        new URL(
          input instanceof Request ? input.url : String(input),
          location.href,
        ).pathname !== "/api/projects/pg051-a" ||
        sessionStorage.getItem("pg051-late") !== "yes"
      )
        return send(input, init)
      sessionStorage.removeItem("pg051-late")
      return send(input, { ...init, signal: undefined }).then((response) => {
        const read = response.json.bind(response)
        response.json = async () => {
          const body = await read()
          sessionStorage.setItem("pg051-consumed", body.name)
          return body
        }
        return response
      })
    }
  })
  await page.goto(path)
  await expect(heading(page)).toBeVisible()
  const replacement = {
    ...project,
    id: "pg051-b",
    name: "Synthetic Project B",
    notes: [],
  }
  await page.route("**/api" + peer, (r) => r.fulfill({ json: replacement }))
  await lanes([false, true], async (failOld) => {
    await page.goto(path)
    await expect(heading(page)).toBeVisible()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let held = false
    await page.route(
      "**" + endpoint,
      async (r) => {
        held = true
        await gate
        if (failOld) {
          await r.abort("failed")
          return
        }
        await r.fulfill({
          json: {
            ...project,
            name: "Obsolete synthetic detail",
            notes: [note],
          },
        })
      },
      { times: 1 },
    )
    try {
      await page.evaluate(() => sessionStorage.setItem("pg051-late", "yes"))
      await refresh(page)
      await expect.poll(() => held).toBe(true)
      await page
        .getByRole("link", { name: "Back to projects", exact: true })
        .click()
      await page
        .getByRole("link", { name: replacement.name, exact: true })
        .click()
      await expect(heading(page, replacement.name)).toBeVisible()
      const delivered = page.waitForEvent(
        failOld ? "requestfailed" : "requestfinished",
        {
          predicate: (r) => pathname(r.url()) === endpoint,
        },
      )
      release()
      await delivered
      if (!failOld)
        await expect
          .poll(() =>
            page.evaluate(() => sessionStorage.getItem("pg051-consumed")),
          )
          .toBe("Obsolete synthetic detail")
      await expect(heading(page, replacement.name)).toBeVisible()
      await expect(heading(page, "Obsolete synthetic detail")).toHaveCount(0)
      await expect(page.getByText(note.content, { exact: true })).toHaveCount(0)
    } finally {
      release()
    }
  })
  await page.route("**/api" + peer, (route) =>
    route.fulfill({ status: 404, json: { error: "Synthetic B denied" } }),
  )
  await page.goto(peer)
  await expect(
    page.getByText("Synthetic B denied", { exact: true }),
  ).toBeVisible()
  await expect(heading(page, replacement.name)).toHaveCount(0)
  await page.route("**/api" + peer, (route) =>
    route.fulfill({
      json: { ...project, id: "pg051-b", name: "Synthetic Project B" },
    }),
  )
  await page.reload()
  await expect(heading(page, "Synthetic Project B")).toBeVisible()
  await page.route("**/api/**", (route) =>
    route.request().headers().authorization
      ? route.fallback()
      : route.fulfill({
          status: 401,
          json: { error: "Authentication required" },
        }),
  )
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      status: 401,
      json: { error: "Invalid or expired session" },
    }),
  )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page).toHaveURL(/\/login/, { timeout: 15000 })
  await expect(heading(page, "Synthetic Project B")).toHaveCount(0)
  const ownerB = {
    id: "pg051-owner-b",
    email: "owner-b@example.invalid",
    fullName: "Synthetic Owner B",
    role: "USER",
  }
  const ownerA = {
    ...ownerB,
    id: "pg051-owner-a",
    email: "owner-a@example.invalid",
    fullName: "Synthetic Owner A",
  }
  let signedIn = ownerA
  await page.route("**/api/auth/login", async (route) => {
    const { email } = route.request().postDataJSON() as { email: string }
    expect([ownerA.email, ownerB.email]).toContain(email)
    signedIn = email === ownerA.email ? ownerA : ownerB
    accessToken = signedIn === ownerA ? "pg051-session-a" : "pg051-session-b"
    await route.fulfill({
      json: {
        token: accessToken,
        refreshToken:
          signedIn === ownerA ? "pg051-refresh-a" : "pg051-refresh-b",
        user: signedIn,
        expiresIn: 900,
      },
    })
  })
  await page.route("**/api/auth/me", (route) => {
    expect(route.request().headers().authorization).toBe(
      "Bearer " + accessToken,
    )
    return route.fulfill({ json: { user: signedIn } })
  })
  await page.route("**/api" + peer, (route) => {
    expect(route.request().headers().authorization).toBe(
      "Bearer pg051-session-b",
    )
    return route.fulfill({ json: replacement })
  })
  const signIn = async (email: string, token: string) => {
    await page.getByLabel("Email address", { exact: true }).fill(email)
    await page
      .getByLabel("Password", { exact: true })
      .fill("Synthetic-Password-2026!")
    await page.getByRole("button", { name: /sign in|log in/i }).click()
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
      )
      .toBe(token)
  }
  await page.route("**/api/auth/logout", (route) => {
    expect(route.request().headers().authorization).toBe(
      "Bearer " + accessToken,
    )
    return route.fulfill({ status: 204 })
  })
  const signOut = async () => {
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Log out" }).click()
    await expect(page).toHaveURL(/\/login/, { timeout: 15000 })
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
      )
      .toBeNull()
  }
  await signIn(ownerA.email, "pg051-session-a")
  await page.goto(path)
  await expect(heading(page)).toBeVisible()
  await signOut()
  await expect(heading(page)).toHaveCount(0)
  await signIn(ownerB.email, "pg051-session-b")
  await page.goto(peer)
  await expect(heading(page, replacement.name)).toBeVisible()
  await expect(heading(page)).toHaveCount(0)
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => /token/i.test(key)),
    ),
  ).toEqual([])
  await signOut()
  await expect(heading(page, replacement.name)).toHaveCount(0)
})

test("PG-051-T025 measures responsive detail and operates both actor dialogs by keyboard", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(360000)
  await setup(page, "USER", { ...project, deliverables: [deliverable] })
  const widths = [
    390, 559, 560, 639, 640, 766, 767, 768, 1023, 1024, 1025, 1440,
  ]
  await lanes(widths, async (width) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(path)
    await expect(heading(page)).toBeVisible()
    const geometry = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }))
    console.log("PG051 viewport", JSON.stringify(geometry))
    expect.soft(geometry.viewport).toBe(width)
    expect.soft(geometry.document).toBeLessThanOrEqual(width)
    expect.soft(geometry.body).toBeLessThanOrEqual(width)
    const summary = await page
      .getByRole("region", { name: "Project activity" })
      .evaluate((node) => ({
        padding: getComputedStyle(node.closest("main")!).paddingLeft,
        columns: getComputedStyle(node.parentElement!)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
      }))
    console.log("PG051 overview", JSON.stringify({ width, ...summary }))
    expect.soft(summary.padding).toBe("0px")
    expect.soft(summary.columns).toBe(width < 1024 ? 1 : 2)
    await tabTo(page, brief(page))
    await page.keyboard.press("Enter")
    const panel = page.getByRole("dialog", { name: "Edit project brief" })
    await expect(panel).toBeVisible()
    const panelPadding = await panel
      .locator("header")
      .evaluate((node) => getComputedStyle(node).paddingLeft)
    console.log("PG051 panel padding", width, panelPadding)
    expect.soft(panelPadding).toBe(width < 560 ? "20px" : "24px")
    await page.keyboard.press("Escape")
    await expect(panel).toBeVisible()
    const cancel = panel.getByRole("button", { name: "Cancel", exact: true })
    await tabTo(page, cancel)
    await page.keyboard.press("Enter")
    await expect(panel).toHaveCount(0)
    await expect.soft(brief(page)).toBeFocused()
    await tabTo(page, newRequest(page))
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    const footerDirection = await dialog
      .getByRole("button", { name: "Cancel", exact: true })
      .evaluate((node) => getComputedStyle(node.parentElement!).flexDirection)
    console.log("PG051 request footer", width, footerDirection)
    expect.soft(footerDirection).toBe(width < 640 ? "column-reverse" : "row")
    const trigger = dialog.getByRole("combobox", {
      name: "Project request type",
    })
    await tabTo(page, trigger)
    await page.keyboard.press("Enter")
    await expect(
      page.getByRole("option", { name: "Request cancellation", exact: true }),
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
    await expect(dialog).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialog).toHaveCount(0)
    await expect.soft(newRequest(page)).toBeFocused({ timeout: 1500 })
    const menu = page.getByRole("button", {
      name: "Open navigation menu",
      exact: true,
    })
    if (await menu.isVisible()) {
      await tabTo(page, menu)
      await page.keyboard.press("Enter")
    }
    const deliverables = page.getByRole("link", { name: /^Deliverables/ })
    await tabTo(page, deliverables)
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\?tab=deliverables$/)
    const view = page.getByRole("link", {
      name: "View " + deliverable.title,
      exact: true,
    })
    await expect(view).toBeVisible()
    const columns = await view.evaluate(
      (node) =>
        getComputedStyle(node.parentElement!)
          .gridTemplateColumns.trim()
          .split(/\s+/).length,
    )
    console.log("PG051 deliverable columns", width, columns)
    expect.soft(columns).toBe(width < 767 ? 2 : width < 1024 ? 3 : 4)
    await tabTo(page, view)
    await expect(view).toHaveAttribute("href", path + "/deliverables/child-a")
  })
  const staff = await browser.newPage({ baseURL })
  try {
    await setup(staff, "STAFF", {
      ...project,
      canReviewChanges: true,
      milestones: [milestone],
      changeRequests: [change],
    })
    await lanes(
      widths.flatMap((width) =>
        ["Accept request", "Not approve"].map(
          (label) => [width, label] as const,
        ),
      ),
      async ([width, label]) => {
        await staff.setViewportSize({ width, height: 900 })
        await staff.goto(path)
        const opener = staff.getByRole("button", { name: label, exact: true })
        await expect(opener).toBeVisible()
        await tabTo(staff, opener)
        await staff.keyboard.press("Enter")
        const dialog = staff.getByRole("dialog")
        await expect(dialog).toBeVisible()
        await staff.keyboard.press("Escape")
        await expect(dialog).toHaveCount(0)
        await expect.soft(opener).toBeFocused({ timeout: 1500 })
      },
    )
  } finally {
    await staff.close()
  }
})
