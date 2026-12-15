import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

for (const returning of [false, true]) {
  test(`reviewing bank ${returning ? "return" : "payment"} evidence uses the existing settlement endpoint`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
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
      realPaid: "60.00",
      simulatedConfirmed: "0.00",
      providerConfirmed: "0.00",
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
          batch: { id: "batch", status: "BLOCKED" },
          amounts,
          preview: {
            totalEmployees: 1,
            attentionEmployees: 0,
            currentExceptions: 0,
            employees: [],
            exceptions: [],
          },
          employees: {
            rows: returning
              ? []
              : [
                  {
                    payrollItemId: "item",
                    employeeName: "Synthetic Person",
                    employeeNumber: "EMP-1",
                    status: "MATCHED",
                    amounts,
                    discrepancies: [],
                  },
                ],
            page: 1,
            pageSize: 10,
            total: returning ? 0 : 1,
          },
          exceptions: { rows: [], page: 1, pageSize: 10, total: 0 },
        },
      }),
    )
    await page.route("**/api/payroll/runs/run-a", (route) =>
      route.fulfill({ json: { obligationBalances: [] } }),
    )
    await page.route("**/api/payroll/runs/run-a/items/item", (route) =>
      route.fulfill({
        json: { id: "item", components: [], compensationSnapshot: [] },
      }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/employees/item/history",
      (route) => route.fulfill({ json: { payout: null } }),
    )
    let settlement: unknown
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/bank-responses?**",
      (route) =>
        route.fulfill({
          json: {
            total: 1,
            rows: [
              {
                id: "bank-evidence",
                rowNumber: 2,
                bankReference: "BANK-TXN-01",
                amount: "60.00",
                currency: "PHP",
                transactionDate: "2026-12-10",
                classification: returning ? "RETURNED" : "PARTIAL_SUCCESS",
                match: "EXACT_MATCH",
                effectiveMatch: "EXACT_MATCH",
                resultCode: returning ? "RETURN" : "PAID",
                issue: null,
                priorSettlementId: returning ? "settlement-one" : null,
                settlement: settlement
                  ? { id: "synthetic-confirmed", amount: "60.00" }
                  : null,
                reviews: [],
                instruction: {
                  id: "bank-instruction",
                  amount: "100.00",
                  approvedAmount: "100.00",
                  reserved: "40.00",
                  settlements: [
                    { id: "settlement-one", amount: "60.00", reversesId: null },
                  ],
                  payoutItem: {
                    payrollItemId: "item",
                    payrollItem: { employeeNameSnapshot: "Synthetic Person" },
                  },
                },
                import: {
                  id: "bank-import",
                  fileName: "synthetic.csv",
                  checksum: "a".repeat(64),
                  format: { version: 1 },
                  export: {
                    id: "bank-export",
                    bankBatchId: "bank-batch",
                    version: { institution: "Synthetic Bank" },
                  },
                },
              },
            ],
          },
        }),
    )
    await page.route(
      "**/api/payroll/runs/run-a/reconciliation/verified-settlements",
      (route) => {
        if (route.request().method() === "GET")
          return route.fulfill({ json: { rows: [] } })
        settlement = route.request().postDataJSON()
        return route.fulfill({
          status: 201,
          json: { id: "synthetic-reversal" },
        })
      },
    )
    await page.goto(
      `/module/payroll/reconciliation/${returning ? "exceptions" : "employees"}?run=run-a`,
    )
    if (!returning) {
      await page
        .getByRole("button", {
          name: "View reconciliation for Synthetic Person",
        })
        .click()
      await page.getByRole("tab", { name: "Payment History" }).click()
    }
    await page
      .getByText(
        returning ? "Bank response exceptions" : "Bank response evidence",
        { exact: true },
      )
      .click()
    const evidence = page.getByRole("region", {
      name: "Bank response evidence",
    })
    await expect(evidence.getByText("Awaiting review")).toBeVisible()
    await evidence.getByRole("button", { name: "View evidence" }).click()
    const dialog = page.getByRole("dialog", { name: "Bank response evidence" })
    await expect(dialog.getByText("PHP 40.00", { exact: true })).toBeVisible()
    await dialog
      .getByRole("button", {
        name: returning ? "Review linked reversal" : "Review settlement",
      })
      .click()
    await dialog.getByLabel("Actual verified PHP amount").fill("60.00")
    if (returning)
      await dialog.getByLabel("External reference").fill("RETURN-TXN-01")
    await dialog
      .getByLabel("Reason", { exact: true })
      .fill("Independent verification")
    await dialog
      .getByLabel("Supporting evidence reference")
      .fill("Synthetic receipt")
    await dialog.getByRole("checkbox").check()
    await dialog
      .getByRole("button", {
        name: returning
          ? "Confirm linked reversal"
          : "Confirm verified settlement",
      })
      .click()
    await expect(dialog).toHaveCount(0)
    expect(settlement).toMatchObject({
      itemId: "item",
      amount: "60.00",
      bankResponseRowId: "bank-evidence",
      ...(returning
        ? { reversesId: "settlement-one", reference: "RETURN-TXN-01" }
        : { bankInstructionId: "bank-instruction", reference: "BANK-TXN-01" }),
      confirmedLive: true,
    })
    if (!returning) {
      await expect(evidence).toHaveCount(0)
      await page.getByText("Bank response evidence", { exact: true }).click()
    }
    await expect(evidence.getByText("Verified 60.00")).toBeVisible()
  })
}
