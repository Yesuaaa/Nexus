"use client"

import { AccordionSection } from "@/components/ui/simple-accordion"
import { useState } from "react"
import { OverviewPanel } from "@/components/ui/overview-panel"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { Pill } from "@/components/ui/pill"
import { SettingsSwitchRow } from "@/components/ui/settings-section"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"

const labels = {
  ORDINARY: "Ordinary working day",
  REST_DAY: "Scheduled rest day",
  SPECIAL_DAY: "Special non-working holiday",
  SPECIAL_DAY_REST: "Special holiday and rest day",
  REGULAR_HOLIDAY: "Regular holiday",
  REGULAR_HOLIDAY_REST: "Regular holiday and rest day",
  DOUBLE_REGULAR: "Double regular holiday",
  DOUBLE_REGULAR_REST: "Double regular holiday and rest day",
  DOUBLE_SPECIAL: "Double special non-working holiday",
  DOUBLE_SPECIAL_REST: "Double special holiday and rest day",
} as const
type Classification = keyof typeof labels
type Rule = {
  classification: Classification
  firstHours: string | null
  overtime: string | null
}
type Policy = {
  id: string
  previousId: string | null
  name: string
  effectiveFrom: string
  reason: string
  enabled: boolean
  eligibilityGroups: string[]
  eligibilityNotes: string
  coverageConfirmed: boolean
  policyReference: string
  monthlyAnnualDays: string | null
  monthlyNormalHours: string | null
  dailyNormalHours: string | null
  monthlyOvertimeThresholdMinutes: number | null
  dailyOvertimeThresholdMinutes: number | null
  hourlyOvertimeThresholdMinutes: number | null
  nightEnabled: boolean
  nightPercent: string | null
  nightStart: string | null
  nightEnd: string | null
  status: string
  createdBy: string
  createdAt: string
  reviewedBy: string | null
  reviewedAt: string | null
  activatedBy: string | null
  activatedAt: string | null
  rules: Rule[]
}
type Draft = Omit<
  Policy,
  | "id"
  | "status"
  | "createdBy"
  | "createdAt"
  | "reviewedBy"
  | "reviewedAt"
  | "activatedBy"
  | "activatedAt"
>
const blank = (): Draft => ({
  previousId: null,
  name: "",
  effectiveFrom: "",
  reason: "",
  enabled: false,
  eligibilityGroups: [],
  eligibilityNotes: "",
  coverageConfirmed: false,
  policyReference: "",
  monthlyAnnualDays: null,
  monthlyNormalHours: null,
  dailyNormalHours: null,
  monthlyOvertimeThresholdMinutes: null,
  dailyOvertimeThresholdMinutes: null,
  hourlyOvertimeThresholdMinutes: null,
  nightEnabled: false,
  nightPercent: null,
  nightStart: null,
  nightEnd: null,
  rules: (Object.keys(labels) as Classification[]).map((classification) => ({
    classification,
    firstHours: null,
    overtime: null,
  })),
})
const grid =
  "grid grid-cols-[minmax(180px,2fr)_minmax(110px,1fr)_minmax(110px,1fr)] items-center gap-3 px-3 py-2"

