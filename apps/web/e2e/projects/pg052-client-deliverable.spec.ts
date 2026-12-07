import { expect, test, type Page } from "@playwright/test"
import type { ProjectWorkspace } from "../../src/features/projects/api/projects-api"
import { configureRegressionTest, mockApi } from "../regression-support"

configureRegressionTest()

const timestamp = "2026-11-10T08:00:00.000Z"
const projectId = "p23-project"
const deliverableId = "p23-deliverable"
const fileName = "Converyn – Design Kit V3.txt"

function projectFixture(
  mimeType = "text/plain",
  status: ProjectWorkspace["status"] = "COMPLETED",
): ProjectWorkspace {
  return {
    id: projectId,
    name: "Aurora launch",
    description: "Client-facing project brief",
    status,
    startDate: timestamp,
    createdAt: timestamp,
    workspaceManaged: true,
    canManage: false,
    canReviewChanges: false,
    request: {
      id: "p23-request",
      referenceNumber: "P23-001",
      service: { name: "Brand design" },
    },
    milestones: [],
    progress: { completed: 4, total: 4 },
    changeRequests: [],
    deliverables: [
      {
        id: deliverableId,
        title: "Approved brand concept",
        description: "Review the final palette and typography treatment.",
        expectedFileType: "Text document",
        sentToClientAt: timestamp,
        workflowFile: {
          id: "p23-file",
          name: fileName,
          mimeType,
          size: 26,
          createdAt: timestamp,
        },
        clientReviews: [],
      },
    ],
  }
}

async function routeProject(
  page: Page,
  project: ProjectWorkspace,
  options: {
    failFile?: boolean
    failProject?: boolean
    failReview?: () => boolean
    reviewGate?: Promise<void>
    role?: "USER" | "STAFF" | "ADMIN" | "SUPERADMIN"
    projectGate?: Promise<void>
    fileGate?: Promise<void>
    bytes?: Buffer
  } = {},
) {
  await mockApi(page, options.role ?? "USER")
  // Blob preview iframes have an opaque origin; only seed the portal document.
  await page.addInitScript(() => {
    if (window !== window.top) return
    sessionStorage.setItem("nexus.auth.token", "test-session")
    sessionStorage.setItem("nexus.auth.refreshToken", "test-refresh")
  })
  const fileReads: string[] = []
  const writes: { path: string; body: Record<string, unknown> }[] = []
  await page.route(`**/api/projects/${projectId}**`, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    expect(request.headers().authorization).toBe("Bearer test-session")
    if (path === `/api/projects/${projectId}` && request.method() === "GET") {
      await options.projectGate
      if (options.failProject)
        return route.fulfill({
          status: 503,
          json: { error: "Project temporarily unavailable" },
        })
      return route.fulfill({ json: project })
    }
    if (
      path ===
        `/api/projects/${projectId}/deliverables/${deliverableId}/file` &&
      request.method() === "GET"
    ) {
      fileReads.push(path)
      await options.fileGate
      if (options.failFile)
        return route.fulfill({
          status: 503,
          json: { error: "File temporarily unavailable" },
        })
      return route.fulfill({
        status: 200,
        contentType: project.deliverables?.[0]?.workflowFile.mimeType,
        body:
          options.bytes ??
          (project.deliverables?.[0]?.workflowFile.mimeType ===
          "application/zip"
            ? emptyZip
            : "Page 23 test deliverable bytes"),
      })
    }
    if (
      path ===
        `/api/projects/${projectId}/deliverables/${deliverableId}/review` &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON() as Record<string, unknown>
      writes.push({ path, body })
      await options.reviewGate
      if (options.failReview?.())
        return route.fulfill({
          status: 503,
          json: { error: "Review temporarily unavailable" },
        })
      const deliverable = project.deliverables?.[0]
      if (deliverable) {
        deliverable.clientReviews = [
          {
            status: body.decision as "APPROVED" | "REVISION_REQUESTED",
            note: (body.note as string) || null,
            workflowFileId: deliverable.workflowFile.id,
            createdAt: timestamp,
          },
        ]
      }
      return route.fulfill({ json: project })
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } })
  })
  return { fileReads, writes }
}

