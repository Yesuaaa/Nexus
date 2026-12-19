"use client"

import { AccordionSection } from "@/components/ui/simple-accordion"
import { useRef, useState, type FormEvent } from "react"
import { Paperclip } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { MoneyInput } from "@/components/ui/money-input"
import { Pill } from "@/components/ui/pill"
import { RequiredMark } from "@/components/ui/required-mark"
import { SidePanelButton, SidePanelSection } from "@/components/ui/side-panel"
import {
  AttachmentPreview,
  attachmentAccept,
} from "@/features/request-workflow/components/attachment-preview"
import { prepareDocumentUpload } from "@/lib/file-base64"
import { apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { sileo } from "@/lib/toast"
import { decimalMoneyValue } from "@/lib/money-input"

function BonusTaxClassificationHelp() {
  return (
    <p className="m-0 text-xs text-muted-foreground">
      Choose annual benefit if the bonus qualifies under the shared ₱90,000
      annual exemption for 13th-month pay and other benefits. Only the amount
      above the remaining exemption is taxable. Choose supplementary for a bonus
      treated as taxable compensation.
    </p>
  )
}

export function PayrollBenefitForm({
  runId,
  employeeId,
  year,
  independent = false,
  initiallyOpen = false,
  showFinancialVerification = false,
  formId,
  onOpenChange,
  onSavingChange,
  onSaved,
  kindOverride,
}: {
  runId: string
  employeeId: string
  year: string
  independent?: boolean
  initiallyOpen?: boolean
  showFinancialVerification?: boolean
  formId?: string
  onOpenChange?: (open: boolean) => void
  onSavingChange?: (saving: boolean) => void
  onSaved?: (recorded: { id: string; reference: string }) => void
  kindOverride?: "THIRTEENTH_MONTH" | "FIXED_BONUS" | "OTHER_EARNINGS"
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const [localKind, setKind] = useState<
    "THIRTEENTH_MONTH" | "FIXED_BONUS" | "OTHER_EARNINGS"
  >("THIRTEENTH_MONTH")
  const kind = kindOverride ?? localKind
  const [taxClass, setTaxClass] = useState<
    "" | "ANNUAL_BENEFIT" | "SUPPLEMENTARY"
  >("")
  const [saving, setSaving] = useState(false)
  const [amount, setAmount] = useState("")
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null)
  const evidenceFileInput = useRef<HTMLInputElement>(null)
  const [correcting, setCorrecting] = useState(false)
  const [correctionReference, setCorrectionReference] = useState("")
  const [december, setDecember] = useState({
    through: "",
    amount: "",
    reference: "",
  })
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const annual = kind === "THIRTEENTH_MONTH"
  const decemberRequired = independent || Object.values(december).some(Boolean)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    if (!annual && (!amount || Number(decimalMoneyValue(amount)) <= 0)) {
      setError("Enter a positive earning amount.")
      return
    }
    setSaving(true)
    onSavingChange?.(true)
    setError("")
    try {
      const attachment = evidenceFile
        ? {
            ...(await prepareDocumentUpload(evidenceFile)),
            uploadId: crypto.randomUUID(),
          }
        : undefined
      const recorded = await apiRequest<{ id: string; reference: string }>(
        `/api/payroll/runs/${encodeURIComponent(runId)}/benefits/${encodeURIComponent(employeeId)}`,
        {
          method: "POST",
          body: JSON.stringify({
            ...Object.fromEntries(data),
            ...(attachment ? { evidenceFile: attachment } : {}),
            kind,
            taxClass: annual
              ? "ANNUAL_BENEFIT"
              : kind === "OTHER_EARNINGS"
                ? "SUPPLEMENTARY"
                : taxClass,
            taxTreatmentConfirmed: data.has("taxTreatmentConfirmed"),
            notWorkPremium: data.has("notWorkPremium"),
            earningYear: Number(data.get("earningYear")),
            ...(!annual ? { amount: decimalMoneyValue(amount) } : {}),
            rankAndFile: data.has("rankAndFile"),
            minimumServiceVerified: data.has("minimumServiceVerified"),
            unchangedStatutoryBases: data.has("unchangedStatutoryBases"),
            reconcilePriorInstallments: data.has("reconcilePriorInstallments"),
            correctsReference:
              correcting && !annual
                ? data.get("correctsReference") || null
                : null,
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
      setEvidenceFile(null)
      setOpen(false)
      onOpenChange?.(false)
      setNotice(recorded.reference)
      onSaved?.(recorded)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Benefit evidence could not be saved.",
      )
    } finally {
      setSaving(false)
      onSavingChange?.(false)
    }
  }

  return (
    <SidePanelSection title="One-time earnings" className="@container min-w-0">
      {showFinancialVerification && (
        <SavedEarningVerification runId={runId} employeeId={employeeId} />
      )}
      {notice && !open && (
        <>
          <Alert variant="info" as="div" className="grid gap-1">
            <p className="m-0 font-semibold text-foreground">Earning saved</p>
            <Pill tone="warning">Pending financial review</Pill>
          </Alert>
          <AccordionSection
            title={
              "Reference " +
              (notice.length > 20
                ? notice.slice(0, 8) + "…" + notice.slice(-4)
                : notice)
            }
          >
            <code className="break-all text-xs">{notice}</code>
          </AccordionSection>
        </>
      )}
      {!open ? (
        !formId && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setOpen(true)
              onOpenChange?.(true)
            }}
          >
            Record benefit evidence
          </Button>
        )
      ) : (
        <Form
          id={formId}
          onSubmit={save}
          className="grid min-w-0 gap-4"
          onInvalidCapture={(event) => {
            if (event.target instanceof HTMLElement) {
              const section = event.target.closest("details")
              if (section) section.open = true
            }
          }}
        >
          {error && <Alert>{error}</Alert>}
          {!independent && !kindOverride && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                Earning classification <RequiredMark />
              </span>
              <FilterSelect
                label="Earning classification"
                className="w-full"
                triggerClassName="w-full"
                fitOptions
                value={kind}
                onChange={setKind}
                options={[
                  { value: "THIRTEENTH_MONTH", label: "13th month pay" },
                  { value: "FIXED_BONUS", label: "Fixed one-time bonus" },
                  { value: "OTHER_EARNINGS", label: "Other earnings" },
                ]}
              />
            </div>
          )}
          {kind === "FIXED_BONUS" && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                Tax classification
              </span>
              <FilterSelect
                label="Tax classification"
                className="w-full"
                triggerClassName="w-full"
                fitOptions
                value={taxClass}
                onChange={setTaxClass}
                options={[
                  { value: "", label: "Pending verification" },
                  {
                    value: "ANNUAL_BENEFIT",
                    label:
                      "Qualifying annual benefit (can be non-taxable up to the remaining exemption)",
                  },
                  {
                    value: "SUPPLEMENTARY",
                    label: "Taxable supplementary compensation",
                  },
                ]}
              />
              <BonusTaxClassificationHelp />
            </div>
          )}
          {kind === "OTHER_EARNINGS" && (
            <>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                <span>
                  Earning name <RequiredMark />
                </span>
                <FormInput name="earningName" maxLength={100} required />
              </label>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox name="taxTreatmentConfirmed" required /> Confirm this
                earning is supplementary compensation for withholding.{" "}
                <RequiredMark />
              </label>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox name="notWorkPremium" required /> Confirm this is not
                overtime, holiday premium, or night differential.{" "}
                <RequiredMark />
              </label>
            </>
          )}
          {independent && (
            <>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                <span>
                  Expected payment date <RequiredMark />
                </span>
                <FormInput name="releasePaymentDate" type="date" required />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                <span>
                  Verified opening annual benefits exemption used (PHP){" "}
                  <RequiredMark />
                </span>
                <FormInput
                  name="openingBenefitExemption"
                  inputMode="decimal"
                  required
                />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                <span>
                  Withholding evidence reference <RequiredMark />
                </span>
                <FormInput name="exemptionEvidence" required />
              </label>
            </>
          )}
          <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
            <span>
              Earning year <RequiredMark />
            </span>
            <FormInput
              name="earningYear"
              type="number"
              defaultValue={year}
              required
            />
          </label>
          <div className="grid min-w-0 gap-3 @sm:grid-cols-2">
            {!annual && (
              <label
                className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]"
                htmlFor="one-time-amount"
              >
                <span>
                  {kind === "OTHER_EARNINGS"
                    ? "Earning amount (PHP)"
                    : "Bonus amount (PHP)"}{" "}
                  <RequiredMark />
                </span>
                <MoneyInput
                  id="one-time-amount"
                  value={amount}
                  onValueChange={setAmount}
                  requirePositive
                />
              </label>
            )}
            <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
              {annual ? "Installment reference" : "Award reference"}
              <FormInput
                name="reference"
                maxLength={100}
                placeholder="Generated if blank"
              />
            </label>
          </div>
          {annual ? (
            <>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox name="rankAndFile" /> Verified rank-and-file
                eligibility
              </label>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox name="minimumServiceVerified" /> Verified qualifying
                service and complete earnings history
              </label>
              <AccordionSection title="Outside earnings">
                <p className="text-xs text-muted-foreground">
                  Enter verified amounts, including zero only when confirmed.
                </p>
                <div className="grid min-w-0 gap-3 @sm:grid-cols-2">
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                    Verified outside earnings (PHP)
                    <FormInput name="externalEarnings" inputMode="decimal" />
                  </label>
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                    Integrated earnings outside base pay (PHP)
                    <FormInput name="integratedEarnings" inputMode="decimal" />
                  </label>
                </div>
              </AccordionSection>
              <AccordionSection title="External installments">
                <p className="text-xs text-muted-foreground">
                  Enter the verified amount, including zero only when confirmed.
                </p>
                <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                  Prior external installments (PHP)
                  <FormInput
                    name="priorExternalInstallments"
                    inputMode="decimal"
                  />
                </label>
                <label className="flex items-start gap-2 text-xs leading-5">
                  <Checkbox name="reconcilePriorInstallments" /> Reconcile prior
                  approved installments
                </label>
              </AccordionSection>
              <AccordionSection
                title="December earnings reconciliation"
                open={independent || undefined}
              >
                <div className="grid min-w-0 gap-3 @sm:grid-cols-2">
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                    <span>
                      December earnings verified through{" "}
                      {decemberRequired && <RequiredMark />}
                    </span>
                    <FormInput
                      name="decemberEarnedThrough"
                      type="date"
                      required={decemberRequired}
                      value={december.through}
                      onChange={(event) =>
                        setDecember({
                          ...december,
                          through: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                    <span>
                      Eligible December earnings after this cutoff (PHP){" "}
                      {decemberRequired && <RequiredMark />}
                    </span>
                    <FormInput
                      name="decemberEarnedAmount"
                      inputMode="decimal"
                      required={decemberRequired}
                      value={december.amount}
                      onChange={(event) =>
                        setDecember({ ...december, amount: event.target.value })
                      }
                    />
                  </label>
                  <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                    <span>
                      December earnings evidence reference{" "}
                      {decemberRequired && <RequiredMark />}
                    </span>
                    <FormInput
                      name="decemberEarningsReference"
                      maxLength={500}
                      required={decemberRequired}
                      value={december.reference}
                      onChange={(event) =>
                        setDecember({
                          ...december,
                          reference: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>
              </AccordionSection>
            </>
          ) : (
            <>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox
                  checked={correcting}
                  onChange={(event) => setCorrecting(event.target.checked)}
                />{" "}
                Correct an approved award
              </label>
              {correcting && (
                <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                  <span>
                    Approved award reference <RequiredMark />
                  </span>
                  <FormInput
                    name="correctsReference"
                    maxLength={100}
                    required
                    value={correctionReference}
                    onChange={(event) =>
                      setCorrectionReference(event.target.value)
                    }
                  />
                </label>
              )}
            </>
          )}
          <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
            <span>Supporting evidence {correcting && <RequiredMark />}</span>
            <FormTextarea
              name="evidence"
              maxLength={1500}
              required={correcting && !evidenceFile}
            />
          </label>
          <div className="grid gap-2">
            <input
              ref={evidenceFileInput}
              type="file"
              aria-label="Supporting evidence file"
              accept={attachmentAccept}
              disabled={saving}
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ""
                if (file) setEvidenceFile(file)
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={saving}
              onClick={() => evidenceFileInput.current?.click()}
            >
              <Paperclip size={14} aria-hidden="true" />
              {evidenceFile ? "Replace evidence file" : "Attach evidence file"}
            </Button>
            {evidenceFile && (
              <AttachmentPreview
                file={evidenceFile}
                compact
                disabled={saving}
                onRemove={() => setEvidenceFile(null)}
              />
            )}
            <p className="m-0 text-xs text-muted-foreground">
              Enter text or attach one file up to 5 MB.
            </p>
          </div>
          {showFinancialVerification && (
            <AccordionSection title="Financial treatment verification">
              <p className="m-0 text-xs text-muted-foreground">
                Provide the verified treatment evidence for each agency and
                confirm the statutory bases.
              </p>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                SSS treatment evidence
                <FormInput name="sssEvidence" maxLength={500} />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                PhilHealth treatment evidence
                <FormInput name="philHealthEvidence" maxLength={500} />
              </label>
              <label className="grid gap-1.5 text-[11px] font-medium text-[color:var(--portal-secondary-text,#52627a)]">
                Pag-IBIG treatment evidence
                <FormInput name="pagIbigEvidence" maxLength={500} />
              </label>
              <label className="flex items-start gap-2 text-xs leading-5">
                <Checkbox name="unchangedStatutoryBases" /> Verified that all
                three statutory bases remain correct
              </label>
            </AccordionSection>
          )}
          {!formId && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <SidePanelButton type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save evidence"}
              </SidePanelButton>
            </div>
          )}
        </Form>
      )}
    </SidePanelSection>
  )
}

type SavedEarning = {
  id: string
  reference: string
  details: {
    kind: string
    amount: string
    earningYear: number
    earningName?: string
    taxClass: string
    evidence: string
    evidenceFile?: { id: string; name: string }
    sssEvidence: string
    philHealthEvidence: string
    pagIbigEvidence: string
    unchangedStatutoryBases: boolean
  }
}

function SavedEarningVerification({
  runId,
  employeeId,
}: {
  runId: string
  employeeId: string
}) {
  const url =
    "/api/payroll/runs/" +
    encodeURIComponent(runId) +
    "/benefits/" +
    encodeURIComponent(employeeId)
  const resource = useAsyncResource(
    (signal) => apiRequest<{ rows: SavedEarning[] }>(url, { signal }),
    [url],
  )
  const [selectedId, setSelectedId] = useState("")
  const [taxClass, setTaxClass] = useState("UNRESOLVED")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  // The API orders revisions newest first within each award reference.
  const latest = new Map<string, SavedEarning>()
  for (const row of resource.data?.rows ?? []) {
    if (!latest.has(row.reference)) latest.set(row.reference, row)
  }
  const awards = [...latest.values()].filter(({ details }) =>
    ["FIXED_BONUS", "OTHER_EARNINGS"].includes(details.kind),
  )
  const selected = awards.find(({ id }) => id === selectedId)

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || saving) return
    if (selected.details.kind === "FIXED_BONUS" && taxClass === "UNRESOLVED") {
      setError("Choose a tax classification.")
      return
    }
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setError("")
    try {
      await apiRequest(url, {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(fields),
          verifiesInputId: selected.id,
          taxClass,
          unchangedStatutoryBases: fields.has("unchangedStatutoryBases"),
        }),
      })
      setSelectedId("")
      resource.retry()
      sileo.success({
        title: "Verification evidence saved",
        description: "Recalculate the payroll run before submission.",
      })
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Verification evidence could not be saved.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <AccordionSection title="Verify a saved earning">
      {resource.loading && (
        <Alert variant="info">Loading saved earnings…</Alert>
      )}
      {resource.error && (
        <>
          <Alert>{resource.error}</Alert>
          <SidePanelButton variant="secondary" onClick={resource.retry}>
            Retry
          </SidePanelButton>
        </>
      )}
      {!resource.loading && !resource.error && awards.length === 0 && (
        <Alert variant="info">
          No saved one-time earnings for this employee in this run.
        </Alert>
      )}
      {awards.length > 0 && (
        <FilterSelect
          label="Saved earning"
          placeholder="Select a saved earning"
          value={selectedId}
          onChange={(id) => {
            setSelectedId(id)
            setTaxClass(
              awards.find((award) => award.id === id)?.details.taxClass ||
                "UNRESOLVED",
            )
            setError("")
          }}
          disabled={saving}
          className="w-full"
          triggerClassName="w-full"
          fitOptions
          options={awards.map(({ id, reference, details }) => ({
            value: id,
            label: [
              details.earningName || "Fixed one-time bonus",
              "₱" + details.amount,
              reference.length > 20
                ? reference.slice(0, 8) + "…" + reference.slice(-4)
                : reference,
            ].join(" · "),
          }))}
        />
      )}
      {selected && (
        <Form
          key={selected.id}
          onSubmit={verify}
          className="grid min-w-0 gap-3"
        >
          <p className="m-0 break-all text-xs text-muted-foreground">
            {selected.details.earningYear} · {selected.reference}
          </p>
          {error && <Alert>{error}</Alert>}
          {selected.details.kind === "FIXED_BONUS" && (
            <div className="grid gap-1.5 text-xs font-medium">
              <span>
                Tax classification <RequiredMark />
              </span>
              <FilterSelect
                label="Tax classification"
                value={taxClass}
                onChange={setTaxClass}
                disabled={saving}
                className="w-full"
                triggerClassName="w-full"
                fitOptions
                options={[
                  {
                    value: "UNRESOLVED",
                    label: "Pending verification",
                    disabled: true,
                  },
                  {
                    value: "ANNUAL_BENEFIT",
                    label:
                      "Qualifying annual benefit (can be non-taxable up to the remaining exemption)",
                  },
                  {
                    value: "SUPPLEMENTARY",
                    label: "Taxable supplementary compensation",
                  },
                ]}
              />
              <BonusTaxClassificationHelp />
            </div>
          )}
          <label className="grid gap-1.5 text-xs font-medium">
            <span>
              Supporting evidence{" "}
              {!selected.details.evidenceFile && <RequiredMark />}
            </span>
            <FormTextarea
              name="evidence"
              defaultValue={selected.details.evidence}
              maxLength={1500}
              required={!selected.details.evidenceFile}
            />
          </label>
          {(
            [
              ["sssEvidence", "SSS treatment evidence"],
              ["philHealthEvidence", "PhilHealth treatment evidence"],
              ["pagIbigEvidence", "Pag-IBIG treatment evidence"],
            ] as const
          ).map(([name, label]) => (
            <label key={name} className="grid gap-1.5 text-xs font-medium">
              <span>
                {label} <RequiredMark />
              </span>
              <FormInput
                name={name}
                defaultValue={selected.details[name]}
                maxLength={500}
                required
              />
            </label>
          ))}
          <label className="flex items-start gap-2 text-xs leading-5">
            <Checkbox
              name="unchangedStatutoryBases"
              defaultChecked={selected.details.unchangedStatutoryBases}
              required
            />
            <span>
              Verified that all three statutory bases remain correct{" "}
              <RequiredMark />
            </span>
          </label>
          <div className="flex justify-end">
            <SidePanelButton type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save verification evidence"}
            </SidePanelButton>
          </div>
        </Form>
      )}
    </AccordionSection>
  )
}
