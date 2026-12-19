import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "./regression-support"

configureRegressionTest()

for (const scenario of ["payment", "return", "failed transfer"] as const) {
  const returning = scenario === "return"
  const releasing = scenario === "failed transfer"
  const exceptions = returning || releasing
  test(`reviewing bank ${scenario} evidence uses the existing Finance endpoint`, async ({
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
            rows: exceptions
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
            total: exceptions ? 0 : 1,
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
    let release: unknown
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
                classification: releasing
                  ? "FAILED"
                  : returning
                    ? "RETURNED"
                    : "PARTIAL_SUCCESS",
                match: returning ? "INVALID_REFERENCE" : "EXACT_MATCH",
                effectiveMatch: returning ? "MANUALLY_MATCHED" : "EXACT_MATCH",
                resultCode: returning ? "RETURN" : "PAID",
                issue: null,
                priorSettlementId: returning ? "settlement-one" : null,
                settlement: settlement
                  ? {
                      id: "synthetic-confirmed",
                      amount: "60.00",
                      evidenceFile: returning
                        ? null
                        : { name: "synthetic-receipt.pdf" },
                    }
                  : null,
                reviews: releasing
                  ? [
                      {
                        id: "closed-review",
                        decision: "CLOSED_NO_TRANSFER",
                        reason: "Bank confirmed the failure",
                        evidence: "Synthetic response",
                        createdAt: "2026-12-10",
                        createdBy: "finance-reviewer",
                      },
                    ]
                  : [],
                instruction: {
                  id: "bank-instruction",
                  amount: "100.00",
                  approvedAmount: "100.00",
                  reserved: release ? "0.00" : "40.00",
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
                    bankBatch: { batchId: "batch" },
                    version: { institution: "Synthetic Bank" },
                  },
                },
              },
            ],
          },
        }),
    )
    await page.route(
      "**/api/payroll/disbursements/batch/bank-instructions/bank-instruction/release",
      (route) => {
        release = route.request().postDataJSON()
        return route.fulfill({ json: { releasedAmount: "40.00" } })
      },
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
      `/module/payroll/reconciliation/${exceptions ? "exceptions" : "employees"}?run=run-a`,
    )
    if (!exceptions) {
      await page
        .getByRole("button", {
          name: "View reconciliation for Synthetic Person",
        })
        .click()
      await page.getByRole("tab", { name: "Payment History" }).click()
    }
    if (exceptions)
      await page.getByText("Bank response exceptions", { exact: true }).click()
    const evidence = page.getByRole("region", {
      name: "Bank response evidence",
    })
    await expect(
      evidence.getByText(
        releasing ? "No transfer verified" : "Awaiting review",
      ),
    ).toBeVisible()
    const dialog = page.getByRole("dialog", {
      name: exceptions ? "Bank response evidence" : "Review settlement",
    })
    if (releasing) {
      await evidence.getByRole("button", { name: "View evidence" }).click()
      await dialog.getByText("Other review actions", { exact: true }).click()
      await dialog.getByRole("button", { name: "Release reservation" }).click()
      const submit = dialog.getByRole("button", { name: "Release reservation" })
      await expect(submit).toBeDisabled()
      await dialog
        .getByRole("checkbox", { name: /no outstanding bank transfer/ })
        .check()
      await submit.click()
      await expect(dialog).not.toBeVisible()
      expect(release).toEqual({
        reason: "NO_PAYMENT_VERIFIED",
        evidenceId: "bank-import",
        expectedReserved: "40.00",
        confirmedNoOutstandingTransfer: true,
      })
      return
    }
    if (returning) {
      await evidence.getByRole("button", { name: "View evidence" }).click()
      await expect(dialog.getByText("₱40.00", { exact: true })).toBeVisible()
      await dialog
        .getByRole("button", { name: "Review linked reversal" })
        .click()
    } else {
      await evidence.getByRole("button", { name: "Review settlement" }).click()
      await expect(
        dialog.getByText("Export", { exact: true }),
      ).not.toBeVisible()
      await dialog.getByText("Evidence details", { exact: true }).click()
      await expect(
        dialog.getByText("bank-export", { exact: true }),
      ).toBeVisible()
    }
    await dialog.getByLabel("Actual verified PHP amount").fill("60.00")
    if (returning)
      await dialog.getByLabel("External reference").fill("RETURN-TXN-01")
    await dialog.getByLabel(/^Reason/).fill("Independent verification")
    if (returning) {
      await dialog
        .getByRole("button", { name: "Use a reference instead" })
        .click()
      await dialog
        .getByLabel("Supporting evidence reference")
        .fill("Synthetic receipt")
    } else {
      await expect(
        dialog.getByRole("button", { name: "Confirm verified settlement" }),
      ).toBeDisabled()
      await dialog.getByLabel("Supporting evidence file").setInputFiles({
        name: "synthetic-receipt.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\nSynthetic fixture"),
      })
      await expect(
        dialog.getByText("synthetic-receipt.pdf", { exact: true }),
      ).toBeVisible()
    }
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
        ? {
            reversesId: "settlement-one",
            reference: "RETURN-TXN-01",
            evidence: "Synthetic receipt",
          }
        : {
            bankInstructionId: "bank-instruction",
            reference: "BANK-TXN-01",
            evidenceFile: {
              name: "synthetic-receipt.pdf",
              mimeType: "application/pdf",
            },
          }),
      confirmedLive: true,
    })
    await expect(evidence.getByText("Verified", { exact: true })).toBeVisible()
    if (!returning) {
      await evidence.getByRole("button", { name: "View evidence" }).click()
      await expect(
        page.getByRole("button", { name: "Download synthetic-receipt.pdf" }),
      ).toBeVisible()
    }
  })
}
