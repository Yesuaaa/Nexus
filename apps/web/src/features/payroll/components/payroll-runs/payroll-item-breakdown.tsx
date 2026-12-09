"use client"

import { Alert } from "@/components/ui/alert"
import { Pill } from "@/components/ui/pill"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { formatPayrollDate } from "../../model/period-format"
import type { PayrollRunItem } from "../../api/payroll-runs-api"
import {
  itemStatusTone,
  itemStatusLabel,
  formatMoney,
} from "../../model/payroll-run-view"

export function PayrollItemBreakdown({ item }: { item: PayrollRunItem }) {
  const benefitAllocations = item.components.find(
    ({ metadata }) => typeof metadata.benefitAllocations === "string",
  )?.metadata.benefitAllocations
  const allocations: { inputId: string; exempt: string; taxable: string }[] =
    typeof benefitAllocations === "string" ? JSON.parse(benefitAllocations) : []
  const workdays = item.attendanceSnapshot?.workdays ?? []
  const overtimeAdjustments = item.attendanceSnapshot?.overtimeAdjustments ?? []
  const expectedCount = item.attendanceSnapshot?.expectedWorkdays?.length ?? 0
  const recordedCount = workdays.length
  const hasDeductionPreview = item.components.some(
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
      <DetailList>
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
        <DetailItem label={hasDeductionPreview ? "Projected net" : "Known net"}>
          {formatMoney(item.netAmount)}
        </DetailItem>
        <DetailItem label="Compensation versions">
          {item.compensationSnapshot.length}
        </DetailItem>
        <DetailItem label="Scheduled workdays">{expectedCount}</DetailItem>
        <DetailItem label="Recorded workdays">{recordedCount}</DetailItem>
      </DetailList>
      {item.blocks.length > 0 && (
        <div className="grid gap-2">
          <h4 className="m-0 text-xs font-semibold text-[color:var(--portal-danger,#a02d42)]">
            Calculation blocked
          </h4>
          {item.blocks.map((block, index) => (
            <Alert key={`${block.code}-${block.reference ?? index}`}>
              {block.message}
            </Alert>
          ))}
        </div>
      )}
      {item.warnings.length > 0 && (
        <div className="grid gap-2">
          <h4 className="m-0 text-xs font-semibold">Review warnings</h4>
          {item.warnings.map((warning, index) => (
            <Alert
              key={`${warning.code}-${warning.reference ?? index}`}
              className="border-[color:var(--portal-border,#e3e8ef)] bg-[var(--portal-elevated,#f8fafc)] text-[color:var(--portal-secondary-text,#52627a)]"
            >
              {warning.message}
            </Alert>
          ))}
        </div>
      )}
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
                      {version.payType.replaceAll("_", " ")} ·{" "}
                      {formatMoney(version.baseRate)}
                    </span>
                    <Pill tone="neutral">{version.id}</Pill>
                  </div>
                  <p className="mb-0 mt-1 text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                    {formatPayrollDate(version.effectiveFrom)} –{" "}
                    {version.effectiveTo
                      ? formatPayrollDate(version.effectiveTo)
                      : "No end date"}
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
          <h4 className="mb-2 mt-0 text-xs font-semibold">Calculation lines</h4>
          {item.components.length ? (
            <ul className="m-0 grid list-none divide-y divide-[color:var(--portal-border,#eceef1)] rounded-lg border border-[color:var(--portal-border,#e8ebef)] px-3 p-0">
              {item.components.map((component) => (
                <li
                  key={component.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[11px]"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{component.name}</span>
                    {typeof component.metadata.paymentDueDate === "string" && (
                      <DetailList>
                        <DetailItem label="Final-pay deadline">
                          {formatPayrollDate(component.metadata.paymentDueDate)}
                        </DetailItem>
                        {typeof component.metadata.existingUnpaidPayrollNet ===
                          "string" && (
                          <DetailItem label="Earlier unpaid payroll">
                            {formatMoney(
                              component.metadata.existingUnpaidPayrollNet,
                            )}
                          </DetailItem>
                        )}
                      </DetailList>
                    )}
                    {typeof component.metadata.benefitInputId === "string" && (
                      <DetailList>
                        <DetailItem label="Earning year">
                          {component.metadata.earningYear}
                        </DetailItem>
                        {typeof component.metadata.eligibleEarnings ===
                          "string" && (
                          <>
                            <DetailItem label="Eligible annual earnings">
                              {formatMoney(component.metadata.eligibleEarnings)}
                            </DetailItem>
                            <DetailItem label="Prior installment credits and reservations">
                              {formatMoney(
                                String(component.metadata.previousInstallments),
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
                          {formatMoney(String(component.metadata.entitlement))}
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
                    )}
                    <span className="text-[10px] text-[color:var(--portal-muted-foreground,#738096)]">
                      {component.componentType.replaceAll("_", " ")}
                      {component.sourceId
                        ? ` · source ${component.sourceId}`
                        : ""}
                    </span>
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
                  </span>
                  <span className="flex-none font-semibold tabular-nums">
                    {component.status === "UNRESOLVED" ||
                    component.amount === null
                      ? "Unresolved"
                      : formatMoney(component.amount)}
                  </span>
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
          <h4 className="mb-2 mt-0 text-xs font-semibold">Attendance inputs</h4>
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
                      {session.startedAt} – {session.endedAt ?? "Still open"}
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
              {overtimeAdjustments.length === 1 ? "" : "s"} recorded. Overtime
              has no configured multiplier and is not included in amounts.
            </p>
          )}
        </div>
      </div>
    </SidePanelSection>
  )
}
