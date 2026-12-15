"use client"

import { useRef, type ReactNode } from "react"
import Link from "next/link"
import { minutesAsHours } from "@/features/attendance/model/attendance"
import { Button } from "@/components/ui/button"
import { AccordionSection } from "@/components/ui/simple-accordion"
import { Alert } from "@/components/ui/alert"
import { useAsyncResource } from "@/lib/use-async-resource"
import { Pill } from "@/components/ui/pill"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import { formatPayrollDate } from "../../model/period-format"
import {
  getPayrollRunItem,
  type PayrollRunItem,
} from "../../api/payroll-runs-api"
import {
  itemStatusTone,
  itemStatusLabel,
  formatMoney,
  groupCalculationIssues,
} from "../../model/payroll-run-view"

function calculationIssueAction(code: string): {
  title: string
  message?: string
  destination?: "compensation" | "additional" | "employment"
} {
  if (code === "MONTHLY_RATE_REVISION_UNSUPPORTED")
    return {
      title: "Monthly base pay coverage",
      message:
        "Check the effective dates and rates. A genuine mid-month rate change requires an approved proration rule.",
      destination: "compensation",
    }
  if (code === "MONTHLY_PARTIAL_PERIOD_UNSUPPORTED")
    return {
      title: "Partial monthly period",
      message:
        "This run does not cover a full calendar month. A supported payroll period or approved proration rule is required.",
    }
  if (
    [
      "ALLOWANCE_EMPLOYMENT_UNVERIFIED",
      "DEDUCTION_EMPLOYMENT_UNVERIFIED",
      "EMPLOYMENT_HISTORY_UNVERIFIED",
    ].includes(code)
  )
    return {
      title: "Verified employment dates",
      message:
        "Payroll needs a verified employment period. Updating the employee profile’s start date does not record that verification.",
      destination: "employment",
    }
  if (code === "DEDUCTION_AUTHORIZATION_REQUIRED")
    return { title: "Deduction authorization", destination: "compensation" }
  if (code.startsWith("DEDUCTION_"))
    return { title: "Recurring deduction", destination: "compensation" }
  if (code.startsWith("ALLOWANCE_"))
    return { title: "Recurring allowance", destination: "compensation" }
  if (code === "FIXED_COMPONENT_ALLOCATION_UNSUPPORTED")
    return {
      title: "Recurring component allocation",
      destination: "compensation",
    }
  if (code.startsWith("COMPENSATION_"))
    return {
      title: "Compensation coverage and configuration",
      destination: "compensation",
    }
  if (code.includes("ATTENDANCE")) return { title: "Attendance evidence" }
  if (code.startsWith("PREMIUM_"))
    return { title: "Overtime and pay differential review" }
  if (code.startsWith("STATUTORY_"))
    return { title: "Statutory contribution review" }
  if (code.startsWith("WITHHOLDING_")) return { title: "Withholding review" }
  if (code.startsWith("BENEFIT_") || code.startsWith("FINAL_PAY_"))
    return { title: "Additional payroll evidence", destination: "additional" }
  return { title: "Calculation review" }
}

function calculationLineCategory(line: PayrollRunItem["components"][number]) {
  if (line.metadata?.benefitInputId) return "Bonuses and additional earnings"
  if (line.metadata?.employeeLoanId) return "Loan deductions"
  if (line.metadata?.withholdingTable) return "Withholding"
  switch (line.componentType) {
    case "BASE_EARNING":
      return "Base pay"
    case "ALLOWANCE":
      return "Recurring allowances"
    case "PREMIUM_EARNING":
      return "Overtime and pay differentials"
    case "DEDUCTION":
      if (line.metadata?.statutoryAgency) return "Statutory deductions"
      return line.metadata?.deductionLineageId
        ? "Recurring deductions"
        : "Other deductions"
    default:
      return "Additional earnings and other lines"
  }
}

