import { expect, type Locator, type Page } from "@playwright/test"
import { restoreSession, type MockApiOptions } from "../regression-support"

async function tabTo(page: Page, locator: Locator) {
  for (let index = 0; index < 80; index += 1) {
    if (await locator.evaluate((node) => node === document.activeElement)) break
    await page.keyboard.press("Tab")
  }
  await expect(locator).toBeFocused()
  await expect(locator).toBeVisible()
  await expect(locator).toBeEnabled()
  const actionable = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    const x = (Math.max(rect.left, 0) + Math.min(rect.right, innerWidth)) / 2
    const y = (Math.max(rect.top, 0) + Math.min(rect.bottom, innerHeight)) / 2
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      element.contains(document.elementFromPoint(x, y))
    )
  })
  expect(actionable).toBe(true)
}

export async function verifyPg060Management(
  page: Page,
  fixture: MockApiOptions,
) {
  const failures: unknown[] = []
  for (const [variant, width] of [
    ["V140", 390],
    ["V141", 767],
    ["V142", 768],
    ["V143", 1440],
  ] as const) {
    for (const lane of [
      "filter",
      "activation",
      "deletion",
      "read-only",
    ] as const) {
      const fresh = await page.context().newPage()
      try {
        await fresh.setViewportSize({ width, height: 900 })
        await fresh.addInitScript(() =>
          sessionStorage.setItem("nexus.layout.sidebar-collapsed", "false"),
        )
        await restoreSession(fresh, "ADMIN", {
          ...fixture,
          initialServices: structuredClone(fixture.initialServices),
          initialDepartments: structuredClone(fixture.initialDepartments),
          ...(lane === "read-only"
            ? {
                account: {
                  permissions: [
                    "services:read",
                    "departments:read",
                    "profile:read",
                  ],
                  adminPageAccess: ["services:read"],
                },
              }
            : {}),
        })
        const writes: { method: string; pathname: string; body: unknown }[] = []
        fresh.on("request", (request) => {
          const pathname = new URL(request.url()).pathname
          if (
            pathname.startsWith("/api/services/") &&
            ["PATCH", "DELETE"].includes(request.method())
          ) {
            writes.push({
              method: request.method(),
              pathname,
              body: request.postDataJSON(),
            })
          }
        })
        await fresh.goto("/services")
        const main = fresh.getByRole("main", {
          name: "Service management",
          exact: true,
        })
        const region = main.getByRole("region", {
          name: "Services",
          exact: true,
        })
        const table = region.getByRole("table", {
          name: "Services",
          exact: true,
        })
        const row = table.getByRole("row").filter({
          has: fresh.getByRole("rowheader", {
            name: "Design Inactive",
            exact: true,
          }),
        })
        const trigger = row.getByRole("button", {
          name: "More actions for Design Inactive",
          exact: true,
        })
        const menu = fresh.getByRole("menu", {
          name: "Actions for Design Inactive",
          exact: true,
        })
        await expect(row).toBeVisible()
        if (lane === "filter") {
          const geometry = await table.evaluate((element) => {
            const main = element.closest("main")
            if (!main) throw new Error("Missing service management main")
            const style = getComputedStyle(main)
            const inset = [
              "paddingLeft",
              "paddingRight",
              "borderLeftWidth",
              "borderRightWidth",
            ] as const
            return {
              actual: element.getBoundingClientRect().width,
              height: element.getBoundingClientRect().height,
              expected:
                main.getBoundingClientRect().width -
                inset.reduce((sum, key) => sum + parseFloat(style[key]), 0),
              content: element.clientWidth,
            }
          })
          expect(
            Math.abs(geometry.actual - geometry.expected),
          ).toBeLessThanOrEqual(1)
          expect(geometry.height).toBeGreaterThan(0)
          expect(geometry.content < 920).toBe(width !== 1440)
          await tabTo(
            fresh,
            region.getByRole("searchbox", { name: "Search services" }),
          )
          await fresh.keyboard.type("Design")
          const department = region.getByRole("combobox", {
            name: "Filter by department",
          })
          const status = region.getByRole("combobox", {
            name: "Filter by status",
          })
          const departmentBounds = await department.boundingBox()
          const statusBounds = await status.boundingBox()
          expect(departmentBounds?.height).toBe(width === 390 ? 44 : 34)
          expect(statusBounds?.height).toBe(width === 390 ? 44 : 34)
          if (width === 390) {
            expect(departmentBounds?.y).toBe(statusBounds?.y)
            expect(departmentBounds?.width).toBe(statusBounds?.width)
          }
          console.log(
            JSON.stringify({
              case: "T026",
              variant,
              viewport: { width, height: 900 },
              table: geometry,
              departmentBounds,
              statusBounds,
            }),
          )
          await tabTo(fresh, department)
          await fresh.keyboard.press("Enter")
          await expect(
            fresh.getByRole("option", { name: "Design", exact: true }),
          ).toBeVisible()
          await fresh.keyboard.press("Home")
          await expect(
            fresh.getByRole("option", { name: "All Departments", exact: true }),
          ).toBeFocused()
          await fresh.keyboard.press("ArrowDown")
          await expect(
            fresh.getByRole("option", { name: "Design", exact: true }),
          ).toBeFocused()
          await fresh.keyboard.press("Enter")
          await expect(department).toBeFocused()
          await tabTo(fresh, status)
          await fresh.keyboard.press("Enter")
          await expect(
            fresh.getByRole("option", { name: "Inactive", exact: true }),
          ).toBeVisible()
          await fresh.keyboard.press("End")
          await expect(
            fresh.getByRole("option", { name: "Inactive", exact: true }),
          ).toBeFocused()
          await fresh.keyboard.press("Enter")
          await expect(status).toBeFocused()
          await expect(table.getByRole("rowheader")).toHaveText([
            "Design Inactive",
          ])
          await fresh.keyboard.press("Enter")
          await expect(
            fresh.getByRole("option", { name: "Inactive", exact: true }),
          ).toBeVisible()
          await fresh.keyboard.press("Escape")
          await expect(fresh.getByRole("listbox")).toBeHidden()
          await expect(status).toBeFocused()
        }
        await tabTo(fresh, trigger)
        const open = async () => {
          await fresh.keyboard.press(
            lane === "activation" || lane === "deletion"
              ? "ArrowDown"
              : "Enter",
          )
          await expect(menu).toBeVisible()
          const bounds = await menu.boundingBox()
          expect(bounds && bounds.width > 0 && bounds.height > 0).toBe(true)
          await expect
            .poll(() =>
              menu.evaluate((element) =>
                element.contains(document.activeElement),
              ),
            )
            .toBe(true)
        }
        await open()
        if (lane === "filter" || lane === "read-only") {
          await expect(menu.getByRole("menuitem")).toHaveText(
            lane === "read-only"
              ? ["View service"]
              : ["View service", "Edit", "Activate service", "Delete service"],
          )
          if (lane === "read-only") {
            await expect(
              main.getByRole("button", { name: "Create Service", exact: true }),
            ).toHaveCount(0)
          }
          await fresh.keyboard.press("Escape")
          await expect(menu).toBeHidden()
          await expect(trigger).toBeFocused()
          expect(writes).toEqual([])
          if (lane === "read-only") {
            const activeTrigger = table.getByRole("button", {
              name: "More actions for Design Active",
              exact: true,
            })
            await tabTo(fresh, activeTrigger)
            await fresh.keyboard.press("Enter")
            const activeMenu = fresh.getByRole("menu", {
              name: "Actions for Design Active",
              exact: true,
            })
            await expect(activeMenu).toBeVisible()
            await expect(activeMenu.getByRole("menuitem")).toHaveText([
              "View service",
            ])
            await fresh.keyboard.press("Escape")
            await expect(activeMenu).toBeHidden()
            await expect(activeTrigger).toBeFocused()
          }
          console.log(`PG-060 T026/${variant}/${lane}: verified`)
          continue
        }
        const deleting = lane === "deletion"
        const action = deleting ? "Delete service" : "Activate service"
        const dialog = fresh.getByRole("dialog", {
          name: deleting ? "Delete service?" : "Activate Service?",
          exact: true,
        })
        const cancel = dialog.getByRole("button", {
          name: "Cancel",
          exact: true,
        })
        const select = async () => {
          await fresh.keyboard.press(deleting ? "End" : "Home")
          if (!deleting) {
            await expect(
              menu.getByRole("menuitem", { name: "View service", exact: true }),
            ).toBeFocused()
            await fresh.keyboard.press("ArrowDown")
            await expect(
              menu.getByRole("menuitem", { name: "Edit", exact: true }),
            ).toBeFocused()
            await fresh.keyboard.press("ArrowDown")
          }
          await expect(
            menu.getByRole("menuitem", { name: action, exact: true }),
          ).toBeFocused()
          await fresh.keyboard.press("Enter")
          await expect(dialog).toBeVisible()
          await expect(menu).toBeHidden()
          await expect(cancel).toBeFocused()
        }
        await select()
        await fresh.keyboard.press(deleting ? "Enter" : "Escape")
        await expect(dialog).toBeHidden()
        await expect(trigger).toBeFocused()
        expect(writes).toEqual([])
        await open()
        await select()
        await fresh.keyboard.press("Tab")
        await expect(
          dialog.getByRole("button", {
            name: deleting ? "Delete service" : "Activate Service",
            exact: true,
          }),
        ).toBeFocused()
        await fresh.keyboard.press("Enter")
        await expect(dialog).toBeHidden()
        expect(writes).toEqual(
          deleting
            ? [
                {
                  method: "DELETE",
                  pathname: "/api/services/design-inactive",
                  body: null,
                },
              ]
            : [
                {
                  method: "PATCH",
                  pathname: "/api/services/design-inactive/status",
                  body: { isActive: true },
                },
              ],
        )
        await expect(
          fresh.getByText(deleting ? "Service deleted" : "Service activated", {
            exact: true,
          }),
        ).toBeVisible()
        if (deleting) {
          await expect(row).toHaveCount(0)
          await expect(table.getByRole("rowheader")).toHaveText([
            "Operations Inactive",
            "Design Active",
          ])
          console.log(
            JSON.stringify({
              variant,
              lane,
              resultingFocus: await fresh.evaluate(() =>
                document.activeElement?.outerHTML.slice(0, 180),
              ),
            }),
          )
          await tabTo(
            fresh,
            region.getByRole("searchbox", { name: "Search services" }),
          )
        } else {
          await expect(row.getByText("Active", { exact: true })).toBeVisible()
          await expect(trigger).toBeFocused()
        }
        console.log(`PG-060 T026/${variant}/${lane}: verified`)
      } catch (error) {
        console.error(`PG-060 T026/${variant}/${lane}`, error)
        failures.push(
          new Error(`PG-060 T026/${variant}/${lane}`, { cause: error }),
        )
      } finally {
        await fresh.close()
      }
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "PG-060 management iterations")
}
