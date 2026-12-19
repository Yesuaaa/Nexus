import { expect, test } from "@playwright/test"
import { restoreSession } from "./regression-support"

for (const theme of ["light", "dark"] as const) {
  test(`reconciliation workspaces preserve the selected run (${theme})`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.addInitScript(
      (value) =>
        document.documentElement.classList.toggle("dark", value === "dark"),
      theme,
    )
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "run-a",
              reference: "PR-TEST-01",
              status: "APPROVED",
              period: { cutoffLabel: "December" },
              latestCalculation: { revision: 2 },
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      }),
    )
    const amounts = {
      approved: "100.00",
      allocated: "100.00",
      realPaid: "100.00",
      simulatedConfirmed: "0.00",
      providerConfirmed: "100.00",
      pending: "0.00",
      failed: "0.00",
      unresolved: "0.00",
      uncertain: "0.00",
      reversed: "0.00",
    }
    await page.route("**/api/payroll/runs/run-a/reconciliation?**", (route) =>
      route.fulfill({
        json: {
          period: "December",
          revision: 2,
          status: "MATCHED",
          approval: { id: "approval" },
          batch: { id: "batch", status: "PAID" },
          amounts,
          preview: {
            totalEmployees: 27,
            attentionEmployees: 1,
            currentExceptions: 1,
            employees: [],
            exceptions: [],
          },
          employees: {
            rows: [
              {
                payrollItemId: "item",
                employeeName: "Synthetic Person",
                employeeNumber: "EMP-1",
                status: "MATCHED",
                amounts,
                payoutId: "payout",
                attempt: {
                  id: "attempt",
                  source: "XENDIT_TEST",
                  outcome: "SUCCEEDED",
                  providerStatus: "SUCCEEDED",
                  providerId: "provider-1",
                  createdAt: "2026-12-01T00:00:00Z",
                },
                discrepancies: [],
              },
            ],
            total: 1,
            page: 1,
            pageSize: 10,
          },
          exceptions: { rows: [], total: 0, page: 1, pageSize: 10 },
        },
      }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/employees/item/history",
      (route) =>
        route.fulfill({
          json: {
            payout: {
              id: "payout",
              attempt: null,
              xenditPayout: {
                providerId: "provider-1",
                status: "SUCCEEDED",
                attempts: [
                  {
                    id: "attempt",
                    providerId: "provider-1",
                    status: "SUCCEEDED",
                    amount: "100.00",
                    currency: "PHP",
                    failureCode: null,
                    createdAt: "2026-12-01T00:00:00Z",
                    providerUpdatedAt: "2026-12-01T01:00:00Z",
                    events: [
                      {
                        id: "event",
                        event: "payout.succeeded",
                        providerUpdatedAt: "2026-12-01T01:00:00Z",
                        observedAt: "2026-12-01T01:01:00Z",
                      },
                    ],
                  },
                ],
              },
            },
          },
        }),
    )
    await page.route("**/api/payroll/runs/run-a", (route) =>
      route.fulfill({
        json: {
          id: "run-a",
          reference: "PR-TEST-01",
          status: "APPROVED",
          period: {
            cutoffLabel: "December",
            startDate: "2026-12-01",
            endDate: "2026-12-31",
            frequency: "MONTHLY",
          },
          latestCalculation: { id: "revision", revision: 2 },
          obligationBalances: [
            {
              itemId: "item",
              approved: "100.00",
              paid: "20.00",
              outstanding: "80.00",
            },
          ],
        },
      }),
    )
    await page.route("**/api/payroll/runs/run-a/items/item", (route) =>
      route.fulfill({
        json: {
          id: "item",
          employeeId: "employee",
          employeeName: "Synthetic Person",
          compensationSnapshot: [],
          components: [],
        },
      }),
    )
    let settlementBody: { itemId: string; confirmedLive: boolean } | undefined
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/verified-settlements",
      (route) => {
        if (route.request().method() === "POST") {
          settlementBody = route.request().postDataJSON()
          return route.fulfill({ json: { id: "synthetic-payment" } })
        }
        return route.fulfill({
          json: {
            rows: [
              {
                id: "payment",
                itemId: "item",
                amount: "20.00",
                paymentDate: "2026-12-02",
                reference: "TEST-REFERENCE",
                evidence: "Reviewed transfer",
                reversesId: null,
              },
              {
                id: "reversal",
                itemId: "item",
                amount: "20.00",
                paymentDate: "2026-12-03",
                reference: "TEST-REVERSAL",
                evidence: "Reviewed reversal",
                reversesId: "payment",
              },
            ],
          },
        })
      },
    )
    await page.goto("/module/payroll/reconciliation?run=run-a&revision=2")
    await expect(page).toHaveURL(/reconciliation\/employees\?run=run-a/)
    await expect(
      page.getByRole("heading", { name: "Employees", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Employee records", exact: true }),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "About outstanding balances" })
      .focus()
    await expect(
      page.getByRole("tooltip").filter({
        hasText: "Outstanding is approved net pay less verified settlements",
      }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Reconciliation Overview" }),
    ).toHaveAttribute(
      "href",
      "/module/payroll/reconciliation/overview?run=run-a&revision=2",
    )
    await page.getByRole("button", { name: "Payroll tools" }).click()
    for (const action of [
      "Transition review",
      "Deduction collections",
      "Payroll remittances",
      "View payroll run",
    ])
      await expect(page.getByRole("menuitem", { name: action })).toBeVisible()
    await page.getByRole("menuitem", { name: "Payroll remittances" }).click()
    await expect(
      page.getByRole("dialog", { name: "Payroll remittances" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Close panel" }).click()
    await expect(page.getByLabel("Search approved periods")).toHaveCount(0)
    await page.getByRole("button", { name: "Approved payroll run" }).click()
    const periodSearch = page.waitForRequest(
      (request) =>
        request.url().includes("/api/payroll/runs?") &&
        new URL(request.url()).searchParams.get("search") === "December",
    )
    await page.getByLabel("Search approved payroll runs").fill("December")
    await periodSearch
    const referenceSearch = page.waitForRequest(
      (request) =>
        request.url().includes("/api/payroll/runs?") &&
        new URL(request.url()).searchParams.get("search") === "PR-TEST-01",
    )
    await page.getByLabel("Search approved payroll runs").fill("PR-TEST-01")
    await referenceSearch
    await page.getByLabel("Search approved payroll runs").fill("Revision 2")
    await expect(
      page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }),
    ).toBeVisible()
    await page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }).click()
    await expect(page).toHaveURL(/reconciliation\/employees\?run=run-a/)
    await page.getByLabel("Payout status").click()
    await page.getByRole("option", { name: "Succeeded" }).click()
    await page.getByLabel("Payout source").click()
    await page.getByRole("option", { name: "Xendit" }).click()
    await expect(page.getByLabel("Payout status")).toContainText("Succeeded")
    await expect(page.getByLabel("Payout source")).toContainText("Xendit")
    const sourceBounds = await page.getByLabel("Payout source").boundingBox()
    const infoBounds = await page
      .getByRole("button", { name: "About outstanding balances" })
      .boundingBox()
    expect(
      sourceBounds &&
        infoBounds &&
        infoBounds.x - (sourceBounds.x + sourceBounds.width),
    ).toBeLessThan(20)
    if (theme === "dark") {
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(
        page.getByRole("button", { name: "Approved payroll run" }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      await page
        .getByRole("button", { name: "About outstanding balances" })
        .focus()
      await expect(
        page.getByRole("tooltip").filter({
          hasText: "Outstanding is approved net pay less verified settlements",
        }),
      ).toBeVisible()
      const tip = await page
        .getByRole("tooltip")
        .filter({
          hasText: "Outstanding is approved net pay less verified settlements",
        })
        .boundingBox()
      expect(tip && tip.x >= 0 && tip.x + tip.width <= 390).toBe(true)
      await page.setViewportSize({ width: 1280, height: 800 })
    }
    await expect(
      page.getByRole("heading", { name: "Total Employees" }),
    ).toHaveCount(0)
    await page.getByLabel("Search employees").fill("Synthetic")
    await expect(page.getByText("Confirmed", { exact: true })).toBeVisible()
    await expect(
      page.getByText("Simulated Success", { exact: true }),
    ).toHaveCount(0)
    await page
      .getByRole("button", { name: "View reconciliation for Synthetic Person" })
      .click()
    await expect(page.getByText("provider-1").first()).toBeVisible()
    await page.getByRole("tab", { name: "Payment History" }).click()
    await expect(page.getByText("Provider webhook history")).toBeVisible()
    await expect(
      page.getByText("TEST-REFERENCE", { exact: false }),
    ).toBeVisible()
    await expect(
      page.getByText("TEST-REVERSAL", { exact: false }),
    ).toBeVisible()
    await expect(
      page.getByText("Outstanding after verified external settlements"),
    ).toBeVisible()
    await page.getByRole("button", { name: "Record settlement" }).click()
    await expect(page.getByLabel("Supporting evidence")).toBeVisible()
    await expect(page.getByLabel("Employee breakdown")).toHaveCount(0)
    await page.getByLabel("Amount (PHP)").fill("10.00")
    await page.getByLabel("Payment or reversal date").fill("2026-12-10")
    await page.getByLabel("External reference").fill("TEST-EXTERNAL")
    await page.getByLabel("Verification reason").fill("Reviewed transfer")
    await page.getByLabel("Supporting evidence").fill("Synthetic evidence")
    await page
      .getByRole("checkbox", { name: /I reviewed the evidence/ })
      .check()
    await page.getByRole("button", { name: "Record verified payment" }).click()
    await expect.poll(() => settlementBody?.itemId).toBe("item")
    expect(settlementBody?.confirmedLive).toBe(true)
    await page.getByRole("tab", { name: "Exceptions" }).click()
    await expect(
      page.getByText("No current reconciliation exceptions"),
    ).toBeVisible()
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close panel" })
      .click()
    await expect(page.getByLabel("Search employees")).toHaveValue("Synthetic")
    await page.getByRole("link", { name: "Reconciliation Exceptions" }).click()
    await expect(page).toHaveURL(/reconciliation\/exceptions\?run=run-a/)
    await expect(page).toHaveURL(/revision=2/)
    await expect(
      page.getByRole("heading", { name: "Exceptions", exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Approved payroll run" }).click()
    await page.getByLabel("Search approved payroll runs").fill("Revision 2")
    await expect(
      page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }),
    ).toBeVisible()
    await page.getByRole("menuitem", { name: /PR-TEST-01.*Revision 2/ }).click()
    await expect(page).toHaveURL(/run=run-a&revision=2/)
    await expect(page.getByLabel("Exception category")).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Record observations", exact: true }),
    ).toBeVisible()
  })
}

test("revision search finds approved runs on later pages", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/runs?**", (route) => {
    const current = Number(
      new URL(route.request().url()).searchParams.get("page") ?? "1",
    )
    return route.fulfill({
      json: {
        rows: [
          {
            id: `run-${current}`,
            reference: `PR-TEST-0${current}`,
            status: "APPROVED",
            period: { cutoffLabel: "December" },
            latestCalculation: { revision: current },
          },
        ],
        page: current,
        pageSize: 1,
        total: 2,
      },
    })
  })
  await page.goto("/module/payroll/reconciliation/employees")
  await page.getByRole("button", { name: "Approved payroll run" }).click()
  await page.getByLabel("Search approved payroll runs").fill("Revision 2")
  await expect(
    page.getByRole("menuitem", { name: /PR-TEST-02.*Revision 2/ }),
  ).toBeVisible()
  await page.getByRole("menuitem", { name: /PR-TEST-02.*Revision 2/ }).click()
  await expect(page).toHaveURL(/run=run-2/)
})

