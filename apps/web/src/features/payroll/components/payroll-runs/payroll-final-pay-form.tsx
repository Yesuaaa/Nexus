"use client"

import { AccordionSection } from "@/components/ui/simple-accordion"
import { useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { SidePanelSection } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatPayrollDate } from "../../model/period-format"

const causes = [
  { value: "NONE", label: "No statutory separation pay due" },
  { value: "REDUNDANCY", label: "Redundancy" },
  { value: "LABOR_SAVING", label: "Labor-saving devices" },
  { value: "RETRENCHMENT", label: "Qualifying retrenchment" },
  { value: "QUALIFYING_CLOSURE", label: "Qualifying closure" },
  { value: "QUALIFYING_DISEASE", label: "Qualifying disease" },
]

export function PayrollFinalPayForm({
  runId,
  employeeId,
  endDate,
}: {
  runId: string
  employeeId: string
  endDate: string
}) {
  const [open, setOpen] = useState(false)
  const [employmentPeriodId, setEmployment] = useState("")
  const [cause, setCause] = useState("NONE")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const path = `/api/payroll/runs/${encodeURIComponent(runId)}`
  const periods = useAsyncResource(
    (signal) =>
      apiRequest<{
        rows: {
          id: string
          startDate: string
          lastEmployedDate: string | null
          verifiedAt: string | null
        }[]
      }>(
        `/api/payroll/compensation/${encodeURIComponent(employeeId)}/employment-periods`,
        { signal },
      ),
    [employeeId],
    { enabled: open },
  )
  const options = (periods.data?.rows ?? []).flatMap((row) => {
    const end = row.lastEmployedDate?.slice(0, 10)
    return row.verifiedAt && end && end <= endDate.slice(0, 10)
      ? [
          {
            value: row.id,
            label:
              formatPayrollDate(row.startDate) + " – " + formatPayrollDate(end),
          },
        ]
      : []
  })

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const field = (name: string) => String(data.get(name) ?? "").trim()
    setSaving(true)
    setMessage("")
    setError("")
    try {
      if (!employmentPeriodId)
        throw new Error("Choose a verified separation period.")
      await apiRequest(path + "/final-pay/" + encodeURIComponent(employeeId), {
        method: "POST",
        body: JSON.stringify({
          employmentPeriodId,
          cause,
          serviceMonths: Number(field("serviceMonths")),
          separationBasis: field("basis") || "0",
          separationTaxExempt: data.has("exempt"),
          evidence: field("evidence"),
          contributionEvidence: field("contributions"),
          salaryAccountedEvidence: field("salaryAccountedEvidence") || null,
          thirteenthMonthIneligibilityEvidence:
            field("thirteenthMonthIneligibilityEvidence") || null,
          paymentPolicyDays: Number(field("paymentPolicyDays") || "30"),
          paymentPolicyEvidence: field("paymentPolicyEvidence") || null,
          offsetEvidence: field("offsetEvidence") || null,
          authorizedOffsets: field("offsetIds")
            .split("\n")
            .map((value) => value.trim())
            .filter(Boolean),
          leave: field("leaveReference")
            ? [
                {
                  reference: field("leaveReference"),
                  days: field("leaveDays"),
                  rate: field("leaveRate"),
                  taxTreatment: data.has("taxableLeave")
                    ? "VERIFIED_TAXABLE"
                    : null,
                  evidence: field("leaveEvidence"),
                },
              ]
            : [],
          contractual: field("contractAmount")
            ? {
                amount: field("contractAmount"),
                taxTreatment: data.has("taxableContract")
                  ? "VERIFIED_TAXABLE"
                  : null,
                evidence: field("contractEvidence"),
              }
            : null,
        }),
      })
      setMessage(
        "Final pay evidence saved. Recalculate after recording and verifying termination tax inputs.",
      )
      if (field("payDate")) {
        await apiRequest(
          path + "/withholding-inputs/" + encodeURIComponent(employeeId),
          {
            method: "POST",
            body: JSON.stringify({
              mode: "TERMINATION",
              payDate: field("payDate"),
              confirmed: true,
              wageStatus: "REGULAR",
              openingBenefitExemption: field("opening") || "0",
              classifications: [],
              evidenceReference: field("taxEvidence"),
              yearEnd: {
                taxable: field("taxable"),
                withheld: field("withheld"),
                reference: field("taxEvidence"),
              },
              previousEmployer: field("previousReference")
                ? {
                    reference: field("previousReference"),
                    taxable: field("previousTaxable"),
                    withheld: field("previousWithheld"),
                    exemptBenefits: field("previousExempt"),
                  }
                : null,
            }),
          },
        )
        setMessage(
          "Final pay evidence and termination tax inputs saved. Recalculate payroll.",
        )
      }
      setOpen(false)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Final pay evidence could not be saved.",
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <SidePanelSection title="Separation and final pay">
      {message && <p role="status">{message}</p>}
      {error && <Alert>{error}</Alert>}
      {!open ? (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Record final pay evidence
        </Button>
      ) : (
        <Form className="grid gap-3" onSubmit={save}>
          <FilterSelect
            label="Verified separation period"
            value={employmentPeriodId}
            onChange={setEmployment}
            options={options}
            placeholder="Choose a verified period"
          />
          {!periods.loading && !options.length && (
            <p>No verified separation falls in this run.</p>
          )}
          <FilterSelect
            label="Separation pay ground"
            value={cause}
            onChange={setCause}
            options={causes}
          />
          <label>
            Verified complete service months
            <FormInput name="serviceMonths" type="number" min={0} required />
          </label>
          {cause !== "NONE" && (
            <>
              <label>
                Certified monthly separation pay base
                <FormInput name="basis" inputMode="decimal" required />
              </label>
              <label>
                <Checkbox name="exempt" /> Evidence confirms the separation pay
                tax exemption
              </label>
            </>
          )}
          <label>
            Separation and service evidence
            <FormTextarea name="evidence" required />
          </label>
          <label>
            SSS, PhilHealth and Pag-IBIG treatment evidence
            <FormTextarea name="contributions" required />
          </label>
          <label>
            Previously approved final salary and contribution evidence for
            benefit-only pay
            <FormTextarea name="salaryAccountedEvidence" />
          </label>
          <label>
            13th month ineligibility evidence (if applicable)
            <FormTextarea name="thirteenthMonthIneligibilityEvidence" />
          </label>
          <label>
            Final-pay deadline in calendar days
            <FormInput
              name="paymentPolicyDays"
              type="number"
              min={0}
              max={30}
              defaultValue={30}
            />
          </label>
          <label>
            Policy evidence for a deadline under 30 days
            <FormTextarea name="paymentPolicyEvidence" />
          </label>
          <label>
            Leave entitlement reference
            <FormInput name="leaveReference" />
          </label>
          <label>
            Convertible leave days
            <FormInput name="leaveDays" inputMode="decimal" />
          </label>
          <label>
            Leave conversion rate
            <FormInput name="leaveRate" inputMode="decimal" />
          </label>
          <label>
            Leave balance and tax evidence
            <FormTextarea name="leaveEvidence" />
          </label>
          <label>
            <Checkbox name="taxableLeave" /> Verified taxable leave conversion
          </label>
          <label>
            Contractual benefit amount
            <FormInput name="contractAmount" inputMode="decimal" />
          </label>
          <label>
            Contractual entitlement evidence
            <FormTextarea name="contractEvidence" />
          </label>
          <label>
            <Checkbox name="taxableContract" /> Verified taxable contractual
            benefit
          </label>
          <label>
            Authorized deduction source IDs, one per line
            <FormTextarea name="offsetIds" />
          </label>
          <label>
            Deduction authority and payoff evidence
            <FormTextarea name="offsetEvidence" />
          </label>
          <AccordionSection title="Termination tax inputs">
            <div className="grid gap-2">
              <label>
                Certified pay date
                <FormInput type="date" name="payDate" />
              </label>
              <label>
                Prior taxable compensation from this employer
                <FormInput name="taxable" inputMode="decimal" />
              </label>
              <label>
                Prior tax withheld by this employer
                <FormInput name="withheld" inputMode="decimal" />
              </label>
              <label>
                Annual benefits exemption used outside the ledger
                <FormInput name="opening" inputMode="decimal" />
              </label>
              <label>
                Tax worksheet evidence
                <FormTextarea name="taxEvidence" />
              </label>
              <label>
                Previous employer Form 2316 reference
                <FormInput name="previousReference" />
              </label>
              <label>
                Previous employer taxable compensation
                <FormInput name="previousTaxable" inputMode="decimal" />
              </label>
              <label>
                Previous employer tax withheld
                <FormInput name="previousWithheld" inputMode="decimal" />
              </label>
              <label>
                Previous employer exempt benefits
                <FormInput name="previousExempt" inputMode="decimal" />
              </label>
            </div>
          </AccordionSection>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !employmentPeriodId}>
              Save final pay evidence
            </Button>
          </div>
        </Form>
      )}
    </SidePanelSection>
  )
}
