import { expect, test } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  live,
  restoreSession,
} from "../regression-support"

configureRegressionTest()

test.describe("Superadmin account management", () => {
  test.skip(live, "This suite uses isolated account fixtures")

  test("Admin and Staff share a directory with sidebar links and per-page Admin access", async ({
    page,
  }) => {
    await restoreSession(page, "SUPERADMIN")
    const admin = accountFor("ADMIN", { id: "admin-employee" })
    const staff = accountFor("STAFF", { id: "staff-employee" })
    await page.route("**/api/employees?**", (route) =>
      route.fulfill({
        json: {
          employees: [admin, staff].map((account) => ({
            ...account,
            employeeId: account.id,
            accountId: account.id,
            accountRole: account.role,
            hasAccount: true,
            hasEmployeeRecord: true,
            accountIsActive: true,
            status: "ACTIVE",
            employmentType: "FULL_TIME",
          })),
          total: 2,
          page: 1,
          pageSize: 10,
        },
      }),
    )
    let access: string[] = []
    await page.route("**/api/users/" + admin.id + "/access", async (route) => {
      if (route.request().method() === "PATCH") {
        expect(route.request().postDataJSON()).toEqual({
          previousAccess: [],
          access: ["services:delete", "services:read"],
        })
        access = ["services:delete", "services:read"]
        return route.fulfill({ json: { access } })
      }
      return route.fulfill({
        json: {
          access,
          pages: [
            {
              id: "services",
              group: "Service Operations",
              label: "Service Management",
              actions: ["read", "create", "edit", "delete"],
            },
            {
              id: "inquiries",
              group: "Service Operations",
              label: "Guest Inquiries",
              actions: ["read", "edit"],
            },
          ],
          presets: [
            {
              id: "CATALOGUE",
              label: "Service publisher",
              access: ["services:create", "services:read"],
            },
          ],
          employeeId: "EXP-ADMIN-1",
        },
      })
    })

    await page.goto("/accounts")
    await expect(page).toHaveURL(/\/accounts\/employees$/)
    const sidebar = page.getByLabel("Primary navigation")
    await expect(
      sidebar.getByRole("link", { name: "Client Management", exact: true }),
    ).toHaveAttribute("href", "/accounts/clients")
    await expect(
      sidebar.getByRole("link", { name: "Employee Management", exact: true }),
    ).toHaveAttribute("href", "/accounts/employees")
    await expect(
      page.getByRole("navigation", { name: "Account Management", exact: true }),
    ).toHaveCount(0)
    await expect(
      sidebar.getByRole("link", { name: "Roles & Access", exact: true }),
    ).toHaveCount(0)
    const directory = page.getByRole("table", {
      name: "Employees",
      exact: true,
    })
    await expect(
      directory.getByText(admin.email, { exact: true }),
    ).toBeVisible()
    await expect(
      directory.getByText(staff.email, { exact: true }),
    ).toBeVisible()
    const row = directory.getByRole("row").filter({ hasText: admin.email })
    await row.getByRole("button", { name: /More actions/ }).click()
    await page.getByRole("menuitem", { name: "Access Control" }).click()
    const editor = page.getByRole("dialog", { name: "Access Control" })
    await editor.getByLabel("Preset").click()
    await page.getByRole("option", { name: "Service publisher" }).click()
    await expect(
      editor.getByRole("checkbox", { name: "Read Service Operations module" }),
    ).toHaveAttribute("aria-checked", "mixed")
    const create = editor.getByRole("switch", {
      name: "Create Service Management",
      exact: true,
    })
    await expect(create).toBeChecked()
    await create.uncheck()
    await editor
      .getByRole("switch", { name: "Delete Service Management", exact: true })
      .check()
    await expect(
      editor.getByRole("switch", {
        name: "Read Service Management",
        exact: true,
      }),
    ).toBeChecked()
    await expect(
      editor.getByRole("switch", {
        name: "Edit Service Management",
        exact: true,
      }),
    ).not.toBeChecked()
    await editor.getByRole("button", { name: "Save access" }).click()
    await expect(editor).not.toBeVisible()

    const accountManagement = sidebar.getByRole("button", {
      name: "Account Management",
      exact: true,
    })
    const clients = sidebar.getByRole("link", {
      name: "Client Management",
      exact: true,
    })
    await accountManagement.click()
    await expect(accountManagement).toHaveAttribute("aria-expanded", "false")
    await accountManagement.click()
    await expect(accountManagement).toHaveAttribute("aria-expanded", "true")
    await clients.click()
    await expect(page).toHaveURL(/\/accounts\/clients$/)
    await expect(
      page.getByRole("heading", { name: "Client Management", exact: true }),
    ).toBeVisible()
  })

  test("Client row actions open from the ellipsis menu", async ({ page }) => {
    const client = accountFor("USER", {
      id: "managed-client",
      fullName: "Managed Client",
      isActive: false,
    })
    await restoreSession(page, "SUPERADMIN", { initialUsers: [client] })
    await page.goto("/accounts/clients")
    const row = page.getByRole("row").filter({ hasText: "Managed Client" })
    const actions = row.getByRole("button", {
      name: "More actions for Managed Client",
    })
    await expect(row.getByRole("button")).toHaveCount(1)
    await actions.click()
    const menu = page.getByRole("menu", { name: "Actions for Managed Client" })
    await expect(menu.getByRole("menuitem")).toHaveText([
      "View client details",
      "Edit client",
      "Reactivate account",
      "Archive account",
    ])
    await menu.getByRole("menuitem", { name: "Edit client" }).click()
    const edit = page.getByRole("dialog", { name: "Edit Client" })
    await expect(edit.getByLabel("Full Name")).toHaveValue("Managed Client")
    await edit.getByRole("button", { name: "Close client form" }).click()
    await expect(edit).toHaveCount(0)
    await actions.click()
    await menu.getByRole("menuitem", { name: "Archive account" }).click()
    const deleteDialog = page.getByRole("dialog", {
      name: "Move account to Archive?",
    })
    await expect(deleteDialog).toContainText(client.email)
    await deleteDialog.getByRole("button", { name: "Cancel" }).click()
    await expect(actions).toBeVisible()
  })

  test("Active client accounts cannot be deleted", async ({ page }) => {
    const client = accountFor("USER", {
      id: "active-client",
      fullName: "Active Client",
      isActive: true,
    })
    await restoreSession(page, "SUPERADMIN", { initialUsers: [client] })
    await page.goto("/accounts/clients")
    await page
      .getByRole("button", { name: "More actions for Active Client" })
      .click()
    await expect(
      page.getByRole("menuitem", { name: "Archive account" }),
    ).toBeDisabled()
  })

  test("Client archive toggle lists archived accounts and restores them", async ({
    page,
  }) => {
    const archived = accountFor("USER", {
      id: "archived-client",
      fullName: "Archived Client",
      isActive: false,
    })
    let restored = false
    await restoreSession(page, "SUPERADMIN")
    await page.route("**/api/clients?**", (route) => {
      const isArchive =
        new URL(route.request().url()).searchParams.get("archived") === "true"
      const clients = isArchive !== restored ? [archived] : []
      return route.fulfill({
        json: { clients, total: clients.length, page: 1, pageSize: 10 },
      })
    })
    await page.route("**/api/clients/archived-client/restore", (route) => {
      restored = true
      return route.fulfill({ json: { user: archived } })
    })
    await page.goto("/accounts/clients")
    const toggle = page.getByRole("group", { name: "Client view" })
    await toggle.getByRole("button", { name: "Archive" }).click()
    await page
      .getByRole("button", { name: "More actions for Archived Client" })
      .click()
    await page.getByRole("menuitem", { name: "Restore account" }).click()
    const dialog = page.getByRole("dialog", { name: "Restore account?" })
    await dialog.getByRole("button", { name: "Restore account" }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText("No archived clients.")).toBeVisible()
    await toggle.getByRole("button", { name: "Clients" }).click()
    await expect(
      page.getByText("Archived Client", { exact: true }),
    ).toBeVisible()
  })

  test("An Admin cannot open the Superadmin employee subtab", async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/accounts/employees")
    await expect(page).toHaveURL(/\/module$/)
    await expect(
      page
        .getByLabel("Primary navigation")
        .getByRole("button", { name: "Account Management", exact: true }),
    ).toHaveCount(0)
  })
})
