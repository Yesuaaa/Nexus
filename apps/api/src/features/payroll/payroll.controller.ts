import {
  listPayrollBenefits,
  listEmployeePayrollBenefits,
  recordPayrollBenefit,
  readPayrollBenefitEvidence,
} from "./payroll-benefits.js"
import { listBenefitInstallments } from "./payroll-benefit-installments.js"
import { listFinalPay, recordFinalPay } from "./payroll-final-pay.js"
import { terminationForm2316 } from "./payroll-form-2316.js"
import { serializePayrollExport } from "./payroll-report-export.js"
import {
  readPayrollReadiness,
  readPayrollAudit,
} from "./payroll-administration.service.js"
import {
  payrollReportFilters,
  readPayrollReport,
  payrollReportCsv,
} from "./payroll-reports.service.js"
import { readPayrollOverview } from "./payroll-overview.service.js"
import { createManagementOperation } from "../../shared/management-history.js"
import {
  readReconciliation,
  recordReconciliationExceptions,
  decideReconciliationException,
  readExceptionDecisions,
  readReconciliationPayoutHistory,
} from "./payroll-reconciliation.service.js"
import { disbursementsRouter } from "./payroll-disbursements.controller.js"
import { bankResponsesRouter } from "./payroll-bank-responses.controller.js"
import { adminDestinationsRouter } from "./payroll-destinations.controller.js"
import { Router } from "express"
import {
  PayrollFrequency,
  PayrollPayType,
  PayrollRunStatus,
  PayrollSandboxDestinationKind,
} from "../../generated/prisma/client.js"
import { fail, mapPrismaErrors } from "../../shared/http-error.js"
import { parsePage } from "../../shared/query/pagination.js"
import { parseQueryString } from "../../shared/query-helpers.js"
import { isRecordId, recordIdParam } from "../../shared/validation.js"
import { requireAuth, requirePermission } from "../auth/auth.middleware.js"
import { requireAdminPage } from "../auth/admin-page.middleware.js"
import { Permission } from "../auth/auth.permissions.js"
import {
  validateCompensationVersion,
  validatePayrollConfiguration,
} from "./payroll.schema.js"
import { payrollService } from "./payroll.service.js"
import {
  listEmploymentPeriods,
  listVerifiedPayrollSettlements,
  readPayrollSettlementEvidence,
  verifyEmploymentPeriod,
  verifyPayrollSettlement,
} from "./payroll-phase-one-evidence.js"
import { payrollRunsService } from "./payroll-runs.service.js"
import {
  createEmployeeLoan,
  listEmployeeLoans,
  stopEmployeeLoan,
  changeEmployeeLoan,
} from "./payroll-employee-loans.js"
import {
  listStatutoryBases,
  recordStatutoryBasis,
  reviewHourlyPremiumBasis,
} from "./payroll-statutory-contributions.js"
import {
  listWithholdingInputs,
  recordWithholdingInputs,
} from "./payroll-withholding-tax.js"
import {
  listDeductionInstallments,
  recordDeductionEvidence,
  requestDeductionCarryForward,
  listCarryForwardTargets,
  releaseDeductionCarryForward,
} from "./payroll-deduction-ledger.js"
import { isPayrollSimulatorEnabled } from "./payroll-simulator.js"
import { livePayrollDisbursements } from "./payroll-xendit-payout.js"
import {
  advancePremiumPolicy,
  createPremiumPolicy,
  listPremiumPolicies,
} from "./payroll-premium-policy.js"
import {
  listEligibility,
  createEligibilityProfile,
  assignEligibility,
  listHolidays,
  saveHoliday,
  confirmHolidayCoverage,
  resolveEmployeeInterval,
} from "./payroll-classification-management.js"
import {
  readPayrollPreferences,
  updatePayrollPreferences,
} from "./payroll-preferences.js"
import {
  validatePayrollPeriodGeneration,
  validatePayrollPeriodFreeze,
  validatePayrollRunCreation,
} from "./payroll-runs.schema.js"