test("legacy transition review links open the preserved run tools", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({ json: { rows: [], page: 1, pageSize: 10, total: 0 } }),
  )
  await page.goto(
    "/module/payroll/reconciliation?run=run-a&revision=2&review=transition",
  )
  await expect(page).toHaveURL(
    /reconciliation\/employees\?run=run-a&revision=2&review=transition/,
  )
  await expect(
    page.getByRole("dialog", { name: "Transition review" }),
  ).toBeVisible()
})

test("settlement history remains read-only for Superadmin", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "run-a",
            status: "APPROVED",
            period: { cutoffLabel: "December" },
            latestCalculation: { revision: 2 },
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route("**/api/payroll/runs/run-a/reconciliation?**", (route) =>
    route.fulfill({
      json: {
        period: "December",
        revision: 2,
        approval: { id: "approval" },
        batch: null,
        amounts: {},
        employees: {
          rows: [
            {
              payrollItemId: "item",
              employeeName: "Synthetic Person",
              employeeNumber: "EMP-1",
              status: "MATCHED",
              amounts: {
                approved: "100.00",
                allocated: "0.00",
                realPaid: "20.00",
                simulatedConfirmed: "0.00",
                providerConfirmed: "0.00",
                unresolved: "80.00",
              },
              payoutId: null,
              attempt: null,
              discrepancies: [],
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
        },
        exceptions: { rows: [], total: 0, page: 1, pageSize: 10 },
      },
    }),
  )
  await page.route("**/api/payroll/runs/run-a", (route) =>
    route.fulfill({
      json: {
        id: "run-a",
        status: "APPROVED",
        period: { cutoffLabel: "December" },
        obligationBalances: [
          {
            itemId: "item",
            approved: "100.00",
            paid: "20.00",
            outstanding: "80.00",
          },
        ],
      },
    }),
  )
  await page.route("**/api/payroll/runs/run-a/items/item", (route) =>
    route.fulfill({
      json: {
        id: "item",
        employeeId: "employee",
        employeeName: "Synthetic Person",
        compensationSnapshot: [],
        components: [],
      },
    }),
  )
  await page.route(
    "**/api/payroll/runs/run-a/reconciliation/verified-settlements",
    (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "payment",
              itemId: "item",
              amount: "20.00",
              paymentDate: "2026-12-02",
              reference: "TEST-REFERENCE",
              evidence: "Reviewed transfer",
              reversesId: null,
            },
          ],
        },
      }),
  )
  await page.route(
    "**/api/payroll/runs/run-a/reconciliation/employees/item/history",
    (route) => route.fulfill({ json: { payout: null } }),
  )
  await page.goto("/module/payroll/reconciliation/employees?run=run-a")
  await page
    .getByRole("button", { name: "View reconciliation for Synthetic Person" })
    .click()
  await page.getByRole("tab", { name: "Payment History" }).click()
  await expect(page.getByText("TEST-REFERENCE", { exact: false })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Record settlement" }),
  ).toHaveCount(0)
})

