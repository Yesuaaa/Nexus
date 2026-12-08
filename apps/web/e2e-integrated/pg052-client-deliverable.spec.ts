import { createHash } from "node:crypto"
import { expect, test } from "@playwright/test"

const path = "/projects/pg052-pa/deliverables/pg052-ma"
const source = Buffer.from("PG-052 owner A v1\n")
const hash = createHash("sha256").update(source).digest("hex")

type Session = { id: string; token: string; refreshToken: string }
type Observation = {
  files: { bytes: string; hash: string }[]
  milestones: { id: string; workflowFileId: string }[]
  projects: { id: string; status: string; updatedAt: string }[]
  reviews: {
    clientId: string
    milestoneId: string
    workflowFileId: string
    status: string
  }[]
  audits: {
    event: string
    targetId: string
    actorId: string
    projectId: string
  }[]
  receipts: {
    method: string
    path: string
    status: number
    actor: string
    correlationId: string
  }[]
}

test("PG-052-T024 file transfer and persisted review over actual Next rewrite", async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000)
  async function observe<T>(name: string): Promise<T> {
    const result = await request.get(
      `${process.env.API_PROXY_TARGET}/__pg052/${name}`,
      {
        headers: { "x-pg052-key": process.env.PG052_BROWSER_KEY ?? "" },
      },
    )
    expect(result.status()).toBe(200)
    return result.json() as Promise<T>
  }
  const before = await observe<Observation>("state")
  const owner = await observe<Session>("session/owner")
  const context = await browser.newContext({
    baseURL: process.env.PG052_ORIGIN,
  })
  const browserReceipts: {
    method: string
    path: string
    status: number
    correlationId: string
  }[] = []
  try {
    await context.addInitScript((actor) => {
      if (window !== window.top || location.hostname !== "127.0.0.1") return
      sessionStorage.setItem("nexus.auth.token", actor.token)
      sessionStorage.setItem("nexus.auth.refreshToken", actor.refreshToken)
    }, owner)
    const page = await context.newPage()
    page.on("response", (response) => {
      const url = new URL(response.url())
      const correlationId = response.headers()["x-correlation-id"]
      if (
        url.origin === process.env.PG052_ORIGIN &&
        url.pathname.startsWith("/api/projects/") &&
        correlationId
      ) {
        browserReceipts.push({
          method: response.request().method(),
          path: url.pathname,
          status: response.status(),
          correlationId,
        })
      }
    })
    await page.addInitScript(() => {
      const original = URL.createObjectURL.bind(URL)
      const recorded = new Map<string, Promise<number[]>>()
      Object.assign(window, { pg052RecordedBlobs: recorded })
      URL.createObjectURL = (input) => {
        const address = original(input)
        if (input instanceof Blob) {
          recorded.set(
            address,
            input
              .arrayBuffer()
              .then((bytes) => Array.from(new Uint8Array(bytes))),
          )
        }
        return address
      }
    })
    const preview = page.waitForResponse((r) =>
      r.url().endsWith(`/api${path}/file`),
    )
    await page.goto(path)
    await expect(
      page.getByRole("heading", { name: "pg052-ma", exact: true }),
    ).toBeVisible()
    await expect(page.getByTitle("Preview: pg052-ma.txt")).toBeVisible()
    expect((await preview).status()).toBe(200)
    const previewBytes = await page
      .getByTitle("Preview: pg052-ma.txt")
      .evaluate(async (frame) => {
        if (!(frame instanceof HTMLIFrameElement)) return []
        const view = window as Window & {
          pg052RecordedBlobs?: Map<string, Promise<number[]>>
        }
        return (await view.pg052RecordedBlobs?.get(frame.src)) ?? []
      })
    expect(Buffer.from(previewBytes)).toEqual(source)
    const downloaded = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download", exact: true }).click()
    const download = await downloaded
    expect(download.suggestedFilename()).toBe("pg052-ma.txt")
    const stream = await download.createReadStream()
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(Buffer.from(chunk))
    const downloadedBytes = Buffer.concat(chunks)
    expect(downloadedBytes).toEqual(source)
    expect(createHash("sha256").update(downloadedBytes).digest("hex")).toBe(
      hash,
    )
    await page
      .getByRole("button", { name: "Approve deliverable", exact: true })
      .click()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Approve deliverable", exact: true })
      .click()
    await expect(
      page.getByText("You approved this version.", { exact: true }),
    ).toBeVisible()
  } finally {
    await context.close()
  }
  for (const lane of ["foreign", "admin", "staff"]) {
    const actor = await observe<Session>(`session/${lane}`)
    const headers = { Authorization: `Bearer ${actor.token}` }
    const url = `${process.env.API_PROXY_TARGET}/api${path}`
    if (lane === "staff") {
      const parent = await request.get(
        `${process.env.API_PROXY_TARGET}/api/projects/pg052-pa`,
        { headers },
      )
      expect(parent.status()).toBe(200)
      expect((await parent.json()).deliverables).toEqual([])
    }
    expect((await request.get(url + "/file", { headers })).status()).toBe(404)
    expect(
      (
        await request.post(url + "/review", {
          headers,
          data: { decision: "APPROVED" },
        })
      ).status(),
    ).toBe(404)
    if (lane !== "admin") continue
    const admin = await browser.newContext({
      baseURL: process.env.PG052_ORIGIN,
    })
    try {
      await admin.addInitScript((session) => {
        if (window !== window.top || location.hostname !== "127.0.0.1") return
        sessionStorage.setItem("nexus.auth.token", session.token)
        sessionStorage.setItem("nexus.auth.refreshToken", session.refreshToken)
      }, actor)
      const page = await admin.newPage()
      await page.goto(path)
      await expect(page).toHaveURL(/\/module(?:\/|$)/)
    } finally {
      await admin.close()
    }
  }
  const after = await observe<Observation>("state")
  const child = before.milestones.find((row) => row.id === "pg052-ma")
  expect(child).toBeDefined()
  expect(after.milestones).toEqual(before.milestones)
  expect(after.files).toEqual(before.files)
  const originalProject = before.projects.find((row) => row.id === "pg052-pa")
  const updatedProject = after.projects.find((row) => row.id === "pg052-pa")
  expect(originalProject).toBeDefined()
  expect(updatedProject).toBeDefined()
  expect(Date.parse(updatedProject!.updatedAt)).toBeGreaterThan(
    Date.parse(originalProject!.updatedAt),
  )
  expect({ ...updatedProject, updatedAt: originalProject!.updatedAt }).toEqual(
    originalProject,
  )
  expect(after.projects.filter((row) => row.id !== "pg052-pa")).toEqual(
    before.projects.filter((row) => row.id !== "pg052-pa"),
  )
  expect(after.files).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ hash, bytes: source.toString("base64") }),
    ]),
  )
  expect(after.reviews).toEqual([
    expect.objectContaining({
      clientId: owner.id,
      milestoneId: "pg052-ma",
      workflowFileId: child?.workflowFileId,
      status: "APPROVED",
    }),
  ])
  expect(after.audits).toEqual([
    expect.objectContaining({
      event: "DELIVERABLE_CLIENT_REVIEWED",
      actorId: owner.id,
      projectId: "pg052-pa",
      targetId: "pg052-ma",
    }),
  ])
  const receipts = after.receipts.slice(before.receipts.length)
  expect(
    receipts.filter(
      (r) =>
        r.actor === owner.id &&
        r.path === `/api${path}/file` &&
        r.status === 200,
    ),
  ).toHaveLength(2)
  for (const [method, endpoint] of [
    ["GET", "/api/projects/pg052-pa"],
    ["POST", `/api${path}/review`],
  ]) {
    expect(receipts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method,
          path: endpoint,
          status: 200,
          actor: owner.id,
          correlationId: expect.any(String),
        }),
      ]),
    )
  }
  for (const actual of browserReceipts) {
    expect(receipts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ...actual, actor: owner.id }),
      ]),
    )
  }
  expect(
    browserReceipts.filter((row) => row.path === `/api${path}/file`),
  ).toHaveLength(2)
  await test.info().attach("owned-rewrite-receipts", {
    contentType: "application/json",
    body: JSON.stringify(
      {
        browserReceipts,
        receipts,
        fileHash: hash,
        reviews: after.reviews,
        audits: after.audits,
      },
      null,
      2,
    ),
  })
})