export function PremiumPaySettings({ canManage }: { canManage: boolean }) {
  const path = "/api/payroll/settings/premium-policies"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{ current: Policy | null; rows: Policy[] }>(path, { signal }),
    [],
    { fallbackError: "Couldn't load overtime and pay differential policies." },
  )
  const [draft, setDraft] = useState<Draft>(blank)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [activation, setActivation] = useState<Policy | null>(null)
  const update = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }))
  const loadDraft = (policy: Policy) =>
    setDraft({
      previousId: policy.id,
      name: policy.name,
      effectiveFrom: policy.effectiveFrom.slice(0, 10),
      reason: "",
      enabled: policy.enabled,
      eligibilityGroups: policy.eligibilityGroups,
      eligibilityNotes: policy.eligibilityNotes,
      coverageConfirmed: policy.coverageConfirmed,
      policyReference: policy.policyReference,
      monthlyAnnualDays: policy.monthlyAnnualDays,
      monthlyNormalHours: policy.monthlyNormalHours,
      dailyNormalHours: policy.dailyNormalHours,
      monthlyOvertimeThresholdMinutes:
        policy.monthlyOvertimeThresholdMinutes ?? null,
      dailyOvertimeThresholdMinutes:
        policy.dailyOvertimeThresholdMinutes ?? null,
      hourlyOvertimeThresholdMinutes:
        policy.hourlyOvertimeThresholdMinutes ?? null,
      nightEnabled: policy.nightEnabled,
      nightPercent: policy.nightPercent,
      nightStart: policy.nightStart,
      nightEnd: policy.nightEnd,
      rules: (Object.keys(labels) as Classification[]).map(
        (classification) =>
          policy.rules.find(
            (rule) => rule.classification === classification,
          ) ?? { classification, firstHours: null, overtime: null },
      ),
    })
  async function submit(endpoint: string, payload?: Draft) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await apiRequest(path + endpoint, {
        method: "POST",
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      })
      if (payload) setDraft(blank())
      setActivation(null)
      resource.retry()
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't update the premium policy."))
    } finally {
      setBusy(false)
    }
  }
  const field = (
    label: string,
    key:
      | "name"
      | "effectiveFrom"
      | "policyReference"
      | "monthlyAnnualDays"
      | "monthlyNormalHours"
      | "dailyNormalHours"
      | "nightPercent"
      | "nightStart"
      | "nightEnd",
    type = "text",
  ) => (
    <label className="grid gap-1 text-sm">
      {label}
      <FormInput
        type={type}
        value={draft[key] ?? ""}
        disabled={!canManage || busy}
        onChange={(event) => update(key, event.target.value)}
      />
    </label>
  )
  return (
    <div className="grid min-w-0 gap-4">
      <Alert>
        Payroll uses applicable policies and approved work records to calculate
        overtime and pay differentials when a run is calculated.
      </Alert>
      {resource.error && <Alert>{resource.error}</Alert>}
      {error && <Alert role="alert">{error}</Alert>}
      {resource.loading && (
        <p role="status">Loading overtime and pay differential policies…</p>
      )}
      {canManage && (
        <>
          <OverviewPanel
            variant="compact"
            title="Draft policy"
            description="Save each change as a new draft revision. Coverage and eligibility require EXP confirmation."
          >
            <div className="grid gap-3 md:grid-cols-2">
              {field("Configuration name", "name")}
              {field("Effective date", "effectiveFrom", "date")}
              {field("Policy reference", "policyReference")}
              <label className="grid gap-1 text-sm">
                Employee eligibility criteria
                <FormTextarea
                  value={draft.eligibilityNotes}
                  onChange={(event) =>
                    update("eligibilityNotes", event.target.value)
                  }
                  disabled={busy}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Change reason
                <FormTextarea
                  value={draft.reason}
                  onChange={(event) => update("reason", event.target.value)}
                  disabled={busy}
                />
              </label>
            </div>
            <p className="text-xs">
              Pay basis alone does not determine statutory coverage. Document
              the approved eligibility criteria above.
            </p>
            <SettingsSwitchRow
              label="Enable overtime configuration"
              description="This does not enable payroll calculations."
              checked={draft.enabled}
              onChange={(event) => update("enabled", event.target.checked)}
              disabled={busy}
            />
            <SettingsSwitchRow
              label="Coverage has been confirmed"
              description="Confirm the policy reference and covered employee groups before requesting review."
              checked={draft.coverageConfirmed}
              onChange={(event) =>
                update("coverageConfirmed", event.target.checked)
              }
              disabled={busy}
            />
            {(["MONTHLY", "DAILY", "HOURLY"] as const).map((group) => (
              <SettingsSwitchRow
                key={group}
                label={`${group[0]}${group.slice(1).toLowerCase()} employees`}
                description="Include this pay basis in the policy."
                checked={draft.eligibilityGroups.includes(group)}
                onChange={(event) =>
                  update(
                    "eligibilityGroups",
                    event.target.checked
                      ? [...draft.eligibilityGroups, group]
                      : draft.eligibilityGroups.filter(
                          (item) => item !== group,
                        ),
                  )
                }
                disabled={busy}
              />
            ))}
          </OverviewPanel>
          <OverviewPanel
            variant="compact"
            title="Overtime and pay differential rates"
            description="Enter separate multipliers for the first hours and overtime. Blank values are allowed in drafts; review requires a complete matrix."
          >
            <ResponsiveDataTable
              label="Overtime and pay differential rates"
              className="overflow-x-auto"
            >
              <ResponsiveDataTableHeader rowClassName={grid}>
                {["Work classification", "First hours (×)", "Overtime (×)"].map(
                  (title) => (
                    <ResponsiveDataTableColumnHeader key={title}>
                      {title}
                    </ResponsiveDataTableColumnHeader>
                  ),
                )}
              </ResponsiveDataTableHeader>
              <ResponsiveDataTableBody>
                {draft.rules.map((rule) => (
                  <ResponsiveDataTableRow
                    key={rule.classification}
                    className={grid}
                  >
                    <ResponsiveDataTableCell>
                      {labels[rule.classification]}
                    </ResponsiveDataTableCell>
                    {(["firstHours", "overtime"] as const).map((key) => (
                      <ResponsiveDataTableCell key={key}>
                        <FormInput
                          aria-label={`${labels[rule.classification]} ${key === "firstHours" ? "first hours" : "overtime"} multiplier`}
                          inputMode="decimal"
                          value={rule[key] ?? ""}
                          disabled={busy}
                          onChange={(event) =>
                            update(
                              "rules",
                              draft.rules.map((item) =>
                                item.classification === rule.classification
                                  ? {
                                      ...item,
                                      [key]: event.target.value || null,
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      </ResponsiveDataTableCell>
                    ))}
                  </ResponsiveDataTableRow>
                ))}
              </ResponsiveDataTableBody>
            </ResponsiveDataTable>
          </OverviewPanel>
          <AccordionSection title="Advanced calculation settings">
            <OverviewPanel
              variant="compact"
              title="Night Shift Differential"
              description="Set the extra percentage and the local hours when it applies."
            >
              <SettingsSwitchRow
                label="Enable night differential configuration"
                description="Coverage and minimum rates must be reviewed."
                checked={draft.nightEnabled}
                onChange={(event) =>
                  update("nightEnabled", event.target.checked)
                }
                disabled={busy}
              />
              <div className="grid gap-3 md:grid-cols-3">
                {field("Differential (%)", "nightPercent")}
                {field("Start time", "nightStart", "time")}
                {field("End time", "nightEnd", "time")}
              </div>
            </OverviewPanel>
            <OverviewPanel
              variant="compact"
              title="Overtime thresholds"
              description="Set the applicable overtime threshold in worked minutes for each pay basis. Leave unconfirmed values blank; scheduled hours and rate-derivation hours do not establish this threshold."
            >
              <div className="grid gap-3 md:grid-cols-3">
                {(
                  [
                    ["Monthly", "monthlyOvertimeThresholdMinutes"],
                    ["Daily", "dailyOvertimeThresholdMinutes"],
                    ["Hourly", "hourlyOvertimeThresholdMinutes"],
                  ] as const
                ).map(([label, key]) => (
                  <label key={key} className="grid gap-1 text-sm">
                    {label} overtime threshold (minutes)
                    <FormInput
                      type="number"
                      min={1}
                      max={1440}
                      step={1}
                      value={draft[key] ?? ""}
                      disabled={busy}
                      onChange={(event) =>
                        update(
                          key,
                          event.target.value
                            ? Number(event.target.value)
                            : null,
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            </OverviewPanel>
            <OverviewPanel
              variant="compact"
              title="Rate Derivation Policy"
              description="Leave values blank until EXP confirms the applicable policy."
            >
              <div className="grid gap-3 md:grid-cols-3">
                {field("Monthly annual paid days", "monthlyAnnualDays")}
                {field("Monthly normal paid hours", "monthlyNormalHours")}
                {field("Daily normal paid hours", "dailyNormalHours")}
              </div>
              <p className="text-xs">
                Hourly employees use their existing hourly basic rate. The
                policy reference above records the source for these assumptions.
              </p>
            </OverviewPanel>
          </AccordionSection>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              Saved drafts require review and activation before they can apply
              to payroll.
            </p>
            <Button
              type="button"
              onClick={() => void submit("", draft)}
              disabled={busy}
            >
              Save draft revision
            </Button>
          </div>
        </>
      )}
      <OverviewPanel
        variant="compact"
        title="Policy history"
        description="Active revisions apply from their effective dates until the next active revision. Drafts do not affect payroll."
      >
        {resource.data && !resource.data.current && (
          <p className="text-sm text-muted-foreground">
            No active premium policy.
          </p>
        )}
        {resource.data && !resource.data.rows.length && (
          <p className="text-sm text-muted-foreground">
            No policy revisions have been recorded.
          </p>
        )}
        <div className="grid gap-3">
          {resource.data?.rows.map((policy) => (
            <div
              key={policy.id}
              className="grid min-w-0 gap-3 rounded-lg border border-border p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold">
                    {policy.name}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Effective {policy.effectiveFrom.slice(0, 10)}
                  </p>
                </div>
                <Pill tone={policy.status === "ACTIVE" ? "success" : "neutral"}>
                  {policy.status === "ACTIVE"
                    ? resource.data?.current?.id === policy.id
                      ? "Current"
                      : policy.effectiveFrom.slice(0, 10) >
                          new Intl.DateTimeFormat("en-CA", {
                            timeZone: "Asia/Manila",
                          }).format(new Date())
                        ? "Scheduled"
                        : "Past"
                    : policy.status.charAt(0) +
                      policy.status.slice(1).toLowerCase()}
                </Pill>
              </div>
              <dl className="grid gap-3 border-t border-border pt-3 text-xs sm:grid-cols-3">
                <div className="min-w-0">
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="mt-1 break-words">{policy.createdBy}</dd>
                  <dd className="text-muted-foreground">
                    {new Date(policy.createdAt).toLocaleString()}
                  </dd>
                </div>
                {policy.reviewedBy && policy.reviewedAt && (
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Reviewed</dt>
                    <dd className="mt-1 break-words">{policy.reviewedBy}</dd>
                    <dd className="text-muted-foreground">
                      {new Date(policy.reviewedAt).toLocaleString()}
                    </dd>
                  </div>
                )}
                {policy.activatedBy && policy.activatedAt && (
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Activated</dt>
                    <dd className="mt-1 break-words">{policy.activatedBy}</dd>
                    <dd className="text-muted-foreground">
                      {new Date(policy.activatedAt).toLocaleString()}
                    </dd>
                  </div>
                )}
                {policy.reason && (
                  <div className="min-w-0 sm:col-span-3">
                    <dt className="text-muted-foreground">Reason for change</dt>
                    <dd className="mt-1 break-words">{policy.reason}</dd>
                  </div>
                )}
              </dl>
              <AccordionSection title="View revision values">
                <p className="text-xs">
                  Configuration: {policy.enabled ? "Enabled" : "Disabled"} ·
                  Previous revision: {policy.previousId ?? "None"} · Eligible:{" "}
                  {policy.eligibilityGroups.join(", ") || "Not configured"} ·
                  Coverage:{" "}
                  {policy.coverageConfirmed ? "Confirmed" : "Awaiting review"} ·
                  Reference: {policy.policyReference || "Not configured"} ·
                  Criteria: {policy.eligibilityNotes || "Not configured"}
                </p>
                <p className="text-xs">
                  Monthly factor: {policy.monthlyAnnualDays ?? "—"} days /{" "}
                  {policy.monthlyNormalHours ?? "—"} hours · Daily hours:{" "}
                  {policy.dailyNormalHours ?? "—"} · Night:{" "}
                  {policy.nightEnabled
                    ? `${policy.nightPercent ?? "—"}% ${policy.nightStart ?? "—"}–${policy.nightEnd ?? "—"}`
                    : "Disabled"}
                </p>
                <p className="text-xs">
                  Overtime thresholds (minutes): Monthly{" "}
                  {policy.monthlyOvertimeThresholdMinutes ?? "—"} · Daily{" "}
                  {policy.dailyOvertimeThresholdMinutes ?? "—"} · Hourly{" "}
                  {policy.hourlyOvertimeThresholdMinutes ?? "—"}
                </p>
                {policy.rules.map((rule) => (
                  <p key={rule.classification} className="text-xs">
                    {labels[rule.classification]}: {rule.firstHours ?? "—"}×
                    first hours, {rule.overtime ?? "—"}× overtime
                  </p>
                ))}
              </AccordionSection>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => loadDraft(policy)}
                    disabled={busy}
                  >
                    Edit as new draft
                  </Button>
                  {policy.status === "DRAFT" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void submit(`/${policy.id}/review`)}
                      disabled={busy}
                    >
                      Review draft
                    </Button>
                  )}
                  {policy.status === "REVIEWED" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setActivation(policy)}
                      disabled={busy}
                    >
                      Activate
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </OverviewPanel>
      {activation && (
        <ConfirmationDialog
          title="Activate premium policy"
          description="This activates the reviewed configuration from its effective date. Payroll calculations remain unchanged."
          confirmLabel="Activate policy"
          pendingLabel="Activating…"
          pending={busy}
          destructive={false}
          error={error}
          onClose={() => setActivation(null)}
          onConfirm={() => void submit(`/${activation.id}/activate`)}
        />
      )}
    </div>
  )
}
