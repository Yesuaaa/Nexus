import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

test("Reconciliation separates simulator outcomes and opens employee evidence", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const amounts = {
    approved: "100.00",
    allocated: "100.00",
    simulatedConfirmed: "100.00",
    realPaid: "0.00",
    pending: "0.00",
    failed: "0.00",
    unresolved: "0.00",
  }
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: {
        total: 1,
        page: 1,
        pageSize: 10,
        rows: [
          {
            id: "approved-run",
            status: "APPROVED",
            period: { cutoffLabel: "November 2026" },
            latestCalculation: { revision: 3 },
          },
        ],
      },
    }),
  )
  await page.route(
    "**/api/payroll/runs/approved-run/reconciliation?**",
    (route) => {
      const search = new URL(route.request().url()).searchParams.get("search")
      const employees =
        search === "missing"
          ? []
          : [
              {
                payrollItemId: "item-1",
                employeeName: "Morgan Payroll",
                employeeNumber: "EMP-001",
                status: "MATCHED",
                amounts,
                payoutId: "payout-1",
                attempt: {
                  id: "attempt-1",
                  outcome: "SUCCEEDED",
                  createdAt: "2026-11-30T00:00:00Z",
                },
                discrepancies: [],
              },
            ]
      return route.fulfill({
        json: {
          period: "November 2026",
          revision: 3,
          status: "MATCHED",
          approval: { id: "approval-1" },
          batch: { id: "batch-1", status: "BLOCKED" },
          amounts,
          employees: {
            rows: employees,
            total: employees.length,
            page: 1,
            pageSize: 10,
          },
          exceptions: { rows: [], total: 0, page: 1, pageSize: 10 },
        },
      })
    },
  )
  await page.goto("/module/payroll/reconciliation?run=approved-run")
  await expect(
    page.getByRole("heading", { name: "Reconciliation", exact: true }),
  ).toBeVisible()
  const summary = page.getByRole("region", { name: "Reconciliation Summary" })
  await expect(
    summary.getByText("Real Confirmed Paid", { exact: true }),
  ).toBeVisible()
  await expect(summary.getByText("Simulated Confirmed")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Record observations" }),
  ).toHaveCount(0)
  await page
    .getByRole("button", { name: "View reconciliation for Morgan Payroll" })
    .click()
  const drawer = page.getByRole("dialog")
  await expect(drawer.getByText("attempt-1")).toBeVisible()
  await expect(drawer.getByText("Simulated Success")).toBeVisible()
  await drawer
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click()
  await page
    .getByRole("searchbox", { name: "Search employees" })
    .fill("missing")
  await expect(page.getByText("No matching employees")).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)
})