import { payrollDocumentsRouter } from "./payroll-documents.controller.js"
import {
  listPayrollRemittances,
  recordAgencyRemittance,
} from "./payroll-agency-obligations.js"

export const payrollRouter = Router()
payrollRouter.use(requireAuth, guardAdminPages(payrollPageGrants))
payrollRouter.use(
  payrollDocumentsRouter,
  adminDestinationsRouter,
  bankResponsesRouter,
  disbursementsRouter,
)

payrollRouter.get(
  "/reports",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    if (page === null) fail(400, "Invalid report page")
    response.set("Cache-Control", "no-store")
    response.json(
      await readPayrollReport(payrollReportFilters(request.query), page),
    )
  },
)

payrollRouter.get(
  "/reports/export",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const filters = payrollReportFilters(request.query)
    const format = request.query.format
    if (format !== undefined && format !== "csv" && format !== "xlsx")
      fail(400, "Choose CSV or Excel")
    const report = await readPayrollReport(
      filters,
      1,
      true,
      format !== undefined &&
        !(
          filters.dashboard &&
          filters.kind !== "summary" &&
          filters.kind !== "remittances"
        ),
    )
    response.set("Cache-Control", "private, no-store")
    if (format === undefined) {
      response.attachment("payroll-" + filters.kind + ".csv")
      response.type("text/csv; charset=utf-8").send(
        payrollReportCsv(
          [...report.columns, "Payroll reference"],
          report.rows.map(({ cells, runReference }) => ({
            cells: [...cells, runReference ?? ""],
          })),
        ),
      )
      return
    }
    const file = serializePayrollExport(filters, report, format)
    response.attachment(file.filename).type(file.type).send(file.content)
  },
)

payrollRouter.get(
  "/overview",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const range = request.query.periods ?? "6"
    if (range !== "3" && range !== "6" && range !== "12")
      fail(400, "Select 3, 6, or 12 payroll periods")
    response.set("Cache-Control", "no-store")
    response.json(await readPayrollOverview(Number(range)))
  },
)

payrollRouter.get(
  "/periods/current",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) =>
    response.json(await payrollRunsService.currentPeriod()),
)

payrollRouter.get(
  "/periods",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    const year = parseQueryString(request.query.year)
    if (
      page === null ||
      year === null ||
      (year !== "" && !/^\d{4}$/.test(year)) ||
      (year !== "" && (Number(year) < 1900 || Number(year) > 9999))
    )
      return response
        .status(400)
        .json({ error: "Invalid payroll period filters" })
    return response.json(
      await payrollRunsService.listPeriods({
        page,
        year: year ? Number(year) : null,
      }),
    )
  },
)

payrollRouter.post(
  "/periods",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const parsed = validatePayrollPeriodGeneration(request.body)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    return response
      .status(201)
      .json(
        await payrollRunsService.generatePeriods(
          request.auth!,
          parsed.value.year,
        ),
      )
  },
)

for (const action of ["freeze", "reopen"] as const) {
  payrollRouter.post(
    "/periods/:periodId/" + action,
    requirePermission(Permission.PAYROLL_MANAGE),
    async (request, response) => {
      const periodId = String(request.params.periodId)
      if (!isRecordId(periodId)) fail(400, "Choose a valid payroll period")
      const parsed = validatePayrollPeriodFreeze(request.body)
      if ("error" in parsed) fail(400, parsed.error)
      response.json(
        await payrollRunsService.changePeriodFreeze(
          request.auth!,
          periodId,
          action,
          parsed.value.reason,
        ),
      )
    },
  )
}

payrollRouter.get(
  ["/runs", "/approvals"],
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    const search = parseQueryString(request.query.search)
    const status = parseQueryString(request.query.status)
    const frequency = parseQueryString(request.query.frequency)
    if (
      Object.keys(request.query).some((key) =>
        /^(page|search|status|frequency)\[/.test(key),
      ) ||
      page === null ||
      search === null ||
      status === null ||
      frequency === null ||
      search.length > 100 ||
      (status !== "" &&
        !Object.values(PayrollRunStatus).includes(
          status as PayrollRunStatus,
        )) ||
      (frequency !== "" &&
        !Object.values(PayrollFrequency).includes(
          frequency as PayrollFrequency,
        ))
    )
      return response.status(400).json({ error: "Invalid payroll run filters" })
    return response.json(
      await payrollRunsService.listRuns({
        page,
        search,
        status: status as "" | PayrollRunStatus,
        approvals: /^\/approvals\/?$/i.test(request.path),
        frequency: frequency as "" | "MONTHLY" | "SEMI_MONTHLY",
      }),
    )
  },
)