const path = `/projects/${projectId}/deliverables/${deliverableId}`
const heading = "Approved brand concept"
const emptyZip = Buffer.from(
  "504b0506000000000000000000000000000000000000",
  "hex",
)

async function tabTo(page: Page, control: ReturnType<Page["getByRole"]>) {
  for (let count = 0; count < 80; count++) {
    await page.keyboard.press("Tab")
    if (await control.evaluate((element) => element === document.activeElement))
      return
  }
  await expect(control).toBeFocused()
}

test("PG-052-T017 bounded missing child on canonical deep link", async ({
  page,
  browser,
}) => {
  const project = projectFixture()
  project.deliverables = []
  const state = await routeProject(page, project)
  await page.goto(path)
  await expect(
    page.getByText("Shared deliverable not found", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Back to project", exact: true }),
  ).toHaveAttribute("href", `/projects/${projectId}`)
  expect(state.fileReads).toEqual([])
  expect(state.writes).toEqual([])
  await page.goto(`/projects/${projectId}/deliverables/malformed.id`)
  await expect(
    page.getByText("Shared deliverable not found", { exact: true }),
  ).toBeVisible()
  expect(state.fileReads).toEqual([])
  expect(state.writes).toEqual([])
  const authorized = await routeProject(page, projectFixture("application/zip"))
  await page.goto(path)
  await expect(
    page.getByRole("heading", { name: heading, exact: true }),
  ).toBeVisible()
  expect(authorized.fileReads).toEqual([])
  expect(authorized.writes).toEqual([])
  const origin = new URL(page.url()).origin
  for (const role of ["STAFF", "ADMIN", "SUPERADMIN", "anonymous"] as const) {
    await test.step(role, async () => {
      const context = await browser.newContext({ baseURL: origin })
      try {
        const lane = await context.newPage()
        const lanes =
          role === "anonymous"
            ? null
            : await routeProject(lane, project, { role })
        await lane.goto(path)
        if (role === "STAFF") {
          await expect(
            lane.getByText("Shared deliverable not found", { exact: true }),
          ).toBeVisible()
        } else {
          await expect(lane).toHaveURL(
            role === "anonymous" ? /\/login(?:\?|$)/ : /\/module(?:\/|$)/,
          )
        }
        expect(lanes?.fileReads ?? []).toEqual([])
        expect(lanes?.writes ?? []).toEqual([])
      } finally {
        await context.close()
      }
    })
  }
})

test("PG-052-T018 responsive actions are keyboard reachable", async ({
  page,
}) => {
  const state = await routeProject(page, projectFixture("application/zip"))
  for (const width of [390, 639, 640, 766, 767, 768, 1279, 1280, 1440]) {
    await test.step(`${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await expect(page.getByRole("heading", { name: heading })).toBeVisible()
      expect(await page.evaluate(() => window.innerWidth)).toBe(width)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      await tabTo(
        page,
        page.getByRole("link", { name: /back to aurora launch deliverables/i }),
      )
      const button = page.getByRole("button", { name: "Download", exact: true })
      await tabTo(page, button)
      const downloaded = page.waitForEvent("download")
      await page.keyboard.press("Enter")
      expect((await downloaded).suggestedFilename()).toBe(fileName)
    })
  }
  expect(state.fileReads).toHaveLength(9)
})

test("PG-052-T019 approval keyboard dismissal and retry", async ({
  page,
  browser,
}) => {
  test.setTimeout(75000)
  const origin = new URL(
    path,
    page.url() === "about:blank" ? process.env.PG052_ORIGIN : page.url(),
  ).origin
  const errors: unknown[] = []
  for (const width of [390, 639, 640, 768, 1440]) {
    const context = await browser.newContext({
      baseURL: origin,
      viewport: { width, height: 900 },
    })
    try {
      await test.step(`${width}px keyboard lane`, async () => {
        const page = await context.newPage()
        let fail = true
        const state = await routeProject(
          page,
          projectFixture("application/zip"),
          {
            failReview: () => {
              const current = fail
              fail = false
              return current
            },
          },
        )
        await page.goto(path)
        const opener = page.getByRole("button", {
          name: "Approve deliverable",
          exact: true,
        })
        await tabTo(page, opener)
        await page.keyboard.press("Enter")
        const dialog = page.getByRole("dialog", {
          name: "Approve this deliverable?",
        })
        await expect(dialog).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(dialog).toHaveCount(0)
        try {
          await expect(opener).toBeFocused()
        } catch (error) {
          errors.push(error)
        }
        // Start the separate retry lane from a known route state.
        await page.goto(path)
        await tabTo(page, opener)
        await page.keyboard.press("Enter")
        const submit = dialog.getByRole("button", {
          name: "Approve deliverable",
          exact: true,
        })
        await tabTo(page, submit)
        await page.keyboard.press("Enter")
        await expect(
          dialog.getByText("Review temporarily unavailable"),
        ).toBeVisible()
        if (
          !(await submit.evaluate(
            (element) => element === document.activeElement,
          ))
        )
          await tabTo(page, submit)
        await page.keyboard.press("Enter")
        await expect(
          page.getByText("You approved this version.", { exact: true }),
        ).toBeVisible()
        expect(state.writes.map((entry) => entry.body)).toEqual([
          { decision: "APPROVED", note: "" },
          { decision: "APPROVED", note: "" },
        ])
      })
    } catch (error) {
      errors.push(error)
    } finally {
      await context.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Independent keyboard lanes failed")
})

test("PG-052-T020 revision keyboard submission and recovery", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(75000)
  const origin = new URL(path, baseURL).origin
  const errors: unknown[] = []
  for (const width of [390, 639, 640, 768, 1440]) {
    const context = await browser.newContext({
      baseURL: origin,
      viewport: { width, height: 900 },
    })
    try {
      await test.step(`${width}px keyboard lane`, async () => {
        const page = await context.newPage()
        let fail = true
        let release!: () => void
        const reviewGate = new Promise<void>((resolve) => {
          release = resolve
        })
        const state = await routeProject(
          page,
          projectFixture("application/zip"),
          {
            reviewGate,
            failReview: () => {
              const current = fail
              fail = false
              return current
            },
          },
        )
        await page.goto(path)
        const opener = page.getByRole("button", { name: "Request a revision" })
        await tabTo(page, opener)
        await page.keyboard.press("Enter")
        const dialog = page.getByRole("dialog")
        await expect(dialog).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(dialog).toHaveCount(0)
        try {
          await expect(opener).toBeFocused()
        } catch (error) {
          errors.push(error)
          await page.goto(path)
          await tabTo(page, opener)
        }
        await page.keyboard.press("Enter")
        await expect(dialog).toBeVisible()
        const note = dialog.getByRole("textbox")
        if (
          !(await note.evaluate(
            (element) => element === document.activeElement,
          ))
        )
          await tabTo(page, note)
        await page.keyboard.type("  Adjust layout  ")
        const submit = dialog.getByRole("button", {
          name: "Send revision request",
        })
        await tabTo(page, submit)
        await page.keyboard.press("Enter")
        try {
          await expect.poll(() => state.writes.length).toBe(1)
          await page.keyboard.press("Escape")
          await expect(dialog).toBeVisible()
          await expect(
            dialog.getByRole("button", { name: "Sending…" }),
          ).toBeDisabled()
          await page.keyboard.press("Enter")
          expect(state.writes).toHaveLength(1)
        } finally {
          release()
        }
        await expect(
          dialog.getByText("Review temporarily unavailable"),
        ).toBeVisible()
        await expect(note).toHaveValue("  Adjust layout  ")
        if (
          !(await submit.evaluate(
            (element) => element === document.activeElement,
          ))
        )
          await tabTo(page, submit)
        await page.keyboard.press("Enter")
        await expect(dialog).toHaveCount(0)
        await expect(
          page.getByText("Revision requested", { exact: true }),
        ).toBeVisible()
        expect(state.writes.map((entry) => entry.body)).toEqual([
          { decision: "REVISION_REQUESTED", note: "Adjust layout" },
          { decision: "REVISION_REQUESTED", note: "Adjust layout" },
        ])
      })
    } catch (error) {
      errors.push(error)
    } finally {
      await context.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Independent keyboard lanes failed")
})

test("PG-052-T021 metadata and preview failures permit reload recovery", async ({
  page,
}) => {
  const state = await routeProject(page, projectFixture(), {
    failProject: true,
  })
  await page.goto(path)
  await expect(
    page.getByText("Project temporarily unavailable", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Back to project", exact: true }),
  ).toHaveAttribute("href", `/projects/${projectId}`)
  expect(state.fileReads).toEqual([])
  const preview = await routeProject(page, projectFixture(), { failFile: true })
  await page.reload()
  await expect(
    page.getByText("File temporarily unavailable", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Approve deliverable" }),
  ).toHaveCount(0)
  expect(preview.fileReads).toHaveLength(1)
  const recovery = await routeProject(page, projectFixture())
  const metadata = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/projects/${projectId}` &&
      response.request().method() === "GET",
  )
  const file = page.waitForResponse((response) =>
    response.url().endsWith("/file"),
  )
  await page.reload()
  expect((await metadata).status()).toBe(200)
  expect((await file).status()).toBe(200)
  await expect(page.getByRole("heading", { name: heading })).toBeVisible()
  expect(recovery.fileReads).toHaveLength(1)
  expect(recovery.writes).toEqual([])
  expect(state.writes).toEqual([])
  expect(preview.writes).toEqual([])
  const missingProject = projectFixture()
  missingProject.deliverables = []
  const missing = await routeProject(page, missingProject)
  await page.reload()
  await expect(
    page.getByText("Shared deliverable not found", { exact: true }),
  ).toBeVisible()
  expect(missing.fileReads).toEqual([])
  expect(missing.writes).toEqual([])
})

test("PG-052-T022 late preview URL revoked after actual parent navigation", async ({
  page,
}) => {
  const metadataPage = await page.context().newPage()
  let releaseMetadata!: () => void
  const projectGate = new Promise<void>((resolve) => {
    releaseMetadata = resolve
  })
  let metadataError: unknown
  try {
    await routeProject(metadataPage, projectFixture(), { projectGate })
    const seen = metadataPage.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === `/api/projects/${projectId}`,
    )
    await metadataPage.goto(path)
    const pending = await seen
    const aborted = metadataPage
      .waitForEvent("requestfailed", {
        predicate: (request) => request === pending,
        timeout: 7000,
      })
      .catch(() => null)
    await metadataPage
      .locator('a[href="/projects"]')
      .filter({ visible: true })
      .first()
      .click()
    await expect(metadataPage).toHaveURL("/projects")
    expect((await aborted)?.failure()?.errorText).toMatch(/ERR_ABORTED/)
  } catch (error) {
    metadataError = error
  } finally {
    releaseMetadata()
    await metadataPage.close()
  }
  await page.addInitScript(() => {
    const created: string[] = []
    const revoked: string[] = []
    Object.assign(window, { pg052Urls: { created, revoked } })
    const create = URL.createObjectURL.bind(URL)
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = (value) => {
      const url = create(value)
      created.push(url)
      return url
    }
    URL.revokeObjectURL = (url) => {
      revoked.push(url)
      revoke(url)
    }
  })
  let release: () => void = () => undefined
  const fileGate = new Promise<void>((resolve) => {
    release = resolve
  })
  const state = await routeProject(page, projectFixture(), { fileGate })
  try {
    await page.goto(path)
    await expect.poll(() => state.fileReads.length).toBe(1)
    const response = page.waitForResponse((result) =>
      result.url().endsWith("/file"),
    )
    await page
      .locator('a[href="/projects"]')
      .filter({ visible: true })
      .first()
      .click()
    await expect(page).toHaveURL("/projects")
    release()
    expect(await (await response).finished()).toBeNull()
    await expect
      .poll(() =>
        page.evaluate(() => {
          const state = (
            window as Window & {
              pg052Urls?: { created: string[]; revoked: string[] }
            }
          ).pg052Urls
          return (
            state?.created.some((url) => state.revoked.includes(url)) ?? false
          )
        }),
      )
      .toBe(true)
    await expect(page.getByRole("heading", { name: heading })).toHaveCount(0)
  } finally {
    release()
  }
  if (metadataError) throw metadataError
})

function blankPdf() {
  let pdf = "%PDF-1.4\n"
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>",
  ]
  const offsets = objects.map((value, index) => {
    const offset = pdf.length
    pdf += `${index + 1} 0 obj\n${value}\nendobj\n`
    return offset
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets)
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`
  return Buffer.from(
    pdf + `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  )
}