for (const role of ["ADMIN", "SUPERADMIN"] as const) {
  test(`exception observation and review permissions for ${role}`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    await page.route("**/api/payroll/runs?**", (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "run-a",
              status: "APPROVED",
              period: { cutoffLabel: "December" },
              latestCalculation: { revision: 2 },
            },
          ],
          page: 1,
          pageSize: 10,
          total: 1,
        },
      }),
    )
    const entry = {
      category: "FAILED_PAYOUT",
      subjectId: "item",
      payrollItemId: "item",
      employeeName: "Synthetic Person",
      payoutId: "payout",
      batchId: "batch",
      attemptId: "attempt",
      expected: "100.00",
      observed: "0.00",
      difference: "100.00",
      observation: "CURRENT",
      lifecycle: "OPEN",
      version: 1,
      firstDetectedAt: "2026-12-01T00:00:00Z",
      lastObservedAt: "2026-12-01T00:00:00Z",
    }
    const amounts = {
      approved: "100.00",
      allocated: "100.00",
      realPaid: "0.00",
      simulatedConfirmed: "0.00",
      providerConfirmed: "0.00",
      pending: "0.00",
      failed: "100.00",
      unresolved: "100.00",
      uncertain: "0.00",
      reversed: "0.00",
    }
    await page.route("**/api/payroll/runs/run-a/reconciliation?**", (route) =>
      route.fulfill({
        json: {
          period: "December",
          revision: 2,
          status: "EXCEPTION",
          approval: { id: "approval" },
          batch: { id: "batch", status: "BLOCKED" },
          amounts,
          employees: { rows: [], total: 0, page: 1, pageSize: 10 },
          exceptions: { rows: [entry], total: 1, page: 1, pageSize: 10 },
        },
      }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/employees/item/history",
      (route) => route.fulfill({ json: { payout: null } }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/exceptions/**",
      (route) => route.fulfill({ json: { decisions: [] } }),
    )
    let observations = 0
    let decisionAction = ""
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/decisions",
      (route) => {
        decisionAction = route.request().postDataJSON().action
        return route.fulfill({ json: {} })
      },
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/observations",
      (route) => {
        observations++
        return route.fulfill({ json: { recorded: 1 } })
      },
    )
    await page.goto("/module/payroll/reconciliation/exceptions?run=run-a")
    await expect(
      page.getByText(
        "For failed payouts, the observed amount is the attempted payout amount. It does not confirm that the employee received payment.",
      ),
    ).toBeVisible()
    await expect(
      page
        .getByRole("table", { name: "Exceptions" })
        .getByText("Attempted payout"),
    ).toBeVisible()
    await page.getByLabel("Exception source").click()
    const filtered = page.waitForRequest(
      (request) =>
        request.url().includes("/run-a/reconciliation?") &&
        new URL(request.url()).searchParams.get("source") === "XENDIT_TEST",
    )
    await page.getByRole("option", { name: "Xendit", exact: true }).click()
    await filtered
    await page.getByLabel("Observation state").click()
    const historical = page.waitForRequest(
      (request) =>
        request.url().includes("/run-a/reconciliation?") &&
        new URL(request.url()).searchParams.get("observation") ===
          "HISTORICAL" &&
        new URL(request.url()).searchParams.get("source") === "XENDIT_TEST",
    )
    await page.getByRole("option", { name: "Historical", exact: true }).click()
    await historical
    await page.getByLabel("Exception source").click()
    await page.getByRole("option", { name: "All sources", exact: true }).click()
    await page.getByLabel("Observation state").click()
    await page
      .getByRole("option", { name: "Current and historical", exact: true })
      .click()
    const record = page.getByRole("button", {
      name: "Record observations",
      exact: true,
    })
    if (role === "ADMIN") {
      await record.click()
      await expect.poll(() => observations).toBe(1)
    } else await expect(record).toHaveCount(0)
    await page
      .getByRole("button", { name: /View Failed payout for Synthetic Person/i })
      .click()
    const drawer = page.getByRole("dialog", { name: "Exception Details" })
    await expect(
      drawer.getByText("Attempted payout", { exact: true }),
    ).toBeVisible()
    await drawer.getByRole("tab", { name: "Investigation" }).click()
    await expect(
      drawer.getByText(/evaluator still detects this discrepancy/i),
    ).toBeVisible()
    if (role === "ADMIN") {
      await drawer.getByRole("button", { name: "Start Review" }).click()
      await page
        .getByRole("textbox", { name: "Reason" })
        .fill("Review the synthetic payout evidence")
      await page.getByRole("button", { name: "Confirm decision" }).click()
      await expect.poll(() => decisionAction).toBe("START_REVIEW")
    } else
      await expect(
        drawer.getByRole("button", { name: "Start Review" }),
      ).toHaveCount(0)
  })
}
