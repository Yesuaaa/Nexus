import { expect, type Page } from "@playwright/test"

export const logRoute = "/module/attendance-monitoring/logs"
export const logApi = "/api/workforce-compliance-logs"
export const cutoff = "2026-11-14T08:00:00.000Z"
export const windowA = "b4229f05-0c48-4bb2-a330-3177e9dd1fde"
export const windowB = "105ca468-21eb-4130-8731-2011c738214a"
export const row = (message: string, name = "Workforce fixture") => ({
  id: message,
  message,
  source: "time-logs",
  event: "CREATED",
  action: "Created",
  outcome: "SUCCESS",
  actor: { id: null, name, role: null, attribution: "UNKNOWN" },
  createdAt: cutoff,
  target: { id: "fixture", label: null, type: "Attendance session" },
  changes: [],
  effects: [],
})
export const result = (
  messages: string[],
  snapshot = windowA,
  page = 1,
  total = messages.length,
) => ({
  events: messages.map((message) => row(message)),
  asOf: cutoff,
  snapshot,
  page,
  pageSize: 25,
  total,
  retentionDays: null,
})
export const logHeading = (page: Page) =>
  page.getByRole("heading", { name: "Workforce Logs", exact: true })
export const exact = (page: Page, message: string) =>
  page.getByText(message, { exact: true })
export const detail = (page: Page, message: string) =>
  page.getByRole("button", { name: "View log: " + message, exact: true })
export function watchLogs(page: Page) {
  const reads: URLSearchParams[] = []
  const writes: string[] = []
  page.on("request", (request) => {
    const url = new URL(request.url())
    if (url.pathname !== logApi) return
    if (request.method() === "GET") reads.push(url.searchParams)
    else writes.push(request.method())
  })
  return { reads, writes }
}
export function barrier() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { release, promise }
}
export async function chooseFilter(page: Page, name: string, option: string) {
  await page.getByLabel(name).click()
  await page.getByRole("option", { name: option, exact: true }).click()
  await expect(
    page.getByRole("combobox", { name: `${name}: ${option}`, exact: true }),
  ).toBeVisible()
}
export async function expectFresh(
  reads: URLSearchParams[],
  expected: Record<string, string> = {},
) {
  await expect
    .poll(() => Object.fromEntries(reads.at(-1) ?? []))
    .toEqual({ ...expected, page: "1" })
}