test("PG-052-T023 file representations and download URL cleanup", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60000)
  const types = [
    ["application/pdf", blankPdf()],
    [
      "image/png",
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWNwCEhwCEhggFAAGc4DwYjnMVkAAAAASUVORK5CYII=",
        "base64",
      ),
    ],
    [
      "image/jpeg",
      Buffer.from(
        "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ2AaK//2Q==",
        "base64",
      ),
    ],
    ["text/plain", Buffer.from("PG-052 synthetic text\n")],
    ["application/zip", emptyZip],
  ] as const
  const failures: unknown[] = []
  for (const [mime, expected] of types) {
    const context = await browser.newContext({ baseURL })
    try {
      await test.step(mime, async () => {
        const page = await context.newPage()
        await page.addInitScript(() => {
          const active: string[] = []
          const revoked: string[] = []
          Object.assign(window, { pg052DownloadUrls: { active, revoked } })
          const create = URL.createObjectURL.bind(URL)
          const revoke = URL.revokeObjectURL.bind(URL)
          URL.createObjectURL = (blob) => {
            const url = create(blob)
            active.push(url)
            return url
          }
          URL.revokeObjectURL = (url) => {
            revoked.push(url)
            revoke(url)
          }
        })
        const state = await routeProject(page, projectFixture(mime), {
          bytes: expected,
        })
        await page.goto(path)
        if (mime === "application/zip") {
          await expect(
            page.getByText("Preview unavailable", { exact: true }),
          ).toBeVisible()
          await expect(page.locator("iframe")).toHaveCount(0)
          expect(state.fileReads).toEqual([])
        } else {
          await expect(page.getByTitle(`Preview: ${fileName}`)).toBeVisible()
          expect(state.fileReads).toHaveLength(1)
        }
        const wait = page.waitForEvent("download")
        const label = mime === "application/zip" ? "Download file" : "Download"
        await page.getByRole("button", { name: label, exact: true }).click()
        const download = await wait
        expect(download.suggestedFilename()).toBe(fileName)
        const stream = await download.createReadStream()
        const chunks: Buffer[] = []
        for await (const chunk of stream) chunks.push(Buffer.from(chunk))
        expect(Buffer.concat(chunks)).toEqual(expected)
        await expect
          .poll(() =>
            page.evaluate(() => {
              const view = window as Window & {
                pg052DownloadUrls?: { active: string[]; revoked: string[] }
              }
              const created = view.pg052DownloadUrls?.active.at(-1)
              return Boolean(
                created && view.pg052DownloadUrls?.revoked.includes(created),
              )
            }),
          )
          .toBe(true)
      })
    } catch (error) {
      failures.push(error)
    } finally {
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      "Independent file representations failed",
    )
})
