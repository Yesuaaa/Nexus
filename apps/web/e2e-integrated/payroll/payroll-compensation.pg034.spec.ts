import { expect, test } from "@playwright/test"

type Session = { token: string; refreshToken: string }
type Version = {
  id: string
  employeeId: string
  createdById: string
  effectiveFrom: string
  effectiveTo: string | null
  baseRate: string
  updatedAt: string
  components: {
    id: string
    type: string
    calculationType: string
    amount: string
  }[]
}
type Audit = {
  subjectId: string
  actorAccountId: string
  actorRoleAtTime: string
  action: string
  changes: unknown
}
type Snapshot = {
  admin: string
  reader: string
  employee: { id: string; employeeId: string; fullName: string }
  sibling: string
  initial: string
  receipts: {
    method: string
    path: string
    actor: string | null
    status: number
    day: string | null
  }[]
  state: {
    versions: Version[]
    audit: Audit[]
    employees: unknown
    departments: unknown
    runs: unknown
    calculations: unknown
    items: unknown
    itemComponents: unknown
    payslips: unknown
    batches: unknown
    transfers: unknown
  }
}

test("PG-034-F008-A003-T024 real Next rewrite and compensation version custody", async ({
  page,
  request,
  baseURL,
}, info) => {
  const fixture = "http://127.0.0.1:5344/__pg034"
  const key = process.env.PG034_BROWSER_KEY ?? ""
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const inspection = { headers: { "x-pg034-key": key } }
  const snap = async () =>
    (await (await request.get(fixture, inspection)).json()) as Snapshot
  const session = async (role: "admin" | "reader") =>
    (await (
      await request.get(fixture + "/session/" + role, inspection)
    ).json()) as Session
  const before = await snap()
  const api = "/api/payroll/compensation"
  const target = api + "/" + before.employee.id
  const day = "2099-02-01"
  const body = {
    payType: "MONTHLY",
    baseRate: "42500.10",
    currency: "PHP",
    effectiveFrom: day,
    changeReason: "Synthetic rewrite revision",
    components: [],
  }
  const denied = await request.post(target + "/versions", {
    headers: { authorization: "Bearer " + (await session("reader")).token },
    data: body,
  })
  const deniedState = await snap()
  expect.soft(denied.status()).toBe(403)
  expect
    .soft(await denied.json())
    .toEqual({ error: "Insufficient permissions" })
  expect.soft(deniedState.state).toEqual(before.state)
  await page.addInitScript(
    (session: Session) => {
      sessionStorage.setItem("nexus.auth.token", session.token)
      sessionStorage.setItem("nexus.auth.refreshToken", session.refreshToken)
    },
    await session("admin"),
  )
  const seen: string[] = []
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (
      url.origin === baseURL &&
      (url.pathname === "/api/departments" || url.pathname.startsWith(api))
    )
      seen.push(response.request().method() + " " + url.pathname)
  })
  await page.goto("/module/payroll/compensation")
  await page
    .getByRole("button", {
      name: "View compensation for " + before.employee.fullName,
      exact: true,
    })
    .click()
  const panel = page.getByRole("dialog").first()
  await expect(
    panel.getByRole("heading", { name: before.employee.fullName, exact: true }),
  ).toBeVisible()
  await expect(panel.getByText("₱72,500.10", { exact: true })).toBeVisible()
  await panel.getByRole("tab", { name: "Revisions" }).click()
  await panel
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  await panel.getByLabel("Base rate (PHP)").fill("42500.10")
  await panel.getByLabel("Effective from").fill(day)
  await panel.getByLabel("Reason for change").fill(body.changeReason)
  const copied = panel.getByRole("button", {
    name: "Remove Transport",
    exact: true,
  })
  await copied.click()
  await panel.getByRole("button", { name: "Review revision" }).click()
  const result = page.waitForResponse(
    (response) =>
      response.url() === baseURL + target + "/versions" &&
      response.request().method() === "POST",
  )
  await page
    .getByRole("dialog", { name: "Create this compensation revision?" })
    .getByRole("button", { name: "Create revision", exact: true })
    .click()
  const response = await result
  const after = await snap()
  const accepted = (await response.json()) as {
    compensation: {
      id: string
      baseRate: string
      effectiveFrom: string
      components: unknown[]
    }
  }
  expect.soft(response.status()).toBe(201)
  expect.soft(response.request().postDataJSON()).toEqual(body)
  expect
    .soft(accepted.compensation)
    .toMatchObject({ baseRate: "42500.10", effectiveFrom: day, components: [] })
  for (const path of ["/api/departments", api, target, target + "/history"]) {
    expect.soft(seen).toContain("GET " + path)
    expect.soft(after.receipts).toContainEqual({
      path,
      method: "GET",
      actor: before.admin,
      status: 200,
      day: null,
    })
  }
  expect.soft(after.receipts).toContainEqual({
    path: target + "/versions",
    method: "POST",
    actor: before.reader,
    status: 403,
    day,
  })
  expect.soft(after.receipts).toContainEqual({
    path: target + "/versions",
    method: "POST",
    actor: before.admin,
    status: 201,
    day,
  })
  for (const boundary of [
    "employees",
    "departments",
    "runs",
    "calculations",
    "items",
    "itemComponents",
    "payslips",
    "batches",
    "transfers",
  ] as const)
    expect.soft(after.state[boundary]).toEqual(before.state[boundary])
  const created = after.state.versions.find(
    ({ id }) => id === accepted.compensation.id,
  )
  const oldBefore = before.state.versions.find(
    ({ id }) => id === before.initial,
  )!
  const oldAfter = after.state.versions.find(({ id }) => id === before.initial)!
  expect.soft(oldAfter.effectiveTo).toBe("2099-01-31T00:00:00.000Z")
  expect
    .soft({
      ...oldAfter,
      effectiveTo: oldBefore.effectiveTo,
      updatedAt: oldBefore.updatedAt,
    })
    .toEqual(oldBefore)
  expect.soft(created).toMatchObject({
    employeeId: before.employee.id,
    createdById: before.admin,
    baseRate: "42500.1",
    effectiveFrom: day + "T00:00:00.000Z",
    effectiveTo: null,
    components: [],
  })
  expect
    .soft(
      after.state.versions.filter(
        ({ employeeId }) => employeeId === before.sibling,
      ),
    )
    .toEqual(
      before.state.versions.filter(
        ({ employeeId }) => employeeId === before.sibling,
      ),
    )
  expect.soft(after.state.audit).toEqual([
    expect.objectContaining({
      subjectId: before.employee.id,
      actorAccountId: before.admin,
      actorRoleAtTime: "ADMIN",
      action: "VERSION_CREATED",
      changes: {
        previousVersionId: before.initial,
        versionId: created?.id,
        reason: body.changeReason,
      },
    }),
  ])
  await info.attach("PG-034 Express receipts", {
    body: JSON.stringify(after.receipts),
    contentType: "application/json",
  })
  await expect(
    page.getByText("Compensation revision created", { exact: true }),
  ).toBeVisible()
  await panel.getByRole("tab", { name: "Revisions" }).click()
  await expect(
    panel.getByText(body.changeReason, { exact: true }),
  ).toBeVisible()
  await expect(panel.getByText(/42,500\.10/)).toBeVisible()
})
