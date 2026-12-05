import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, test } from "@playwright/test"

test("PG-053-T025 genuine rewrite with durable receipts and persisted rename", async ({
  page,
  request,
}, info) => {
  const api = "http://127.0.0.1:31789"
  const headers = { "x-pg053-key": process.env.PG053_BROWSER_KEY ?? "" }
  const actor = async (lane: string) => {
    const response = await request.get(api + "/__pg053/session/" + lane, {
      headers,
    })
    expect(response.status()).toBe(200)
    return (await response.json()) as {
      id: string
      token: string
      refreshToken: string
    }
  }
  const state = async () => {
    const response = await request.get(api + "/__pg053/state", { headers })
    expect(response.status()).toBe(200)
    return (await response.json()) as {
      receipts: {
        path: string
        actor: string
        method: string
        status: number
        correlationId: string
      }[]
      groups: { id: string; name: string }[]
      audits: { event: string; actorId: string; projectId: string }[]
      projects: { id: string; updatedAt: string }[]
      staff: unknown[]
    }
  }
  const head = await actor("headA")
  const before = await state()
  await page.addInitScript(({ token, refreshToken }) => {
    if (location.origin === "http://127.0.0.1:31788") {
      sessionStorage.setItem("nexus.auth.token", token)
      sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
    }
  }, head)
  const browser: {
    path: string
    method: string
    status: number
    correlationId: string | undefined
  }[] = []
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (
      url.origin === "http://127.0.0.1:31788" &&
      url.pathname.startsWith("/api/project-workspace")
    ) {
      browser.push({
        path: url.pathname,
        method: response.request().method(),
        status: response.status(),
        correlationId: response.headers()["x-correlation-id"],
      })
    }
  })
  const directoryResponse = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return (
      url.origin === "http://127.0.0.1:31788" &&
      url.pathname === "/api/project-workspace/directory" &&
      response.request().method() === "GET"
    )
  })
  await page.goto("/project-workspace")
  const directory = await directoryResponse
  expect(directory.status()).toBe(200)
  const directoryProjection: unknown = await directory.json()
  const expectedRow = (
    projectId: string,
    id: string,
    kind: "group" | "ungrouped-project",
    name: string,
    status: string,
  ) => {
    const project = before.projects.find((row) => row.id === projectId)
    if (!project) throw new Error("Missing synthetic project readback")
    return {
      rowId: kind + ":" + id,
      id,
      kind,
      name,
      clientName: "pg053-client",
      departmentNames: ["pg053 Department A"],
      statuses: [status],
      projectCount: 1,
      canManage: true,
      canRename: kind === "group",
      updatedAt: project.updatedAt,
      progress: null,
    }
  }
  expect(directoryProjection).toEqual({
    rows: [
      expectedRow(
        "pg053-project-a-unassigned",
        "pg053-project-a-unassigned",
        "ungrouped-project",
        "pg053-project-a-unassigned workspace",
        "PLANNED",
      ),
      expectedRow(
        "pg053-project-a-assigned",
        "pg053-rewrite-group",
        "group",
        "PG-053 original group",
        "IN_PROGRESS",
      ),
    ],
    page: 1,
    pageSize: 10,
    total: 2,
    totalPages: 1,
    hasWorkspaces: true,
  })
  await expect(
    page.getByRole("link", { name: "PG-053 original group", exact: true }),
  ).toHaveAttribute("href", "/project-workspace/group%3Apg053-rewrite-group")
  const uri = "/api/project-workspace/group:pg053-rewrite-group"
  const staff = await actor("staffA")
  const denied = await request.patch(api + uri, {
    headers: { Authorization: "Bearer " + staff.token },
    data: { name: "Denied synthetic rename" },
  })
  expect(denied.status()).toBeGreaterThanOrEqual(400)
  expect((await state()).groups).toEqual(before.groups)
  const mutation = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      decodeURIComponent(new URL(response.url()).pathname) === uri,
  )
  await page
    .getByRole("button", {
      name: "More actions for PG-053 original group",
      exact: true,
    })
    .click()
  await page
    .getByRole("menuitem", { name: "Edit project", exact: true })
    .click()
  const dialog = page.getByRole("dialog")
  await dialog
    .getByLabel("Project name", { exact: true })
    .fill("PG-053 renamed group")
  await dialog.getByRole("button", { name: "Save name", exact: true }).click()
  expect((await mutation).status()).toBe(200)
  await expect(
    page.getByRole("link", { name: "PG-053 renamed group", exact: true }),
  ).toBeVisible()
  const after = await state()
  const deniedActors = []
  for (const lane of ["headB", "admin"] as const) {
    const deniedActor = await actor(lane)
    const isolated = await page
      .context()
      .browser()!
      .newContext({ baseURL: "http://127.0.0.1:31788" })
    try {
      await isolated.addInitScript(({ token, refreshToken }) => {
        if (location.origin === "http://127.0.0.1:31788") {
          sessionStorage.setItem("nexus.auth.token", token)
          sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
        }
      }, deniedActor)
      const other = await isolated.newPage()
      await other.goto("/project-workspace")
      if (lane === "admin") {
        await expect(other).toHaveURL(/\/module(?:\/|$)/)
        expect(
          (
            await request.get(api + "/api/project-workspace", {
              headers: { Authorization: "Bearer " + deniedActor.token },
            })
          ).status(),
        ).toBe(403)
      } else {
        await expect(
          other.getByRole("link", {
            name: "pg053-project-b-assigned workspace",
            exact: true,
          }),
        ).toBeVisible()
        await expect(
          other.getByRole("link", {
            name: "PG-053 renamed group",
            exact: true,
          }),
        ).toHaveCount(0)
      }
      const response = await other.evaluate(
        async ({ uri, token }) => {
          const result = await fetch(uri, {
            method: "PATCH",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ name: "Unauthorized synthetic rename" }),
          })
          return {
            path: new URL(result.url).pathname,
            status: result.status,
            correlationId: result.headers.get("x-correlation-id"),
            method: "PATCH",
          }
        },
        {
          uri: "/api/project-workspace/group%3Apg053-rewrite-group",
          token: deniedActor.token,
        },
      )
      expect(response.status).toBe(lane === "admin" ? 403 : 404)
      expect(response.correlationId).toBeTruthy()
      const observed = await state()
      expect(observed.receipts).toContainEqual({
        ...response,
        actor: deniedActor.id,
      })
      expect(observed.groups).toEqual(after.groups)
      expect(observed.projects).toEqual(after.projects)
      expect(observed.staff).toEqual(after.staff)
      expect(
        observed.audits.filter((audit) => audit.event === "WORKSPACE_RENAMED"),
      ).toEqual(
        after.audits.filter((audit) => audit.event === "WORKSPACE_RENAMED"),
      )
      deniedActors.push({
        lane,
        browser: response,
        actor: deniedActor.id,
        persisted: observed,
      })
    } finally {
      await isolated.close()
    }
  }
  expect(after.groups).toEqual([
    expect.objectContaining({
      id: "pg053-rewrite-group",
      name: "PG-053 renamed group",
    }),
  ])
  expect(after.staff).toEqual(before.staff)
  expect(after.audits).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        event: "WORKSPACE_RENAMED",
        actorId: head.id,
        projectId: "pg053-project-a-assigned",
      }),
    ]),
  )
  expect(browser.some((entry) => entry.method === "PATCH")).toBe(true)
  for (const entry of browser) {
    expect(entry.correlationId).toBeTruthy()
    expect(after.receipts).toContainEqual({ ...entry, actor: head.id })
  }
  const archive = process.env.PG053_EVIDENCE_DIR
  if (!archive || !path.isAbsolute(archive))
    throw new Error("Missing owned absolute PG-053 evidence directory")
  await mkdir(archive, { recursive: true })
  const file = path.join(
    archive,
    `rewrite-receipts-attempt-${process.env.PG053_ATTEMPT ?? "unknown"}-retry-${info.retry}.json`,
  )
  const data =
    JSON.stringify(
      {
        revision: process.env.PG053_REVISION,
        migration: process.env.PG053_MIGRATION,
        attempt: process.env.PG053_ATTEMPT,
        browser,
        directoryProjection,
        deniedActors,
        before,
        after,
      },
      null,
      2,
    ) + "\n"
  await writeFile(file, data, { flag: "wx" })
  const hash = createHash("sha256").update(data).digest("hex")
  expect(
    createHash("sha256")
      .update(await readFile(file))
      .digest("hex"),
  ).toBe(hash)
  await writeFile(file + ".sha256", hash + "\n", { flag: "wx" })
})
