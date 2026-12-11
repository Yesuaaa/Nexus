"use client"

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

export function PayrollItemBreakdown({
  item,
  runId,
  premiumCategory,
  runStatus,
}: {
  item: PayrollRunItem
  runId?: string | null
  premiumCategory?: "OVERTIME" | "HOLIDAY" | "REST_DAY" | "NIGHT"
  runStatus?: string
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
  const benefitAllocations = components.find(
    ({ metadata }) => typeof metadata.benefitAllocations === "string",
  )?.metadata.benefitAllocations
  const allocations: { inputId: string; exempt: string; taxable: string }[] =
    typeof benefitAllocations === "string" ? JSON.parse(benefitAllocations) : []
  const workdays = item.attendanceSnapshot?.workdays ?? []
  const overtimeAdjustments = item.attendanceSnapshot?.overtimeAdjustments ?? []
  const expectedCount = item.attendanceSnapshot?.expectedWorkdays?.length ?? 0
  const recordedCount = workdays.length
  const blocks = groupCalculationIssues(item.blocks)
  const warnings = groupCalculationIssues(item.warnings)
  const hasDeductionPreview = components.some(
    ({ metadata, deduction }) =>
      typeof metadata.deductionLineageId === "string" && !deduction,
  )
  return (
    <SidePanelSection title={`${item.employeeName} · calculation breakdown`}>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={itemStatusTone(item.status)}>
          {itemStatusLabel(item.status)}
        </Pill>
        <span className="text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
          {item.employeeNumber} · {item.employmentType.replaceAll("_", " ")}
        </span>
      </div>
      {blocks.length > 0 && (
        <Alert as="div" className="grid gap-2">
          <h4 className="m-0 text-xs font-semibold">Calculation blocked</h4>
          <ul className="m-0 grid gap-2 ps-4">
            {blocks.map(({ key, message, references }) => (
              <li key={key}>
                {message}
                {references.length > 0 && (
                  <span className="mt-0.5 block text-[11px] [overflow-wrap:anywhere]">
                    Source: {references.join(", ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {!premiumCategory && (
        <DetailList layout="summary">
          <DetailItem label="Known gross">
            {formatMoney(item.grossAmount)}
          </DetailItem>
          <DetailItem
            label={
              hasDeductionPreview ? "Proposed deductions" : "Known deductions"
            }
          >
            {formatMoney(item.deductionsAmount)}
          </DetailItem>
          <DetailItem
            label={hasDeductionPreview ? "Projected net" : "Known net"}
          >
            {formatMoney(item.netAmount)}
          </DetailItem>
          <DetailItem label="Compensation versions">
            {item.compensationSnapshot.length}
          </DetailItem>
          <DetailItem label="Scheduled workdays">{expectedCount}</DetailItem>
          <DetailItem label="Recorded workdays">{recordedCount}</DetailItem>
        </DetailList>
      )}
      {details.error && (
        <p role="status" className="m-0 text-xs text-muted-foreground">
          {details.error}
        </p>
      )}
      {runId && !details.loading && !details.error && !premium && (
        <p className="m-0 text-xs text-muted-foreground">
          Premium evidence is unavailable for this saved calculation.
          Recalculate the run to review current evidence.
        </p>
      )}
      {premium?.status === "NOT_APPLICABLE" && (
        <p className="m-0 text-xs text-muted-foreground">
          Work premium evidence is not applicable in this saved calculation.
        </p>
      )}
      {premium && premium.status !== "NOT_APPLICABLE" && (
        <SidePanelSection title="Work premium evidence">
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
      {!premiumCategory && warnings.length > 0 && (
        <div className="grid gap-2">
          <h4 className="m-0 text-xs font-semibold">Review warnings</h4>
          <ul className="m-0 list-none divide-y divide-border rounded-lg border border-border bg-muted/40 px-3">
            {warnings.map(({ key, message, references }) => (
              <li key={key} className="py-2.5 text-xs">
                <p className="m-0">{message}</p>
                {references.length > 0 && (
                  <ul
                    aria-label="Warning sources"
                    className="mt-1 list-disc space-y-0.5 ps-4 text-[11px] text-muted-foreground [overflow-wrap:anywhere]"
                  >
                    {references.map((reference) => {
                      const component = components.find(
                        (line) =>
                          line.id === reference || line.sourceId === reference,
                      )
                      return (
                        <li key={reference}>
                          {component
                            ? `${component.name} · ${reference}`
                            : reference}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!premiumCategory && (
        <div className="grid gap-3">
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
        </div>
      )}
    </SidePanelSection>
  )
}
