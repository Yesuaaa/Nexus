import { expect, test } from "@playwright/test"
import type { Client } from "../../src/features/clients/api/clients-api"

test("client management deactivates, archives, restores and permanently deletes a client", async ({
  page,
}) => {
  const client: Client = {
    id: "client-lifecycle",
    fullName: "Lifecycle Client",
    email: "lifecycle@example.com",
    contactNumber: "09171234567",
    isActive: true,
    createdAt: "2026-10-01T00:00:00Z",
  }
  let archived = false
  let deleted = false
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "test-session"),
  )
  await page.route("**/api/**", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname === "/api/auth/me")
      return route.fulfill({
        json: {
          user: {
            ...client,
            id: "admin",
            role: "SUPERADMIN",
            permissions: [
              "accounts:read",
              "clients:read",
              "modules:access-all",
            ],
          },
        },
      })
    if (url.pathname === "/api/clients") {
      const clients =
        !deleted && archived === (url.searchParams.get("archived") === "true")
          ? [client]
          : []
      return route.fulfill({
        json: { clients, total: clients.length, page: 1, pageSize: 10 },
      })
    }
    const clientPath = `/api/clients/${client.id}`
    switch (`${request.method()} ${url.pathname}`) {
      case `PATCH ${clientPath}`:
        expect(request.postDataJSON()).toEqual({
          fullName: client.fullName,
          email: client.email,
          contactNumber: client.contactNumber,
        })
        return route.fulfill({ json: { client } })
      case `POST /api/users/${client.id}/password`:
        expect(request.postDataJSON()).toEqual({
          newPassword: "Reset client password1!",
        })
        break
      case `PATCH ${clientPath}/status`:
        expect(request.postDataJSON()).toEqual({ isActive: false })
        client.isActive = false
        break
      case `DELETE ${clientPath}`:
        expect(client.isActive).toBe(false)
        archived = true
        break
      case `POST ${clientPath}/restore`:
        archived = false
        break
      case `DELETE ${clientPath}/permanent`:
        expect(archived).toBe(true)
        deleted = true
        break
      default:
        return route.fulfill({ status: 404, json: { error: "Not found" } })
    }
    return route.fulfill({ status: 204 })
  })

  await page.goto("/accounts/clients")
  const row = page.getByRole("row").filter({ hasText: client.fullName! })
  const menu = page.getByRole("menu", { name: "Actions for Lifecycle Client" })
  const toggle = page.getByRole("group", { name: "Client view" })
  async function confirm(action: string, button = action) {
    await row
      .getByRole("button", { name: "More actions for Lifecycle Client" })
      .click()
    await menu.getByRole("menuitem", { name: action, exact: true }).click()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: button, exact: true })
      .click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
  }

  await expect(row.getByText("Active", { exact: true })).toBeVisible()
  await row
    .getByRole("button", { name: "More actions for Lifecycle Client" })
    .click()
  await menu.getByRole("menuitem", { name: "Edit client" }).click()
  const editor = page.getByRole("dialog", { name: "Edit Client" })
  await expect(editor.getByRole("combobox")).toHaveCount(0)
  await editor.getByRole("button", { name: "Change password" }).click()
  const passwordDialog = page.getByRole("dialog")
  await expect(
    passwordDialog.getByRole("heading", { name: "Change account password" }),
  ).toBeVisible()
  await passwordDialog
    .locator("#change-newPassword")
    .fill("Reset client password1!")
  await passwordDialog
    .locator("#change-confirmation")
    .fill("Reset client password1!")
  await passwordDialog
    .getByRole("button", { name: "Change password", exact: true })
    .click()
  await expect(
    passwordDialog.getByRole("heading", { name: "Edit Client" }),
  ).toBeVisible()
  await editor.getByRole("button", { name: "Save Changes" }).click()
  await expect(editor).toHaveCount(0)
  await confirm("Deactivate account")
  await expect(row.getByText("Inactive", { exact: true })).toBeVisible()
  await confirm("Archive account", "Move to Archive")
  await expect(row).toHaveCount(0)
  await toggle.getByRole("button", { name: "Archive" }).click()
  await expect(row.getByText("Archived", { exact: true })).toBeVisible()
  await confirm("Restore account")
  await expect(row).toHaveCount(0)
  await toggle.getByRole("button", { name: "Clients" }).click()
  await expect(row.getByText("Inactive", { exact: true })).toBeVisible()
  await confirm("Archive account", "Move to Archive")
  await toggle.getByRole("button", { name: "Archive" }).click()
  await confirm("Delete permanently", "Delete Permanently")
  await expect(row).toHaveCount(0)
})