payrollRouter.post(
  "/runs",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const parsed = validatePayrollRunCreation(request.body)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    return response
      .status(201)
      .json(
        await payrollRunsService.createRun(
          request.auth!,
          parsed.value.periodId,
        ),
      )
  },
)

payrollRouter.post(
  "/runs/december-benefit-release",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await payrollRunsService.createDecemberRelease(
          request.auth!,
          request.body?.verifiedThrough,
        ),
      )
  },
)

payrollRouter.param("runId", recordIdParam("Invalid payroll run reference"))

payrollRouter.get(
  "/runs/:runId/reconciliation/transition-adjustment",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.json(
      await payrollRunsService.getTransitionAdjustment(
        String(request.params.runId),
      ),
    )
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/transition-adjustment",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.json(
      await payrollRunsService.prepareTransitionAdjustment(
        request.auth!,
        String(request.params.runId),
      ),
    )
  },
)

payrollRouter.get(
  "/runs/:runId/reconciliation",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    const exceptionPage = parsePage(request.query.exceptionPage)
    const search = parseQueryString(request.query.search)
    const payoutStatus = parseQueryString(request.query.payoutStatus)
    const category = parseQueryString(request.query.category)
    const observation = parseQueryString(request.query.observation)
    const source = parseQueryString(request.query.source)
    const lifecycle = parseQueryString(request.query.lifecycle)
    if (
      page === null ||
      exceptionPage === null ||
      search === null ||
      search.length > 200 ||
      payoutStatus === null ||
      ![
        "",
        "SUCCEEDED",
        "PENDING",
        "PROCESSING",
        "UNCERTAIN",
        "REVERSED",
        "FAILED",
        "MATCHED",
        "EXCEPTION",
        "NOT_STARTED",
      ].includes(payoutStatus) ||
      category === null ||
      ![
        "",
        "AMOUNT_MISMATCH",
        "MISSING_PAYOUT_RECORD",
        "FAILED_PAYOUT",
        "UNMATCHED_PAYOUT",
        "DUPLICATE_PAYOUT",
        "PROVIDER_CONFLICT",
        "UNCERTAIN_PAYOUT",
        "REVERSED_PAYOUT",
        "TAX_PAYMENT_PERIOD_MISMATCH",
      ].includes(category) ||
      observation === null ||
      !["", "CURRENT", "HISTORICAL"].includes(observation) ||
      source === null ||
      !["", "LOCAL_SIMULATOR", "XENDIT_TEST", "UNKNOWN"].includes(source) ||
      lifecycle === null ||
      !["", "OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"].includes(lifecycle)
    )
      fail(400, "Invalid reconciliation filters")
    response.set("Cache-Control", "no-store")
    response.json(
      await readReconciliation(
        String(request.params.runId),
        page,
        exceptionPage,
        { search, payoutStatus, category, observation, source, lifecycle },
      ),
    )
  },
)

payrollRouter.get(
  "/runs/:runId/reconciliation/employees/:payrollItemId/history",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "no-store")
    response.json(
      await readReconciliationPayoutHistory(
        String(request.params.runId),
        String(request.params.payrollItemId),
      ),
    )
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/observations",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "no-store")
    response.json({
      observed: await recordReconciliationExceptions(
        String(request.params.runId),
        createManagementOperation(request.auth!),
      ),
    })
  },
)
payrollRouter.get(
  "/runs/:runId/reconciliation/exceptions/:category/:subjectId/decisions",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "no-store")
    response.json(
      await readExceptionDecisions(
        String(request.params.runId),
        String(request.params.category),
        String(request.params.subjectId),
      ),
    )
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/decisions",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "no-store")
    response.json(
      await decideReconciliationException(
        String(request.params.runId),
        request.body,
        createManagementOperation(request.auth!),
      ),
    )
  },
)