export function PayrollItemBreakdown({
  item,
  runId,
  premiumCategory,
  runStatus,
  onReviewCompensation,
  additionalEvidence,
  revision,
  onRecalculate,
  onVerifyEmployment,
  employmentVerified,
}: {
  item: PayrollRunItem
  runId?: string | null
  premiumCategory?: "OVERTIME" | "HOLIDAY" | "REST_DAY" | "NIGHT"
  runStatus?: string
  onReviewCompensation?: (allowance?: string) => void
  additionalEvidence?: ReactNode
  revision?: number
  onRecalculate?: () => void
  onVerifyEmployment?: () => void
  employmentVerified?: boolean
}) {
  const { formatDateTime } = useDatePreferences()
  const details = useAsyncResource(
    (signal) => getPayrollRunItem(runId!, item.id, signal),
    [runId, item.id],
    {
      enabled: Boolean(runId),
      fallbackError: "Couldn't load premium evidence.",
    },
  )
  const premium =
    details.data?.id === item.id ? details.data.premiumEvidence?.evidence : null
  const payablePremium = item.components.some((component) => {
    if (
      component.componentType !== "PREMIUM_EARNING" ||
      component.status !== "CALCULATED" ||
      Number(component.amount) <= 0
    )
      return false
    const identity = String(component.metadata?.premiumIdentity ?? "")
    return (
      !premiumCategory ||
      (premiumCategory === "OVERTIME"
        ? ["OVERTIME", "ADDITIONAL_BASIC_COMPENSATION"].includes(identity)
        : premiumCategory === "HOLIDAY"
          ? identity.includes("HOLIDAY")
          : premiumCategory === "REST_DAY"
            ? identity === "REST_DAY_PREMIUM"
            : identity === "NIGHT_DIFFERENTIAL")
    )
  })
  const premiumSegments =
    premium?.segments.filter(
      (segment) =>
        !premiumCategory ||
        (premiumCategory === "OVERTIME"
          ? segment.timeKind === "OVERTIME" &&
            segment.classification === "ORDINARY"
          : premiumCategory === "HOLIDAY"
            ? segment.classification.includes("HOLIDAY") ||
              segment.classification.includes("SPECIAL") ||
              segment.classification.includes("DOUBLE_REGULAR")
            : premiumCategory === "REST_DAY"
              ? segment.classification.includes("REST")
              : segment.night),
    ) ?? []
  const matchingTreatments =
    premium?.classifiedEarnings?.filter(
      (earning) =>
        !premiumCategory ||
        premiumSegments.some(
          (segment) => segment.segmentId === earning.segmentId,
        ),
    ) ?? []
  const components = item.components.map((component) => ({
    ...component,
    metadata: component.metadata ?? {},
  }))
  const linesByCategory = new Map<string, typeof components>()
  for (const line of components) {
    const category = calculationLineCategory(line)
    const lines = linesByCategory.get(category) ?? []
    lines.push(line)
    linesByCategory.set(category, lines)
  }
  const benefitAllocations = components.find(
    ({ metadata }) => typeof metadata.benefitAllocations === "string",
  )?.metadata.benefitAllocations
  const allocations: { inputId: string; exempt: string; taxable: string }[] =
    typeof benefitAllocations === "string" ? JSON.parse(benefitAllocations) : []
  const workdays = item.attendanceSnapshot?.workdays ?? []
  const overtimeAdjustments = item.attendanceSnapshot?.overtimeAdjustments ?? []
  const expectedCount = item.attendanceSnapshot?.expectedWorkdays?.length ?? 0
  const recordedCount = workdays.length
  const evidenceRef = useRef<HTMLDivElement>(null)
  const blocks = groupCalculationIssues(item.blocks)
  const warnings = groupCalculationIssues(item.warnings)
  const firstVersion = item.compensationSnapshot[0]
  const sameMonthlyBase =
    item.compensationSnapshot.length > 1 &&
    item.compensationSnapshot.every(
      (version) =>
        version.payType === "MONTHLY" &&
        version.baseRate === firstVersion?.baseRate &&
        version.currency === firstVersion?.currency,
    )
  const hasDeductionPreview = components.some(
    ({ metadata, deduction }) =>
      typeof metadata.deductionLineageId === "string" && !deduction,
  )
  return (
    <SidePanelSection title={item.employeeName}>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={itemStatusTone(item.status)}>
          {itemStatusLabel(item.status)}
        </Pill>
        <span className="text-xs text-muted-foreground">
          {item.employeeNumber} ·{" "}
          {item.employmentType.replaceAll("_", " ").toLowerCase()}
        </span>
      </div>
      {!premiumCategory && (
        <>
          <Alert
            variant={item.status === "BLOCKED" ? "banner" : "info"}
            as="div"
          >
            <p className="m-0 font-semibold">
              {item.status === "BLOCKED"
                ? "Calculation blocked"
                : item.status === "REVIEW_REQUIRED"
                  ? "Calculation requires attention"
                  : "Calculation complete"}
              {revision !== undefined && (
                <span className="ms-2 font-normal">Revision {revision}</span>
              )}
            </p>
            {item.status !== "CALCULATED" && (
              <p className="mb-0 mt-1">
                Resolve the outstanding requirements and recalculate the payroll
                run to see updated results.
              </p>
            )}
          </Alert>
          {(blocks.length > 0 || warnings.length > 0) && (
            <SidePanelSection
              title={
                blocks.length
                  ? "Required actions and warnings"
                  : "Review warnings"
              }
            >
              <ul className="m-0 grid list-none gap-2 p-0">
                {[
                  ...blocks.map((issue) => ({ ...issue, blocking: true })),
                  ...warnings.map((issue) => ({ ...issue, blocking: false })),
                ].map((issue) => {
                  const allowanceVersions =
                    issue.code === "ALLOWANCE_MONTHLY_INCOMPATIBLE"
                      ? item.compensationSnapshot.flatMap((version) =>
                          version.components
                            .filter(
                              (line) =>
                                line.allowanceLineageId &&
                                issue.references.includes(
                                  line.allowanceLineageId,
                                ),
                            )
                            .map((line) => ({ version, line })),
                        )
                      : []
                  const incompatible = allowanceVersions.filter(
                    ({ line }) =>
                      line.allowanceBasis !== "MONTHLY" ||
                      line.allowanceAllocation !== "BOTH_CUTOFFS",
                  )
                  const historicalOnly =
                    incompatible.length > 0 &&
                    incompatible.every(({ version, line }) =>
                      allowanceVersions.some(
                        (later) =>
                          later.line.allowanceLineageId ===
                            line.allowanceLineageId &&
                          later.version.effectiveFrom > version.effectiveFrom &&
                          later.line.allowanceBasis === "MONTHLY" &&
                          later.line.allowanceAllocation === "BOTH_CUTOFFS" &&
                          !incompatible.some(
                            (entry) =>
                              entry.line.allowanceLineageId ===
                                line.allowanceLineageId &&
                              entry.version.effectiveFrom >
                                later.version.effectiveFrom,
                          ),
                      ),
                    )
                  const recalculateFirst =
                    sameMonthlyBase &&
                    issue.code === "MONTHLY_RATE_REVISION_UNSUPPORTED"
                  const action = recalculateFirst
                    ? {
                        title: "Monthly base pay coverage",
                        message: onRecalculate
                          ? "The saved revisions show the same monthly rate. Recalculate the run first. Review the effective dates if the new calculation still flags a coverage gap or overlap."
                          : "The saved revisions show the same monthly rate. This result reflects the coverage check on the saved calculation.",
                      }
                    : calculationIssueAction(issue.code)
                  const affected = components.filter(
                    ({ id, sourceId }) =>
                      issue.references.includes(id) ||
                      (sourceId && issue.references.includes(sourceId)),
                  )
                  return (
                    <li
                      key={`${issue.blocking}:${issue.key}`}
                      className="grid gap-2 rounded-lg border border-border p-3 text-sm leading-relaxed"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>{action.title}</strong>
                        <Pill tone={issue.blocking ? "danger" : "warning"}>
                          {issue.blocking ? "Blocking" : "Warning"}
                        </Pill>
                      </div>
                      <p className="m-0">{action.message ?? issue.message}</p>
                      {issue.code.startsWith("ATTENDANCE_") && (
                        <ul className="m-0 grid list-none gap-2 p-0 empty:hidden">
                          {issue.references
                            .filter((reference) =>
                              /^\d{4}-\d{2}-\d{2}$/.test(reference),
                            )
                            .map((date) => {
                              const hours = item.attendanceReviewHours?.find(
                                (entry) => entry.workDate === date,
                              )
                              const logs = new URLSearchParams({
                                employee: item.employeeId,
                                date,
                              })
                              const leave = new URLSearchParams({
                                employee: item.employeeNumber,
                                date,
                              })
                              return (
                                <li
                                  key={date}
                                  className="flex flex-wrap items-center gap-2"
                                >
                                  <strong>{formatPayrollDate(date)}</strong>
                                  {hours && (
                                    <span>
                                      {minutesAsHours(hours.expectedMinutes)} h
                                      expected ·{" "}
                                      {hours.recordedMilliseconds === null
                                        ? "Recorded hours unavailable"
                                        : minutesAsHours(
                                            hours.recordedMilliseconds / 60_000,
                                          ) + " h recorded"}
                                    </span>
                                  )}
                                  <Button asChild size="sm" variant="outline">
                                    <Link
                                      href={
                                        "/attendance/time-logs/records?" + logs
                                      }
                                    >
                                      Open time log
                                    </Link>
                                  </Button>
                                  {issue.code ===
                                    "ATTENDANCE_RECORD_MISSING" && (
                                    <Button asChild size="sm" variant="outline">
                                      <Link
                                        href={
                                          "/attendance/requests/leave?" + leave
                                        }
                                      >
                                        Find leave request
                                      </Link>
                                    </Button>
                                  )}
                                </li>
                              )
                            })}
                        </ul>
                      )}
                      {incompatible.length > 0 && (
                        <ul className="m-0 list-disc ps-4">
                          {incompatible.map(({ version, line }) => (
                            <li key={`${version.id}:${line.id}`}>
                              {line.name} ·{" "}
                              {formatPayrollDate(version.effectiveFrom)}
                              {version.effectiveTo &&
                              version.effectiveTo !== version.effectiveFrom
                                ? ` – ${formatPayrollDate(version.effectiveTo)}`
                                : !version.effectiveTo
                                  ? " onward"
                                  : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                      {historicalOnly && (
                        <p className="m-0 text-muted-foreground">
                          A later revision already has the monthly settings.
                          This run still includes earlier incompatible dates.
                          Fixing those dates requires a historical correction.
                        </p>
                      )}
                      {action.destination === "employment" &&
                        (employmentVerified ? (
                          <>
                            <p className="m-0 text-muted-foreground">
                              Employment verification saved. Recalculate to use
                              this evidence in a new calculation.
                            </p>
                            {onRecalculate && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="justify-self-start"
                                onClick={onRecalculate}
                              >
                                Recalculate with verified dates
                              </Button>
                            )}
                          </>
                        ) : (
                          onVerifyEmployment && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="justify-self-start"
                              onClick={onVerifyEmployment}
                            >
                              Verify employment dates
                            </Button>
                          )
                        ))}
                      {recalculateFirst && onRecalculate && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="justify-self-start"
                          onClick={onRecalculate}
                        >
                          Recalculate payroll run
                        </Button>
                      )}
                      {affected.length > 0 && (
                        <ul className="m-0 list-disc ps-4">
                          {affected.map((line) => (
                            <li key={line.id}>{line.name}</li>
                          ))}
                        </ul>
                      )}
                      {action.destination === "compensation" &&
                        !historicalOnly &&
                        onReviewCompensation && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="justify-self-start"
                            onClick={() =>
                              onReviewCompensation(
                                issue.code ===
                                  "ALLOWANCE_MONTHLY_INCOMPATIBLE" &&
                                  issue.references.length === 1
                                  ? issue.references[0]
                                  : undefined,
                              )
                            }
                          >
                            {issue.code === "ALLOWANCE_MONTHLY_INCOMPATIBLE" &&
                            issue.references.length === 1
                              ? "Review allowance settings"
                              : "Review compensation"}
                          </Button>
                        )}
                      {action.destination === "additional" &&
                        additionalEvidence && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="justify-self-start"
                            onClick={() => {
                              const disclosure =
                                evidenceRef.current?.querySelector("details")
                              if (disclosure) {
                                disclosure.open = true
                                disclosure.querySelector("summary")?.focus()
                              }
                            }}
                          >
                            Review additional evidence
                          </Button>
                        )}
                    </li>
                  )
                })}
              </ul>
            </SidePanelSection>
          )}
          <SidePanelSection title="Calculation summary">
            {item.status !== "CALCULATED" && (
              <p className="m-0 text-xs text-muted-foreground">
                Amounts shown are preliminary. A dash indicates an unavailable
                amount.
              </p>
            )}
            <DetailList layout="summary">
              <DetailItem label="Gross pay">
                {formatMoney(item.grossAmount)}
              </DetailItem>
              <DetailItem
                label={
                  hasDeductionPreview
                    ? "Proposed deductions"
                    : "Total deductions"
                }
              >
                {formatMoney(item.deductionsAmount)}
              </DetailItem>
              <DetailItem
                label={hasDeductionPreview ? "Projected net pay" : "Net pay"}
              >
                {formatMoney(item.netAmount)}
              </DetailItem>
            </DetailList>
          </SidePanelSection>
          <SidePanelSection title="Earnings and deductions">
            {!components.length && (
              <p className="m-0 text-xs text-muted-foreground">
                No calculation lines were produced.
              </p>
            )}
            {[...linesByCategory].map(([category, lines]) => (
              <div key={category}>
                <h4 className="mb-1 mt-0 text-xs font-semibold">{category}</h4>
                <DetailList>
                  {lines.map((line) => (
                    <DetailItem key={line.id} label={line.name}>
                      {line.status === "UNRESOLVED" || line.amount === null ? (
                        <Pill tone="warning">Unresolved</Pill>
                      ) : (
                        formatMoney(line.amount)
                      )}
                    </DetailItem>
                  ))}
                </DetailList>
              </div>
            ))}
          </SidePanelSection>
          <SidePanelSection
            title="Compensation history"
            action={
              onReviewCompensation && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onReviewCompensation()}
                >
                  View compensation
                </Button>
              )
            }
          >
            <DetailList>
              {item.compensationSnapshot.map((version) => (
                <DetailItem
                  key={version.id}
                  label={`${formatPayrollDate(version.effectiveFrom)} – ${version.effectiveTo ? formatPayrollDate(version.effectiveTo) : "Present"}`}
                >
                  {formatMoney(version.baseRate)} ·{" "}
                  {version.payType.toLowerCase()}
                </DetailItem>
              ))}
            </DetailList>
            {!item.compensationSnapshot.length && (
              <p className="m-0 text-xs text-muted-foreground">
                No compensation was recorded for this calculation.
              </p>
            )}
          </SidePanelSection>
          {(expectedCount > 0 ||
            recordedCount > 0 ||
            overtimeAdjustments.length > 0 ||
            item.compensationSnapshot.some(
              ({ payType }) => payType !== "MONTHLY",
            )) && (
            <SidePanelSection title="Attendance, overtime, and pay differentials">
              <p className="m-0 text-xs text-muted-foreground">
                {recordedCount} recorded of {expectedCount} scheduled workdays
                in this snapshot.
              </p>
            </SidePanelSection>
          )}
        </>
      )}
      {details.error && (
        <p role="status" className="m-0 text-xs text-muted-foreground">
          {details.error}
        </p>
      )}
      {premiumCategory &&
        runId &&
        !details.loading &&
        !details.error &&
        !premium && (
          <p className="m-0 text-xs text-muted-foreground">
            Premium evidence is unavailable for this saved calculation.
            Recalculate the run to review current evidence.
          </p>
        )}
      {premiumCategory && premium?.status === "NOT_APPLICABLE" && (
        <p className="m-0 text-xs text-muted-foreground">
          Overtime and pay differential evidence is not applicable in this saved
          calculation.
        </p>
      )}
      {premium && premium.status !== "NOT_APPLICABLE" && (
        <SidePanelSection title="Overtime and pay differential evidence">
          <p className="m-0 text-xs text-muted-foreground">
            {payablePremium
              ? "This calculation includes persisted premium earning components for this selection. Evidence may also contain other review estimates; payment is not confirmed here."
              : premiumCategory
                ? "No persisted premium component was found for this category. Other premium categories may be included in the calculation."
                : "These figures are review estimates and are not included as premium earnings in this calculation."}
          </p>
          <DetailList>
            <DetailItem label="Evidence status">
              {premiumCategory && !premiumSegments.length
                ? "No matching evidence"
                : premium.status === "CALCULATED"
                  ? "Calculated preview"
                  : "Review required"}
            </DetailItem>
            <DetailItem label="Payroll inclusion">
              {payablePremium
                ? "Included in payroll totals"
                : premiumSegments.length > 0 && premium.status === "CALCULATED"
                  ? "Calculated preview only"
                  : "Not included"}
            </DetailItem>
            {runStatus && (
              <DetailItem label="Payroll run status">
                {runStatus.replaceAll("_", " ").toLowerCase()}
              </DetailItem>
            )}
            {premium.claimReview && (
              <DetailItem label="Claim check at calculation">
                {premium.claimReview.status.replaceAll("_", " ").toLowerCase()}
              </DetailItem>
            )}
            {matchingTreatments.length ? (
              <DetailItem label="Financial treatment">
                {matchingTreatments.every(
                  (earning) =>
                    earning.status === "REVIEWED" &&
                    !earning.unresolvedReasons.length,
                )
                  ? "Reviewed"
                  : "Review required"}
              </DetailItem>
            ) : null}
            {premium.totals && !premiumCategory && (
              <>
                <DetailItem label="Overtime preview">
                  {formatMoney(premium.totals.overtimeEarnings)}
                </DetailItem>
                <DetailItem label="Holiday or rest-day premium preview">
                  {formatMoney(premium.totals.firstHoursAdditional)}
                </DetailItem>
                <DetailItem label="Night differential preview">
                  {formatMoney(premium.totals.nightDifferential)}
                </DetailItem>
              </>
            )}
          </DetailList>
          {premium.warnings.length > 0 && (
            <p className="m-0 text-xs text-muted-foreground">
              Review:{" "}
              {premium.warnings
                .map(({ code }) => code.replaceAll("_", " ").toLowerCase())
                .join(" · ")}
            </p>
          )}
          {premiumCategory && !premiumSegments.length && (
            <p className="m-0 text-xs text-muted-foreground">
              No matching segments in this saved evidence.
            </p>
          )}
          {premiumSegments.length > 0 && (
            <AccordionSection title="View evidence details">
              <div className="mt-3 grid gap-3">
                {premiumSegments.map((segment) => (
                  <DetailList key={segment.segmentId}>
                    <DetailItem label="Classification">
                      {segment.classification.replaceAll("_", " ")} ·{" "}
                      {segment.timeKind === "OVERTIME"
                        ? "Overtime"
                        : "First hours"}
                    </DetailItem>
                    <DetailItem label="Eligible time">
                      {segment.minutes / 60} hours
                    </DetailItem>
                    <DetailItem label="Work date">
                      {formatPayrollDate(segment.workDate)}
                    </DetailItem>
                    {!premiumCategory && (
                      <DetailItem label="Attendance reference">
                        {segment.sessionId}
                      </DetailItem>
                    )}
                    <DetailItem label="Hourly rate">
                      {formatMoney(segment.hourlyRate)}
                    </DetailItem>
                    <DetailItem label="Multiplier">
                      {segment.multiplier}×
                    </DetailItem>
                    {(!premiumCategory || premiumCategory === "NIGHT") && (
                      <DetailItem label="Night differential rate">
                        {segment.nightPercent}%
                      </DetailItem>
                    )}
                    {!premiumCategory && segment.overtimeId && (
                      <DetailItem label="Approved overtime reference">
                        {segment.overtimeId}
                      </DetailItem>
                    )}
                    {(!premiumCategory || premiumCategory === "OVERTIME") && (
                      <DetailItem label="Overtime amount">
                        {formatMoney(segment.overtimeEarnings)}
                      </DetailItem>
                    )}
                    {(!premiumCategory ||
                      premiumCategory === "HOLIDAY" ||
                      premiumCategory === "REST_DAY") && (
                      <DetailItem label="Holiday or rest-day amount">
                        {formatMoney(segment.additionalPremium)}
                      </DetailItem>
                    )}
                    {(!premiumCategory || premiumCategory === "NIGHT") && (
                      <DetailItem label="Night differential amount">
                        {formatMoney(segment.nightDifferential)}
                      </DetailItem>
                    )}
                  </DetailList>
                ))}
              </div>
            </AccordionSection>
          )}
        </SidePanelSection>
      )}
      {!premiumCategory && additionalEvidence && (
        <div ref={evidenceRef}>
          <AccordionSection title="Additional evidence">
            {additionalEvidence}
          </AccordionSection>
        </div>
      )}
      {!premiumCategory && (
        <AccordionSection title="Technical calculation details">
          {(blocks.length > 0 || warnings.length > 0) && (
            <DetailList>
              {[...blocks, ...warnings].map(
                ({ key, code, message, references }, index) => (
                  <DetailItem key={`${key}:${index}`} label={code}>
                    {message}
                    {references.length
                      ? ` · Sources: ${references.join(", ")}`
                      : ""}
                  </DetailItem>
                ),
              )}
            </DetailList>
          )}
          <div>
            <h4 className="mb-2 mt-0 text-xs font-semibold">
              Compensation snapshots
            </h4>
            {item.compensationSnapshot.length ? (
              <ul className="m-0 grid list-none gap-2 p-0">
                {item.compensationSnapshot.map((version) => (
                  <li
                    key={version.id}
                    className="rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {formatMoney(version.baseRate)}
                      </span>
                      <Pill tone="neutral">
                        {version.payType.toLowerCase()}
                      </Pill>
                    </div>
                    <p className="mb-0 mt-1 text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                      {formatPayrollDate(version.effectiveFrom)} –{" "}
                      {version.effectiveTo
                        ? formatPayrollDate(version.effectiveTo)
                        : "No end date"}
                    </p>
                    <p className="mb-0 mt-1 text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                      Version {version.id}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                No compensation version was recorded.
              </p>
            )}
          </div>
          <div>
            <h4 className="mb-2 mt-0 text-xs font-semibold">
              Calculation lines
            </h4>
            {components.length ? (
              <ul className="m-0 grid list-none divide-y divide-[color:var(--portal-border,#eceef1)] rounded-lg border border-[color:var(--portal-border,#e8ebef)] px-3 p-0">
                {components.map((component) => (
                  <li
                    key={component.id}
                    className="grid min-w-0 gap-2 py-3 text-[11px]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block text-xs font-medium [overflow-wrap:anywhere]">
                          {component.name}
                        </span>
                        <span className="block text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                          {component.componentType
                            .toLowerCase()
                            .replaceAll("_", " ")}
                          {component.sourceId
                            ? ` · source ${component.sourceId}`
                            : ""}
                        </span>
                      </div>
                      {component.status === "UNRESOLVED" ||
                      component.amount === null ? (
                        <Pill tone="warning">Unresolved</Pill>
                      ) : (
                        <span className="font-semibold tabular-nums">
                          {formatMoney(component.amount)}
                        </span>
                      )}
                    </div>
                    {typeof component.metadata.paymentDueDate === "string" && (
                      <div className="grid gap-1.5">
                        <h5 className="m-0 text-xs font-medium">
                          Separation and final pay
                        </h5>
                        <DetailList layout="stacked">
                          <DetailItem label="Final-pay deadline">
                            {formatPayrollDate(
                              component.metadata.paymentDueDate,
                            )}
                          </DetailItem>
                          {typeof component.metadata
                            .existingUnpaidPayrollNet === "string" && (
                            <DetailItem label="Earlier unpaid payroll">
                              {formatMoney(
                                component.metadata.existingUnpaidPayrollNet,
                              )}
                            </DetailItem>
                          )}
                        </DetailList>
                      </div>
                    )}
                    {typeof component.metadata.benefitInputId === "string" && (
                      <div className="grid gap-1.5">
                        <h5 className="m-0 text-xs font-medium">
                          13th-month pay and bonus
                        </h5>
                        <DetailList layout="stacked">
                          <DetailItem label="Earning year">
                            {component.metadata.earningYear}
                          </DetailItem>
                          {typeof component.metadata.eligibleEarnings ===
                            "string" && (
                            <>
                              <DetailItem label="Eligible annual earnings">
                                {formatMoney(
                                  component.metadata.eligibleEarnings,
                                )}
                              </DetailItem>
                              <DetailItem label="Prior installment credits and reservations">
                                {formatMoney(
                                  String(
                                    component.metadata.previousInstallments,
                                  ),
                                )}
                              </DetailItem>
                              {typeof component.metadata.paidInstallments ===
                                "string" && (
                                <>
                                  <DetailItem label="Verified paid installments">
                                    {formatMoney(
                                      component.metadata.paidInstallments,
                                    )}
                                  </DetailItem>
                                  <DetailItem label="Approved installments reserved for settlement">
                                    {formatMoney(
                                      String(
                                        component.metadata.reservedInstallments,
                                      ),
                                    )}
                                  </DetailItem>
                                </>
                              )}
                            </>
                          )}
                          <DetailItem label="Calculated entitlement">
                            {formatMoney(
                              String(component.metadata.entitlement),
                            )}
                          </DetailItem>
                          {allocations
                            .filter(
                              (entry) => entry.inputId === component.sourceId,
                            )
                            .map((entry) => (
                              <DetailItem
                                key={entry.inputId}
                                label="Tax treatment"
                              >
                                {formatMoney(entry.exempt)} exempt ·{" "}
                                {formatMoney(entry.taxable)} taxable
                              </DetailItem>
                            ))}
                          <DetailItem label="Supporting evidence">
                            {component.metadata.benefitEvidence}
                          </DetailItem>
                        </DetailList>
                      </div>
                    )}
                    {typeof component.metadata.withholdingTable ===
                      "string" && (
                      <p className="m-0 text-xs text-muted-foreground">
                        {component.metadata.taxMethod === "YEAR_END"
                          ? "Year-end reconciliation"
                          : "Periodic withholding"}
                        {" · Taxable compensation "}
                        {formatMoney(String(component.metadata.taxable))}
                        {" · Mandatory employee contributions "}
                        {formatMoney(
                          String(component.metadata.mandatoryEmployee),
                        )}
                        {" · Annual benefit exemption used "}
                        {formatMoney(
                          String(component.metadata.annualBenefitUsed),
                        )}
                      </p>
                    )}
                    {typeof component.metadata.statutoryAgency === "string" && (
                      <p className="m-0 text-xs text-muted-foreground">
                        Contribution month{" "}
                        {String(component.metadata.statutoryMonth).slice(0, 7)}{" "}
                        · Employer expense and agency liability{" "}
                        {formatMoney(String(component.metadata.employerShare))}{" "}
                        · Monthly employee share{" "}
                        {formatMoney(
                          String(component.metadata.monthlyEmployeeShare),
                        )}{" "}
                        · Monthly employer share{" "}
                        {formatMoney(
                          String(component.metadata.monthlyEmployerShare),
                        )}
                      </p>
                    )}
                    {component.componentType === "DEDUCTION" &&
                      typeof component.metadata.scheduled === "string" &&
                      typeof component.metadata.proposedCollection ===
                        "string" &&
                      typeof component.metadata.outstanding === "string" && (
                        <span className="block text-[10px] text-muted-foreground">
                          {formatMoney(component.metadata.scheduled)} scheduled
                          · {formatMoney(component.metadata.proposedCollection)}{" "}
                          proposed ·{" "}
                          {formatMoney(
                            component.deduction?.outstanding ??
                              component.metadata.outstanding,
                          )}{" "}
                          outstanding
                          {component.deduction && (
                            <>
                              {" "}
                              · {formatMoney(component.deduction.approved)}{" "}
                              approved ·{" "}
                              {formatMoney(component.deduction.collected)}{" "}
                              verified ·{" "}
                              {formatMoney(component.deduction.remitted)}{" "}
                              remitted
                            </>
                          )}
                          {typeof component.metadata.allocation ===
                            "string" && (
                            <>
                              {" "}
                              ·{" "}
                              {component.metadata.allocation
                                .toLowerCase()
                                .replaceAll("_", " ")}
                              {" · "}
                              {String(component.metadata.proration)
                                .toLowerCase()
                                .replaceAll("_", " ")}
                              {" · "}
                              {String(component.metadata.eligibleDays)}/
                              {String(component.metadata.nominalDays)} eligible
                              days
                              {" · "}
                              {String(
                                component.metadata.authorizationStatus,
                              ).toLowerCase()}
                            </>
                          )}
                        </span>
                      )}
                    {typeof component.metadata.sourcePayrollRevisionId ===
                      "string" && (
                      <span className="block break-all text-[10px] text-muted-foreground">
                        Carry-forward from revision{" "}
                        {component.metadata.sourcePayrollRevisionId}
                        {component.deduction && (
                          <>
                            {" "}
                            · {formatMoney(component.deduction.collected)}{" "}
                            verified ·{" "}
                            {formatMoney(component.deduction.outstanding)}{" "}
                            outstanding
                          </>
                        )}
                      </span>
                    )}
                    {component.componentType === "ALLOWANCE" &&
                      component.metadata.allowanceLineageId && (
                        <span className="block text-[10px] text-muted-foreground">
                          {typeof component.metadata.configuredAmount ===
                          "string"
                            ? `${formatMoney(component.metadata.configuredAmount)} configured · `
                            : ""}
                          {String(component.metadata.allowanceBasis)
                            .toLowerCase()
                            .replaceAll("_", " ")}
                          {" · "}
                          {String(component.metadata.allowanceAllocation)
                            .toLowerCase()
                            .replaceAll("_", " ")}
                          {" · "}
                          {String(component.metadata.allowanceProration)
                            .toLowerCase()
                            .replaceAll("_", " ")}
                          {" · "}
                          {component.metadata.entitlementDate
                            ? `Entitlement ${component.metadata.entitlementDate}`
                            : `${component.metadata.eligibleDays}/${component.metadata.normalDays} eligible days`}
                          {typeof component.metadata.compensationVersionId ===
                            "string" &&
                            ` · revision source ${component.metadata.compensationVersionId}`}
                        </span>
                      )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                No calculation lines were produced.
              </p>
            )}
          </div>
          <div>
            <h4 className="mb-2 mt-0 text-xs font-semibold">
              Attendance inputs
            </h4>
            {item.attendanceSnapshot && (
              <p className="mb-2 mt-0 text-xs text-muted-foreground">
                {recordedCount} recorded of {expectedCount} scheduled workdays
                {item.attendanceSnapshot.policyMissing &&
                  " · Attendance policy unavailable"}
              </p>
            )}
            {workdays.length ? (
              <ul className="m-0 grid list-none gap-2 p-0">
                {workdays.map((day) => (
                  <li
                    key={day.id}
                    className="rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {formatPayrollDate(day.workDate)}
                      </span>
                      <span className="text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                        {day.sessions.length} session
                        {day.sessions.length === 1 ? "" : "s"} ·{" "}
                        {day.requiredMinutes} scheduled minutes
                      </span>
                    </div>
                    {day.sessions.map((session) => (
                      <p
                        key={session.id}
                        className="m-0 mt-1 break-all text-[10px] text-[color:var(--portal-muted-foreground,#738096)]"
                      >
                        {formatDateTime(session.startedAt)} –{" "}
                        {session.endedAt
                          ? formatDateTime(session.endedAt)
                          : "Still open"}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]">
                No attendance workdays were recorded.
              </p>
            )}
            {overtimeAdjustments.length > 0 && (
              <p className="mb-0 mt-2 text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                {overtimeAdjustments.length} overtime adjustment
                {overtimeAdjustments.length === 1 ? "" : "s"} recorded. Review
                the premium evidence and earning components above for inclusion.
              </p>
            )}
          </div>
        </AccordionSection>
      )}
    </SidePanelSection>
  )
}
