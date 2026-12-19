# Converyn Payroll Bank Batch Transfer Guide

Use this workflow to prepare bank transfers for an approved payroll run, import the bank’s response, and verify the payments. A successful bank response becomes payment evidence at import. The outstanding payroll balance changes when Finance confirms a settlement.

## Before you start

- Confirm the payroll period and approved revision.
- Check that employees have approved bank payout destinations and available balances.
- In **Payroll → Disbursements → Bank Formats**, check the active export format and its **Response formats** configuration. The response version determines which CSV columns and bank status codes Converyn can read.
- Arrange for an authorized Finance reviewer who did not prepare the batch, generate the export, import the response, or record a corrected match for the rows they will verify.

## 1. Prepare the batch

1. Go to **Payroll → Disbursements → Batches** and open the batch for the approved run.
2. Open **Bank files → Prepare bank transfer batch**.
3. Select the employees to include, up to 100 per batch. Review each selected employee’s destination and transfer amount.
4. Click **Prepare batch**. This reserves the selected amounts for bank transfer. Check existing reservations before preparing another batch for the same employees.

## 2. Export the payment CSV

1. Under the prepared transfer batch, open **Prepare Payment File**.
2. Pick the active bank format and click **Validate and preview**.
3. Check the instruction count, total, and validation results. Resolve flagged instructions before generating the file.
4. Click **Generate CSV**, then **Download CSV** from **Export history**. Keep track of which export the bank processes so the response can be linked to it.
5. For a live payment, use the bank-approved format and follow your organization’s bank portal approval process. For a local test, use the test workflow below.

## 3. Import the bank response

1. Under **Bank files → Export history**, find the export that the response belongs to and click **Import Bank Response** beside it.
2. Select the **Response format version** and attach the bank’s response CSV. The response file carries the bank’s outcomes. The downloaded payment CSV carries the original instructions.
3. Click **Validate and preview**. Review the matched, unmatched, invalid, and duplicate counts. Check the reported outcomes and amounts.
4. Click **Confirm import**. The panel shows **Response imported** and saves the import in its history. Use **Done** to close the panel.

If matching changes before confirmation, validate and preview again. Review the updated results before confirming.

## 4. Verify each settlement

1. Sign in as the independent Finance reviewer. Go to **Payroll → Reconciliation → Employees** and select the same payroll run.
2. Open an employee’s **Payment History**. Under **Bank response evidence**, find the entry marked **Awaiting review** and click **Review settlement**. Use this action to link the settlement to its imported response.
3. Verify the actual amount and transaction reference against the supporting evidence. Enter the reason and attach a PDF, PNG, or JPEG up to 5 MB, or choose **Use a reference instead** and enter the supporting evidence reference.
4. Check the verification statement and click **Confirm verified settlement**.
5. Check for **Verified** on the response and confirm that **Outstanding** decreased by the verified amount. A fully settled employee shows **₱0.00**. A partial settlement leaves the remaining amount outstanding.
6. To retrieve the supporting attachment later, open the verified response via **View evidence**.

## 5. Resolve exceptions and finish

| Situation                                                   | What to do                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unmatched, invalid, duplicate, or competing response        | Check **Reconciliation → Exceptions → Bank response exceptions**. Compare the row with the exact export and bank evidence before recording a correction or decision.                                                   |
| Failed or rejected transfer                                 | In **Other review actions**, use **Verify no transfer**. Reopen **View evidence**, choose **Release reservation**, and confirm that no transfer is outstanding before preparing a replacement.                         |
| Returned payment linked to a verified settlement            | Use **Review linked reversal**. Once verified, the reversal restores the applicable outstanding amount.                                                                                                                |
| Return received before the original settlement was verified | Verify the original payment. Preview the same bank response CSV against the same export and choose **Confirm return revalidation**. An independent reviewer can then use **Review linked reversal** in Reconciliation. |
| Partial payment                                             | Verify the amount supported by the evidence and review what remains outstanding before arranging another transfer.                                                                                                     |

The run’s bank payout reconciliation is finished when each instruction has a reviewed outcome, all intended payments are accounted for, and any exceptions or unused reservations have been resolved. Check **Billing & Finance → Reports → Payroll Report** and **Cash Planning** for the updated balances. The settlement feeds those views directly.

## Local test walkthrough

1. Start the local bank-test preview against `nexus_dev` and choose a test payroll batch with synthetic BPI destinations.
2. Generate and download the **TEST-ONLY** export. Keep it in the local test workflow.
3. Create a synthetic bank response CSV for that specific export using the configured response format. Use the instruction references from that export and supply the matching test amounts, dates, response codes, and transaction references.
4. Import it through the matching export and check that the expected rows match. For a 22-employee test where every row is expected to match, the preview should show 22 rows and 22 matched.
5. Switch to the independent Payroll reviewer. Confirm one matched response using synthetic supporting evidence, then check **Verified**, the outstanding balance, and the saved attachment. Review the other rows to complete the batch test.

The synthetic BPI settlement exception applies to **TEST-ONLY** exports in development against local `nexus_dev`. Verification in this walkthrough records a settlement in the local test ledger.