payrollRouter.param("itemId", recordIdParam("Invalid payroll item reference"))

payrollRouter.get(
  "/runs/:runId/items/:itemId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) =>
    response.json(
      await payrollRunsService.getItem(
        String(request.params.runId),
        String(request.params.itemId),
      ),
    ),
)

payrollRouter.get(
  "/runs/:runId/items",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    const search = parseQueryString(request.query.search)
    const calculationId = parseQueryString(request.query.calculationId)
    if (
      page === null ||
      search === null ||
      calculationId === null ||
      search.length > 100 ||
      (calculationId !== "" && !isRecordId(calculationId))
    )
      return response
        .status(400)
        .json({ error: "Invalid payroll item filters" })
    return response.json(
      await payrollRunsService.listItems({
        runId: String(request.params.runId),
        page,
        search,
        calculationId,
      }),
    )
  },
)

payrollRouter.post(
  "/runs/:runId/calculate",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) =>
    response.json(
      await payrollRunsService.calculateRun(
        request.auth!,
        String(request.params.runId),
      ),
    ),
)

payrollRouter.get(
  "/runs/:runId/approval-history",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const run = await payrollRunsService.getRun(String(request.params.runId))
    return response.json(
      run.calculationHistory.flatMap((revision) =>
        revision.approvalEvents.map((event) => ({
          ...event,
          revision: revision.revision,
        })),
      ),
    )
  },
)

for (const action of ["submit", "approve", "reject"] as const) {
  payrollRouter.post(
    "/runs/:runId/" + action,
    requirePermission(Permission.PAYROLL_MANAGE),
    async (request, response) => {
      const calculationId = request.body?.calculationId
      const reason =
        typeof request.body?.reason === "string"
          ? request.body.reason.trim()
          : ""
      if (typeof calculationId !== "string" || !isRecordId(calculationId))
        return response
          .status(400)
          .json({ error: "A valid calculation revision is required" })
      if (action === "reject" && (reason.length < 5 || reason.length > 500))
        return response.status(400).json({
          error: "Enter a rejection reason between 5 and 500 characters",
        })
      return response.json(
        await payrollRunsService.transitionApproval(
          request.auth!,
          String(request.params.runId),
          calculationId,
          action,
          action === "reject" ? reason : undefined,
        ),
      )
    },
  )
}
payrollRouter.patch(
  "/runs/:runId/payment-schedule",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    if (request.auth!.user.role !== "ADMIN")
      fail(403, "Payroll management access is required")
    response.json(
      await payrollRunsService.updatePaymentSchedule(
        request.auth!,
        String(request.params.runId),
        request.body ?? {},
      ),
    )
  },
)

payrollRouter.get(
  "/runs/:runId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) =>
    response.json(
      await payrollRunsService.getRun(String(request.params.runId)),
    ),
)

payrollRouter.get(
  "/compensation",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const search = parseQueryString(request.query.search)
    const departmentId = parseQueryString(request.query.departmentId)
    const payType = parseQueryString(request.query.payType)
    const status = parseQueryString(request.query.status)
    const page = parsePage(request.query.page)
    const allowedStatus = [
      "",
      "CONFIGURED",
      "NOT_CONFIGURED",
      "FUTURE_REVISION",
    ]
    if (
      search === null ||
      departmentId === null ||
      payType === null ||
      status === null ||
      search.length > 100 ||
      (departmentId && !isRecordId(departmentId)) ||
      (payType &&
        !Object.values(PayrollPayType).includes(payType as PayrollPayType)) ||
      !allowedStatus.includes(status) ||
      page === null
    )
      return response
        .status(400)
        .json({ error: "Invalid compensation filters" })

    return response.json(
      await payrollService.listCompensation({
        search,
        departmentId,
        payType: payType as PayrollPayType | "",
        status: status as
          "CONFIGURED" | "NOT_CONFIGURED" | "FUTURE_REVISION" | "",
        page,
      }),
    )
  },
)

