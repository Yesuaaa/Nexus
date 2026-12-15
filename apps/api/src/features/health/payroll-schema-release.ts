// Only this reviewed rollout can be absent or in progress while the API serves
// core traffic. Future migrations are required unless explicitly staged.
export const payrollReleaseMigrations = new Set([
  "20261207235900_private_payroll_table_defaults",
  "20261208000000_payroll_phase_one_evidence",
  "20261208010000_payroll_transition_adjustment",
  "20261208020000_payroll_allowance_rules",
  "20261208030000_payroll_recurring_deduction_rules",
  "20261208040000_payroll_deduction_collections",
  "20261208050000_payroll_deduction_carry_forward",
  "20261208060000_payroll_employee_loans",
  "20261208070000_payroll_employee_loan_changes",
  "20261208080000_payroll_statutory_contributions",
  "20261208090000_payroll_withholding_tax",
  "20261208100000_payroll_agency_remittances",
  "20261209120000_payroll_benefit_entitlements",
  "20261209140000_payroll_final_pay",
  "20261209160000_payroll_form_2316_history",
  "20261209180000_payroll_independent_benefit_release",
  "20261210120000_payroll_employee_destinations",
  "20261210130000_payroll_xendit_attempt_history",
  "20261210150000_payroll_premium_policy",
  "20261210160000_payroll_work_classification",
  "20261210170000_payroll_premium_thresholds",
  "20261210180000_payroll_premium_evidence",
  "20261211120000_payroll_other_earnings",
  "20261211140000_payroll_hourly_statutory_basis",
  "20261211160000_payroll_premium_claim_validation",
  "20261211170000_payroll_premium_earning_component",
  "20261211180000_payroll_premium_treatment_rules",
  "20261211190000_hourly_premium_basis_review",
  "20261211200000_payroll_private_tables",
])

export const newPayrollModels = new Set([
  "PayrollAgencyObligation",
  "PayrollAgencyRemittance",
  "PayrollAllowanceClaim",
  "PayrollBenefitClaim",
  "PayrollBenefitInput",
  "PayrollDeductionCarryForward",
  "PayrollDeductionEvidence",
  "PayrollDeductionInstallment",
  "PayrollDeductionSlot",
  "PayrollDestinationEvent",
  "PayrollEmployeeDestination",
  "PayrollEmployeeLoan",
  "PayrollEmployeeLoanChange",
  "PayrollEmployeeLoanStop",
  "PayrollEmploymentPeriod",
  "PayrollFinalPayClaim",
  "PayrollFinalPayInput",
  "PayrollForm2316Event",
  "PayrollHolidayCoverage",
  "PayrollHolidayRevision",
  "PayrollHourlyPremiumBasisReview",
  "PayrollLoanInstallment",
  "PayrollLoanInstallmentReplacement",
  "PayrollPremiumClaim",
  "PayrollPremiumEligibilityAssignment",
  "PayrollPremiumEligibilityProfile",
  "PayrollPremiumEvidence",
  "PayrollPremiumPolicy",
  "PayrollPremiumRate",
  "PayrollStatutoryBasis",
  "PayrollStatutoryClaim",
  "PayrollStatutoryObligation",
  "PayrollTaxInput",
  "PayrollTaxSnapshot",
  "PayrollVerifiedSettlement",
  "PayrollXenditAttempt",
  "PayrollXenditWebhookEvent",
])

export const newPayrollColumns: Readonly<
  Partial<Record<string, readonly string[]>>
> = {
  CompensationComponent: [
    "allowanceAllocation",
    "allowanceBasis",
    "allowanceLineageId",
    "allowanceProration",
    "deductionLineageId",
    "deductionRule",
  ],
  PayrollPeriod: ["isBenefitRelease", "isTransitionAdjustment"],
  PayrollRun: ["transitionTargetRunId"],
  WorkflowNotification: ["payrollDestinationId"],
}

export const newPayrollEnums = new Set([
  "AllowanceAmountBasis",
  "AllowanceCutoffAllocation",
  "AllowanceProration",
  "PayrollDeductionEvidenceKind",
  "PayrollEmployeeLoanKind",
])

export const newPayrollEnumLabels: Readonly<
  Partial<Record<string, readonly string[]>>
> = {
  PayrollRunItemComponentType: ["PREMIUM_EARNING"],
  WorkforceManagementSubject: [
    "PAYROLL_EMPLOYMENT_PERIOD",
    "PAYROLL_VERIFIED_SETTLEMENT",
  ],
}
