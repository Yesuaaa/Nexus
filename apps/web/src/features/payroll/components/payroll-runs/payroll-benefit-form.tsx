"use client"

import { useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { SidePanelSection } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"

export function PayrollBenefitForm({
  runId,
  employeeId,
  year,
  independent = false,
}: {
  runId: string
  employeeId: string
  year: string
  independent?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<"THIRTEENTH_MONTH" | "FIXED_BONUS">(
    "THIRTEENTH_MONTH",
  )
  const [taxClass, setTaxClass] = useState<"ANNUAL_BENEFIT" | "SUPPLEMENTARY">(
    "ANNUAL_BENEFIT",
  )
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const annual = kind === "THIRTEENTH_MONTH"

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setSaving(true)
    setError("")
    try {
      await apiRequest(
        `/api/payroll/runs/${encodeURIComponent(runId)}/benefits/${encodeURIComponent(employeeId)}`,
        {
          method: "POST",
          body: JSON.stringify({
            ...Object.fromEntries(data),
            kind,
            taxClass: annual ? "ANNUAL_BENEFIT" : taxClass,
            earningYear: Number(data.get("earningYear")),
            rankAndFile: data.has("rankAndFile"),
            minimumServiceVerified: data.has("minimumServiceVerified"),
            unchangedStatutoryBases: data.has("unchangedStatutoryBases"),
            reconcilePriorInstallments: data.has("reconcilePriorInstallments"),
            correctsReference: data.get("correctsReference") || null,
          }),
        },
      )
      if (independent)
        await apiRequest(
          `/api/payroll/runs/${encodeURIComponent(runId)}/withholding-inputs/${encodeURIComponent(employeeId)}`,
          {
            method: "POST",
            body: JSON.stringify({
              payDate: data.get("releasePaymentDate"),
              confirmed: true,
              mode: "PERIODIC",
              wageStatus: "REGULAR",
              previousEmployer: null,
              classifications: [],
              openingBenefitExemption: data.get("openingBenefitExemption"),
              evidenceReference: data.get("exemptionEvidence"),
            }),
          },
        )
      setOpen(false)
      setNotice("Evidence recorded. Recalculate payroll to review the benefit.")
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Benefit evidence could not be saved.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <SidePanelSection title="13th month pay and bonuses">
      {notice && <p role="status">{notice}</p>}
      {!open ? (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Record benefit evidence
        </Button>
      ) : (
        <Form onSubmit={save} className="grid gap-3">
          {error && <Alert>{error}</Alert>}
          {!independent && (
            <FilterSelect
              label="Earning classification"
              value={kind}
              onChange={setKind}
              options={[
                { value: "THIRTEENTH_MONTH", label: "13th month pay" },
                { value: "FIXED_BONUS", label: "Fixed one-time bonus" },
              ]}
            />
          )}
          {!annual && (
            <FilterSelect
              label="Tax classification"
              value={taxClass}
              onChange={setTaxClass}
              options={[
                { value: "ANNUAL_BENEFIT", label: "Qualifying annual benefit" },
                {
                  value: "SUPPLEMENTARY",
                  label: "Taxable supplementary compensation",
                },
              ]}
            />
          )}
          {independent && (
            <>
              <label>
                Expected payment date
                <FormInput name="releasePaymentDate" type="date" required />
              </label>
              <label>
                Verified opening annual benefits exemption used (PHP)
                <FormInput
                  name="openingBenefitExemption"
                  inputMode="decimal"
                  required
                />
              </label>
              <label>
                Withholding evidence reference
                <FormInput name="exemptionEvidence" required />
              </label>
            </>
          )}
          <label>
            Earning year
            <FormInput
              name="earningYear"
              type="number"
              defaultValue={year}
              required
            />
          </label>
          <label>
            Installment or award reference
            <FormInput name="reference" maxLength={100} required />
          </label>
          {annual ? (
            <>
              <label>
                <Checkbox name="rankAndFile" /> Verified rank-and-file
                eligibility
              </label>
              <label>
                <Checkbox name="minimumServiceVerified" /> Verified qualifying
                service and complete earnings history
              </label>
              <label>
                Verified outside earnings (PHP)
                <FormInput
                  name="externalEarnings"
                  inputMode="decimal"
                  defaultValue="0"
                  required
                />
              </label>
              <label>
                Integrated earnings outside base pay (PHP)
                <FormInput
                  name="integratedEarnings"
                  inputMode="decimal"
                  defaultValue="0"
                  required
                />
              </label>
              <label>
                Prior external installments (PHP)
                <FormInput
                  name="priorExternalInstallments"
                  inputMode="decimal"
                  defaultValue="0"
                  required
                />
              </label>
              <label>
                <Checkbox name="reconcilePriorInstallments" /> Reconcile prior
                approved installments
              </label>
              <label>
                December earnings verified through
                <FormInput name="decemberEarnedThrough" type="date" />
              </label>
              <label>
                Eligible December earnings after this cutoff (PHP)
                <FormInput name="decemberEarnedAmount" inputMode="decimal" />
              </label>
              <label>
                December earnings evidence reference
                <FormInput name="decemberEarningsReference" maxLength={500} />
              </label>
            </>
          ) : (
            <>
              <label>
                Bonus amount (PHP)
                <FormInput name="amount" inputMode="decimal" required />
              </label>
              <label>
                Approved award reference for an upward correction
                <FormInput name="correctsReference" maxLength={100} />
              </label>
            </>
          )}
          <label>
            Supporting evidence
            <FormTextarea name="evidence" maxLength={1500} required />
          </label>
          <label>
            SSS treatment evidence
            <FormInput name="sssEvidence" maxLength={500} required />
          </label>
          <label>
            PhilHealth treatment evidence
            <FormInput name="philHealthEvidence" maxLength={500} required />
          </label>
          <label>
            Pag-IBIG treatment evidence
            <FormInput name="pagIbigEvidence" maxLength={500} required />
          </label>
          <label>
            <Checkbox name="unchangedStatutoryBases" /> Verified that all three
            statutory bases remain correct
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              Save evidence
            </Button>
          </div>
        </Form>
      )}
    </SidePanelSection>
  )
}