payrollRouter.param("employeeId", recordIdParam("Invalid employee reference"))
payrollRouter.get(
  "/compensation/:employeeId/employment-periods",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.json({
      rows: await listEmploymentPeriods(String(request.params.employeeId)),
    })
  },
)
payrollRouter.post(
  "/compensation/:employeeId/employment-periods",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await verifyEmploymentPeriod(
          request.auth!,
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)
payrollRouter.get(
  "/runs/:runId/reconciliation/deductions",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listDeductionInstallments(String(request.params.runId)),
    })
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/deductions/carry-forward",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await requestDeductionCarryForward(
          request.auth!,
          String(request.params.runId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/runs/:runId/reconciliation/deductions/carry-forward",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const installmentId = request.query.installmentId
    if (!isRecordId(installmentId)) fail(400, "Select a deduction installment.")
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listCarryForwardTargets(
        String(request.params.runId),
        installmentId,
      ),
    })
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/deductions/carry-forward/:allocationId/release",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const allocationId = request.params.allocationId
    if (!isRecordId(allocationId))
      fail(400, "Select a carry-forward allocation.")
    response.json(
      await releaseDeductionCarryForward(
        request.auth!,
        String(request.params.runId),
        allocationId,
      ),
    )
  },
)

payrollRouter.post(
  "/runs/:runId/reconciliation/deductions",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await recordDeductionEvidence(
          request.auth!,
          String(request.params.runId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/runs/:runId/reconciliation/remittances",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listPayrollRemittances(String(request.params.runId)),
    })
  },
)
payrollRouter.post(
  "/runs/:runId/reconciliation/remittances",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await recordAgencyRemittance(
          request.auth!,
          String(request.params.runId),
          request.body,
        ),
      )
  },
)
payrollRouter.get(
  "/runs/:runId/reconciliation/verified-settlements",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.json({
      rows: await listVerifiedPayrollSettlements(String(request.params.runId)),
    })
  },
)
payrollRouter.get(
  "/runs/:runId/reconciliation/verified-settlements/:settlementId/evidence",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const file = await readPayrollSettlementEvidence(
      String(request.params.runId),
      String(request.params.settlementId),
    )
    response.set("Cache-Control", "private, no-store")
    response.set("X-Content-Type-Options", "nosniff")
    response
      .attachment(file.name)
      .type(file.mimeType)
      .send(Buffer.from(file.data))
  },
)
payrollRouter.post(
  "/runs/:runId/reconciliation/verified-settlements",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await verifyPayrollSettlement(
          request.auth!,
          String(request.params.runId),
          request.body,
        ),
      )
  },
)
payrollRouter.get(
  "/compensation/:employeeId/loans",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listEmployeeLoans(String(request.params.employeeId)),
    })
  },
)

payrollRouter.post(
  "/compensation/:employeeId/loans",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await createEmployeeLoan(
          request.auth!,
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)

payrollRouter.post(
  "/compensation/:employeeId/loans/:loanId/stop",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const loanId = request.params.loanId
    if (!isRecordId(loanId)) fail(400, "Select an employee loan.")
    response
      .status(201)
      .json(
        await stopEmployeeLoan(
          request.auth!,
          String(request.params.employeeId),
          loanId,
          request.body,
        ),
      )
  },
)

payrollRouter.post(
  "/compensation/:employeeId/loans/:loanId/changes",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const { loanId } = request.params
    if (!isRecordId(loanId)) fail(400, "Select an employee loan.")
    response
      .status(201)
      .json(
        await changeEmployeeLoan(
          request.auth!,
          String(request.params.employeeId),
          loanId,
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/compensation/:employeeId/benefit-installments",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      installments: await listBenefitInstallments(
        String(request.params.employeeId),
      ),
    })
  },
)