test("Admin reviews a recorded exception through the shared confirmation form", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const amounts = {
    approved: "100.00",
    allocated: "100.00",
    simulatedConfirmed: "0.00",
    realPaid: "0.00",
    pending: "0.00",
    failed: "100.00",
    unresolved: "100.00",
  }
  const detectedAt = "2026-11-30T00:00:00Z"
  let reviewed = false
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        total: 1,
        rows: [
          {
            id: "approved-run",
            status: "APPROVED",
            period: { cutoffLabel: "November 2026" },
            latestCalculation: { revision: 3 },
          },
        ],
      },
    }),
  )
  await page.route(
    "**/api/payroll/runs/approved-run/reconciliation?**",
    (route) =>
      route.fulfill({
        json: {
          period: "November 2026",
          revision: 3,
          status: "EXCEPTION",
          approval: { id: "approval-1" },
          batch: { id: "batch-1", status: "BLOCKED" },
          amounts,
          employees: { page: 1, pageSize: 10, total: 0, rows: [] },
          exceptions: {
            page: 1,
            pageSize: 10,
            total: 1,
            rows: [
              {
                category: "FAILED_PAYOUT",
                subjectId: "item-1",
                payrollItemId: "item-1",
                employeeName: "Morgan Payroll",
                payoutId: "payout-1",
                attemptId: "attempt-1",
                batchId: "batch-1",
                expected: "100.00",
                observed: "100.00",
                difference: "0.00",
                observation: "CURRENT",
                lifecycle: reviewed ? "UNDER_REVIEW" : "OPEN",
                version: reviewed ? 1 : 0,
                firstDetectedAt: detectedAt,
                lastObservedAt: detectedAt,
              },
            ],
          },
        },
      }),
  )
  await page.route(
    "**/reconciliation/exceptions/FAILED_PAYOUT/item-1/decisions",
    (route) =>
      route.fulfill({
        json: {
          decisions: reviewed
            ? [
                {
                  id: "decision-1",
                  actorId: "admin-1",
                  actorName: "Payroll Admin",
                  action: "START_REVIEW",
                  previous: "OPEN",
                  next: "UNDER_REVIEW",
                  reason: "Investigate the failed simulator outcome",
                  createdAt: detectedAt,
                  classification: null,
                  assessment: null,
                },
              ]
            : [],
        },
      }),
  )
  await page.route("**/reconciliation/decisions", async (route) => {
    expect(route.request().method()).toBe("POST")
    expect(route.request().postDataJSON()).toMatchObject({
      category: "FAILED_PAYOUT",
      subjectId: "item-1",
      action: "START_REVIEW",
      version: 0,
      reason: "Investigate the failed simulator outcome",
    })
    reviewed = true
    await route.fulfill({ json: { id: "decision-1" } })
  })
  await page.goto("/module/payroll/reconciliation?run=approved-run")
  const details = page.getByRole("button", {
    name: /View failed payout for Morgan Payroll/i,
  })
  await details.click()
  await expect(
    page.getByText("The evaluator still detects this discrepancy.", {
      exact: false,
    }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Reopen", exact: true }),
  ).toHaveCount(0)
  await page.getByRole("button", { name: "Start Review", exact: true }).click()
  await page
    .getByRole("textbox", { name: "Reason" })
    .fill("Investigate the failed simulator outcome")
  await page.getByRole("button", { name: "Confirm decision" }).click()
  await expect(
    page.getByRole("heading", { name: "Exception Details", exact: true }),
  ).toHaveCount(0)
  await details.click()
  await expect(
    page.getByText("Investigate the failed simulator outcome", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Record Assessment", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Start Review", exact: true }),
  ).toHaveCount(0)

  await test.step("PG-037-F001-A003-T003 confirms exact request and recovery boundaries", async () => {
    const decisions: Record<string, unknown>[] = []
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route("**/reconciliation/decisions", async (route) => {
      expect(route.request().method()).toBe("POST")
      expect(new URL(route.request().url()).pathname).toBe(
        "/api/payroll/runs/approved-run/reconciliation/decisions",
      )
      decisions.push(route.request().postDataJSON() as Record<string, unknown>)
      if (decisions.length === 1 || decisions.length === 3) {
        await held
        return route.fulfill({
          status: 409,
          json: { error: "Synthetic stale evidence" },
        })
      }
      return route.fulfill({ json: { id: "synthetic-return" } })
    })
    const action = page.getByRole("button", {
      name: "Return to Queue",
      exact: true,
    })
    await action.click()
    await page.keyboard.press("Escape")
    await expect(
      page.getByRole("dialog", { name: "Return to Queue" }),
    ).toHaveCount(0)
    expect(decisions).toEqual([])
    await action.click()
    const reason = page.getByRole("textbox", { name: "Reason" })
    await reason.fill("Synthetic reason for return")
    try {
      await page.getByRole("button", { name: "Confirm decision" }).click()
      await expect(
        page.getByRole("button", { name: /Recording/ }),
      ).toBeDisabled()
      await page.keyboard.press("Escape")
      await expect(reason).toBeVisible()
      expect(decisions).toHaveLength(1)
    } finally {
      release()
    }
    await expect(
      page
        .getByRole("dialog", { name: "Return to Queue" })
        .getByText("Synthetic stale evidence"),
    ).toBeVisible()
    await expect(reason).toHaveValue("Synthetic reason for return")
    await page.getByRole("button", { name: "Confirm decision" }).click()
    await expect(reason).toHaveCount(0)
    expect(decisions).toHaveLength(2)
    expect(decisions[0]).toEqual({
      category: "FAILED_PAYOUT",
      subjectId: "item-1",
      version: 1,
      requestId: expect.stringMatching(
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
      ),
      action: "RETURN_TO_QUEUE",
      reason: "Synthetic reason for return",
    })
    expect(decisions[1]).toEqual(decisions[0])
    await details.click()
    await action.click()
    await reason.fill("Reload the current evidence")
    await page.getByRole("button", { name: "Confirm decision" }).click()
    await expect(
      page
        .getByRole("dialog", { name: "Return to Queue" })
        .getByText("Synthetic stale evidence"),
    ).toBeVisible()
    const reloadRequest = page.waitForRequest(
      (request) =>
        request.method() === "GET" &&
        new URL(request.url()).pathname ===
          "/api/payroll/runs/approved-run/reconciliation",
    )
    await page
      .getByRole("button", { name: "Reload evidence", exact: true })
      .click()
    await reloadRequest
    await expect(reason).toHaveCount(0)
    await expect(
      page.getByRole("heading", { name: "Exception Details", exact: true }),
    ).toHaveCount(0)
    expect(decisions).toHaveLength(3)
    let observations = 0
    let releaseObservation!: () => void
    const heldObservation = new Promise<void>((resolve) => {
      releaseObservation = resolve
    })
    await page.route("**/reconciliation/observations", async (route) => {
      expect([route.request().method(), route.request().postData()]).toEqual([
        "POST",
        null,
      ])
      if (++observations === 1) {
        await heldObservation
        return route.fulfill({
          status: 500,
          json: { error: "Synthetic recording failure" },
        })
      }
      return route.fulfill({ json: { observed: 1 } })
    })
    const record = page.getByRole("button", { name: "Record observations" })
    try {
      await record.click()
      await expect(
        page.getByRole("button", { name: "Recording…", exact: true }),
      ).toBeDisabled()
      expect(observations).toBe(1)
    } finally {
      releaseObservation()
    }
    await expect(
      page.getByText("Synthetic recording failure", { exact: true }),
    ).toBeVisible()
    await expect(details).toBeVisible()
    const refreshed = page.waitForRequest(
      (request) =>
        request.method() === "GET" &&
        new URL(request.url()).pathname ===
          "/api/payroll/runs/approved-run/reconciliation",
    )
    await record.click()
    await refreshed
    await expect(
      page.getByText("Reconciliation observations recorded", { exact: true }),
    ).toBeVisible()
    expect(observations).toBe(2)
  })
})