for (const width of [1440, 390]) {
  test(`client creation validates, retries conflicts and opens read-only details at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    let clients: Client[] = []
    let rejectSave = true
    await page.addInitScript(() =>
      sessionStorage.setItem("nexus.auth.token", "test-session"),
    )
    await page.route("**/api/**", async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === "/api/auth/me")
        return route.fulfill({
          json: {
            user: {
              id: "admin",
              fullName: "Admin",
              email: "admin@example.com",
              role: "ADMIN",
              isActive: true,
              permissions: ["clients:read", "clients:create", "dashboard:read"],
              createdAt: "2026-10-01T00:00:00Z",
            },
          },
        })
      if (path === "/api/clients" && request.method() === "GET")
        return route.fulfill({
          json: { clients, total: clients.length, page: 1, pageSize: 10 },
        })
      if (path === "/api/clients" && request.method() === "POST") {
        if (rejectSave) {
          rejectSave = false
          return route.fulfill({
            status: 409,
            json: { error: "An account with this email already exists." },
          })
        }
        const input = request.postDataJSON()
        const client = {
          id: "client-new",
          fullName: input.fullName,
          email: input.email,
          contactNumber: input.contactNumber,
          isActive: input.isActive,
          createdAt: "2026-10-30T00:00:00Z",
        }
        clients = [client]
        return route.fulfill({ status: 201, json: { client } })
      }
      if (path === "/api/clients/client-new" && request.method() === "GET")
        return route.fulfill({
          json: { client: clients[0], serviceRequestCount: 0, projectCount: 0 },
        })
      expect(["PATCH", "DELETE"]).not.toContain(request.method())
      return route.fulfill({ status: 404, json: { error: "Not found" } })
    })
    await page.goto("/clients")
    await page
      .getByRole("button", { name: "Create Client", exact: true })
      .click()
    let dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: "Create Client" }).click()
    await expect(dialog.getByLabel("Full Name")).toBeFocused()
    await expect(dialog.locator("[data-field-error]")).toHaveCount(4)
    expect(rejectSave).toBe(true)
    await dialog.getByLabel("Full Name").fill("Test Client")
    await dialog.getByLabel("Email Address").fill("invalid-email")
    await dialog.getByLabel("Contact Number").fill("09171234567")
    await dialog
      .getByLabel("Initial Password")
      .fill("Initial client password1!")
    await dialog.getByRole("button", { name: "Create Client" }).click()
    await expect(dialog.getByLabel("Email Address")).toBeFocused()
    await expect(
      dialog.getByLabel("Email Address"),
    ).toHaveAccessibleDescription("invalid email address")
    await expect(dialog.locator("[data-field-error]")).toHaveCount(1)
    expect(rejectSave).toBe(true)
    await page.screenshot({
      path: `test-results/client-validation-${width}.png`,
    })
    await dialog.getByLabel("Email Address").fill("test@example.com")
    await expect(dialog.locator("[data-field-error]")).toHaveCount(0)
    await dialog.getByRole("button", { name: "Create Client" }).click()
    await expect(dialog.getByRole("alert")).toContainText("already exists")
    await expect(dialog.getByLabel("Full Name")).toHaveValue("Test Client")
    await dialog.getByLabel("Email Address").fill("new@example.com")
    await dialog.getByRole("button", { name: "Create Client" }).click()
    await expect(dialog).toHaveCount(0)
    const view = page.getByRole("button", {
      name: "More actions for Test Client",
      exact: true,
    })
    await view.click()
    const menu = page.getByRole("menu", { name: "Actions for Test Client" })
    await expect(menu.getByRole("menuitem")).toHaveText(["View client details"])
    await menu.getByRole("menuitem", { name: "View client details" }).click()
    dialog = page.getByRole("dialog")
    await expect(
      dialog.getByText("new@example.com", { exact: true }),
    ).toBeVisible()
    await expect(dialog.getByText("09171234567", { exact: true })).toBeVisible()
    await expect(dialog.getByLabel("Initial Password")).toHaveCount(0)
    await dialog.getByRole("button", { name: "Close client details" }).click()
    await expect(dialog).toHaveCount(0)
    await expect(view).toBeFocused()
    expect(clients).toHaveLength(1)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })
}