payrollRouter.get(
  "/runs/:runId/form-2316/:employeeId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(
      await terminationForm2316(
        String(request.params.runId),
        String(request.params.employeeId),
      ),
    )
  },
)
payrollRouter.post(
  "/runs/:runId/form-2316/:employeeId",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.status(201).json(
      await terminationForm2316(
        String(request.params.runId),
        String(request.params.employeeId),
        {
          actorId: request.auth!.user.id,
          body: request.body,
        },
      ),
    )
  },
)

payrollRouter.get(
  "/runs/:runId/final-pay/:employeeId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listFinalPay(
        String(request.params.runId),
        String(request.params.employeeId),
      ),
    })
  },
)
payrollRouter.post(
  "/runs/:runId/final-pay/:employeeId",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await recordFinalPay(
          request.auth!.user.id,
          String(request.params.runId),
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/runs/:runId/benefits/:employeeId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listPayrollBenefits(
        String(request.params.runId),
        String(request.params.employeeId),
      ),
    })
  },
)

payrollRouter.get(
  "/runs/:runId/benefits/:employeeId/evidence/:fileId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const file = await readPayrollBenefitEvidence(
      String(request.params.runId),
      String(request.params.employeeId),
      String(request.params.fileId),
    )
    response.set("Cache-Control", "private, no-store")
    response.set("X-Content-Type-Options", "nosniff")
    response
      .attachment(file.name)
      .type(file.mimeType)
      .send(Buffer.from(file.data))
  },
)

payrollRouter.post(
  "/runs/:runId/benefits/:employeeId",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await recordPayrollBenefit(
          request.auth!.user.id,
          String(request.params.runId),
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/runs/:runId/withholding-inputs/:employeeId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listWithholdingInputs(
        String(request.params.runId),
        String(request.params.employeeId),
      ),
    })
  },
)

payrollRouter.post(
  "/runs/:runId/withholding-inputs/:employeeId",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await recordWithholdingInputs(
          request.auth!,
          String(request.params.runId),
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/compensation/:employeeId/statutory-bases",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json({
      rows: await listStatutoryBases(String(request.params.employeeId)),
    })
  },
)

payrollRouter.post(
  "/compensation/:employeeId/statutory-bases",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await recordStatutoryBasis(
          request.auth!,
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)

payrollRouter.post(
  "/compensation/:employeeId/statutory-bases/:basisId/premium-review",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response
      .status(201)
      .json(
        await reviewHourlyPremiumBasis(
          request.auth!,
          String(request.params.employeeId),
          String(request.params.basisId),
          request.body,
        ),
      )
  },
)

payrollRouter.get(
  "/compensation/:employeeId/history",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) =>
    response.json(
      await payrollService.getCompensationHistory(
        String(request.params.employeeId),
      ),
    ),
)
payrollRouter.get(
  "/compensation/:employeeId/additional-earnings",
  requirePermission(Permission.PAYROLL_READ),
  requireAdminPage("payroll-runs", "read"),
  async (request, response) => {
    const page = parsePage(request.query.page)
    if (page === null)
      return response.status(400).json({ error: "Invalid page" })
    response.set("Cache-Control", "private, no-store")
    return response.json(
      await listEmployeePayrollBenefits(
        String(request.params.employeeId),
        page,
      ),
    )
  },
)
payrollRouter.get(
  "/compensation/:employeeId",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) =>
    response.json(
      await payrollService.getEmployeeCompensation(
        String(request.params.employeeId),
      ),
    ),
)
payrollRouter.post(
  "/compensation/:employeeId/preview",
  requirePermission(Permission.PAYROLL_MANAGE),
  requireAdminPage("payroll-runs", "read"),
  async (request, response) => {
    const body = request.body
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      !isRecordId(body.runId)
    )
      return response.status(400).json({ error: "Choose a valid payroll run." })
    const parsed = validateCompensationVersion(body.proposed)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    response.set("Cache-Control", "private, no-store")
    return response.json(
      await payrollRunsService.calculateRun(request.auth!, body.runId, {
        employeeId: String(request.params.employeeId),
        proposed: parsed.value,
      }),
    )
  },
)
payrollRouter.post(
  "/compensation/:employeeId/versions",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const parsed = validateCompensationVersion(request.body)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    return response
      .status(201)
      .json(
        await payrollService.createCompensationVersion(
          request.auth!,
          String(request.params.employeeId),
          parsed.value,
        ),
      )
  },
)