test("transition reviewer exposes saved coverage and settlement evidence without edit controls for Superadmin", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const target = {
    id: "run-target",
    reference: "PAY-2026-001",
    status: "CALCULATED",
    period: {
      frequency: "SEMI_MONTHLY",
      cutoffLabel: "Dec 1–10",
      startDate: "2026-12-08",
      endDate: "2026-12-10",
    },
  }
  const adjustment = {
    id: "run-adjustment",
    reference: "PAY-2026-002",
    status: "APPROVED",
    transitionTargetRunId: target.id,
    period: {
      frequency: "MONTHLY",
      cutoffLabel: "Transition adjustment",
      startDate: "2026-12-01",
      endDate: "2026-12-07",
    },
    latestCalculation: { id: "revision-1", revision: 1, netTotal: "6187.10" },
    paymentScheduleOutstanding: "2187.10",
    obligationBalances: [
      {
        itemId: "item-1",
        approved: "6187.10",
        paid: "4000.00",
        outstanding: "2187.10",
        state: "PARTIALLY_PAID",
      },
    ],
    transitionReview: {
      employment: [
        {
          employeeId: "employee-1",
          periods: [
            {
              id: "history-1",
              startDate: "2026-12-01",
              lastEmployedDate: null,
              verified: true,
            },
          ],
        },
      ],
    },
  }
  await page.route("**/api/payroll/runs?**", (route) =>
    route.fulfill({
      json: { rows: [target], page: 1, pageSize: 10, total: 1 },
    }),
  )
  await page.route("**/api/payroll/runs/run-target", (route) =>
    route.fulfill({ json: target }),
  )
  await page.route("**/api/payroll/runs/run-adjustment", (route) =>
    route.fulfill({ json: adjustment }),
  )
  await page.route(
    "**/api/payroll/runs/run-target/reconciliation/transition-adjustment",
    (route) => route.fulfill({ json: adjustment }),
  )
  await page.route("**/api/payroll/runs/run-adjustment/items?**", (route) =>
    route.fulfill({
      json: {
        rows: [
          {
            id: "item-1",
            employeeId: "employee-1",
            employeeName: "Morgan Payroll",
            compensationSnapshot: [
              {
                id: "comp-1",
                baseRate: "27400.00",
                effectiveFrom: "2026-12-01",
              },
            ],
            components: [
              {
                id: "line-1",
                name: "Monthly transition base pay",
                amount: "6187.10",
                metadata: {
                  nominalStartDate: "2026-12-01",
                  normalDays: 31,
                  rounding: "HALF_UP",
                  salarySegments: JSON.stringify([
                    {
                      versionId: "comp-1",
                      startDate: "2026-12-01",
                      endDate: "2026-12-07",
                      days: 7,
                    },
                  ]),
                },
              },
            ],
          },
        ],
        page: 1,
        pageSize: 10,
        total: 1,
      },
    }),
  )
  await page.route(
    "**/api/payroll/runs/run-adjustment/reconciliation/verified-settlements",
    (route) =>
      route.fulfill({
        json: {
          rows: [
            {
              id: "payment-1",
              itemId: "item-1",
              amount: "4000.00",
              paymentDate: "2026-12-08",
              reference: "bank-fixture",
              evidence: "Fixture statement",
              reversesId: null,
            },
          ],
        },
      }),
  )
  await page.route(
    "**/api/payroll/runs/run-target/reconciliation?**",
    (route) =>
      route.fulfill({ status: 409, json: { error: "Run not approved" } }),
  )
  await page.goto(
    "/module/payroll/reconciliation?run=run-target&review=transition",
  )
  await expect(
    page.getByRole("heading", { name: "Payroll Transition Adjustments" }),
  ).toBeVisible()
  await page.getByRole("combobox", { name: "Employee breakdown" }).click()
  await page.getByRole("option", { name: "Morgan Payroll" }).click()
  await expect(page.getByText(/7 eligible days/)).toBeVisible()
  await expect(page.getByText(/bank-fixture/)).toBeVisible()
  await expect(
    page.getByRole("button", { name: "View linked target run" }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Record verified payment" }),
  ).toHaveCount(0)
})