payrollRouter.get(
  "/settings/readiness",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(await readPayrollReadiness())
  },
)

payrollRouter.get(
  "/settings/premium-policies",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(await listPremiumPolicies())
  },
)
payrollRouter.get(
  "/settings/eligibility",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(await listEligibility())
  },
)
payrollRouter.post(
  "/settings/eligibility/profiles",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(await createEligibilityProfile(request.auth!, request.body))
  },
)
payrollRouter.post(
  "/settings/eligibility/employees/:employeeId",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(
        await assignEligibility(
          request.auth!,
          String(request.params.employeeId),
          request.body,
        ),
      )
  },
)
payrollRouter.get(
  "/settings/holidays",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(await listHolidays())
  },
)
payrollRouter.post(
  "/settings/holidays",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response.status(201).json(await saveHoliday(request.auth!, request.body))
  },
)
payrollRouter.post(
  "/settings/holidays/coverage",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(await confirmHolidayCoverage(request.auth!, request.body))
  },
)
payrollRouter.get(
  "/settings/work-classification",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    response.set("Cache-Control", "private, no-store")
    response.json(
      await resolveEmployeeInterval(
        String(request.query.employeeId ?? ""),
        new Date(String(request.query.start ?? "")),
        new Date(String(request.query.end ?? "")),
      ),
    )
  },
)
payrollRouter.post(
  "/settings/premium-policies",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    response
      .status(201)
      .json(await createPremiumPolicy(request.auth!, request.body))
  },
)
for (const action of ["review", "activate"] as const) {
  payrollRouter.post(
    `/settings/premium-policies/:policyId/${action}`,
    requirePermission(Permission.PAYROLL_MANAGE),
    async (request, response) => {
      response.json(
        await advancePremiumPolicy(
          request.auth!,
          String(request.params.policyId),
          action,
        ),
      )
    },
  )
}

payrollRouter.get(
  "/settings/audit",
  requirePermission(Permission.PAYROLL_READ),
  async (request, response) => {
    const page = parsePage(request.query.page)
    if (page === null) fail(400, "Invalid audit page")
    response.set("Cache-Control", "private, no-store")
    response.json(await readPayrollAudit(page, request.query.subject))
  },
)
payrollRouter.get(
  "/settings/history",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) =>
    response.json(await payrollService.getPayrollSettingsHistory()),
)
payrollRouter.get(
  "/settings",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) =>
    response.json({
      ...(await payrollService.getPayrollSettings()),
      capabilities: {
        simulatorEnabled: isPayrollSimulatorEnabled(),
        liveDisbursementsEnabled: livePayrollDisbursements.enabled,
        sandboxDestinationKinds: Object.values(PayrollSandboxDestinationKind),
      },
    }),
)
payrollRouter.post(
  "/settings/versions",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) => {
    const parsed = validatePayrollConfiguration(request.body)
    if ("error" in parsed)
      return response.status(400).json({ error: parsed.error })
    return response
      .status(201)
      .json(
        await payrollService.createPayrollConfiguration(
          request.auth!,
          parsed.value,
        ),
      )
  },
)

payrollRouter.get(
  "/settings/preferences",
  requirePermission(Permission.PAYROLL_READ),
  async (_request, response) => {
    response.set("Cache-Control", "private, no-store")
    return response.json(await readPayrollPreferences())
  },
)
payrollRouter.put(
  "/settings/preferences",
  requirePermission(Permission.PAYROLL_MANAGE),
  async (request, response) =>
    response.json(await updatePayrollPreferences(request.auth!, request.body)),
)

payrollRouter.use(
  mapPrismaErrors({
    P2034: {
      status: 409,
      message: "The effective date conflicts with another payroll version",
    },
  }),
)
import { guardAdminPages } from "../auth/admin-page.middleware.js"
import { payrollPageGrants } from "../auth/finance-page-access.js"
