"use client"
import { DataTableEmptyState } from "@/components/ui/responsive-data-table"
import { useState, useSyncExternalStore, type FormEvent } from "react"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { ApiError, apiRequest } from "@/features/auth/api/auth-api"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { Form } from "@/components/ui/form"
import { SettingsSection } from "@/components/ui/settings-section"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Skeleton } from "@/components/ui/skeleton"
import { keepTyped, staleSaveMessage } from "../model/stale-save"

type Configuration = {
  defaultTerms: string
  defaultDueDays: number
  invoicePrefix: string
  reminderOffset?: number | null
  version: number
}
type Method = { id: string; label: string }
type Settings = { configuration: Configuration; methods: Method[] }

const settingsLayout =
  "grid max-w-5xl items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
const dateFormat = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "UTC",
})

function ReadOnlyNote() {
  return (
    <Alert variant="info">
      <strong>Read-only access.</strong> Authorized administrators can change
      these billing settings.
    </Alert>
  )
}

const configurationValues = (config: Configuration) => ({
  terms: config.defaultTerms,
  days: String(config.defaultDueDays),
  offset: config.reminderOffset == null ? "" : String(config.reminderOffset),
  prefix: config.invoicePrefix,
})

function ConfigurationForm({
  title,
  config,
  canManage,
  onReload,
}: {
  title: string
  config: Configuration
  canManage: boolean
  onReload: () => void
}) {
  const [values, setValues] = useState(() => configurationValues(config))
  const [opened, setOpened] = useState(config)
  if (opened.version !== config.version) {
    // A newer version loaded, so fields left alone must not save old values.
    setOpened(config)
    setValues(
      keepTyped(
        values,
        configurationValues(opened),
        configurationValues(config),
      ),
    )
  }
  const { terms, days, offset, prefix } = values
  const change = (next: Partial<typeof values>) =>
    setValues((current) => ({ ...current, ...next }))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const billingTerms = title === "Billing Configuration"
  const dueDays = Number(days)
  const validDays =
    days !== "" && Number.isInteger(dueDays) && dueDays >= 0 && dueDays <= 365
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Manila",
  })
  const invoiceDate = new Date(`${today}T00:00:00Z`)
  const dueDate = new Date(invoiceDate)
  if (validDays) dueDate.setUTCDate(dueDate.getUTCDate() + dueDays)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || pending) return
    setPending(true)
    setError("")
    try {
      await apiRequest("/api/billing/settings", {
        method: "PATCH",
        body: JSON.stringify({
          defaultTerms: billingTerms ? terms : config.defaultTerms,
          defaultDueDays: billingTerms ? Number(days) : config.defaultDueDays,
          invoicePrefix: billingTerms ? config.invoicePrefix : prefix,
          ...(billingTerms
            ? { reminderOffset: offset === "" ? null : Number(offset) }
            : {}),
          version: config.version,
        }),
      })
      onReload()
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) {
        setError(staleSaveMessage("configuration"))
        onReload()
      } else setError(errorMessage(reason, "Could not save billing settings."))
    } finally {
      setPending(false)
    }
  }
  return (
    <div className={settingsLayout}>
      <SettingsSection
        title={
          billingTerms ? "Default billing terms" : "Numbering configuration"
        }
        description={
          billingTerms
            ? "These defaults apply when preparing new invoices."
            : undefined
        }
      >
        {canManage ? (
          <Form className="grid gap-4 text-sm" onSubmit={submit}>
            {billingTerms ? (
              <>
                <div className="grid gap-1.5" data-validation-field>
                  <label className="font-medium" htmlFor="billing-terms">
                    Default payment terms
                  </label>
                  <FormTextarea
                    id="billing-terms"
                    maxLength={2000}
                    value={terms}
                    onChange={(event) => change({ terms: event.target.value })}
                  />
                </div>
                <div className="grid max-w-56 gap-1.5" data-validation-field>
                  <label className="font-medium" htmlFor="billing-days">
                    Default due period (days)
                  </label>
                  <FormInput
                    id="billing-days"
                    type="number"
                    min={0}
                    max={365}
                    required
                    aria-describedby="billing-days-help"
                    value={days}
                    onChange={(event) => change({ days: event.target.value })}
                  />
                </div>
                <p
                  id="billing-days-help"
                  className="text-xs text-muted-foreground"
                >
                  Calendar days from the invoice date. Use 0 for payment due on
                  receipt.
                </p>
                <div className="grid max-w-56 gap-1.5" data-validation-field>
                  <label htmlFor="reminder-offset" className="font-medium">
                    Payment reminder offset
                  </label>
                  <FormInput
                    id="reminder-offset"
                    type="number"
                    min={-90}
                    max={90}
                    step={1}
                    aria-describedby="reminder-help"
                    value={offset}
                    onChange={(event) => change({ offset: event.target.value })}
                  />
                </div>
                <p id="reminder-help" className="text-xs text-muted-foreground">
                  Negative days are before the due date. Positive days are after
                  it. Leave blank to disable local reminders.
                </p>
              </>
            ) : (
              <div className="grid gap-1.5" data-validation-field>
                <label className="font-medium" htmlFor="billing-prefix">
                  Invoice prefix
                </label>
                <FormInput
                  id="billing-prefix"
                  required
                  maxLength={20}
                  pattern="[A-Z0-9]{1,20}"
                  aria-describedby="billing-prefix-help"
                  value={prefix}
                  onChange={(event) =>
                    change({ prefix: event.target.value.toUpperCase() })
                  }
                />
                <p
                  id="billing-prefix-help"
                  className="text-xs leading-5 text-muted-foreground"
                >
                  New invoice numbers use this prefix and a unique sequence.
                  Existing numbers stay unchanged.
                </p>
              </div>
            )}
            {error && <Alert>{error}</Alert>}
            <Button
              className="justify-self-start"
              type="submit"
              variant="brand"
              disabled={pending}
            >
              {pending
                ? "Saving…"
                : billingTerms
                  ? "Save settings"
                  : "Save numbering"}
            </Button>
          </Form>
        ) : (
          <dl className="grid gap-4 text-sm">
            {billingTerms ? (
              <>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Default payment terms
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {config.defaultTerms.trim() ||
                      "No default terms configured"}
                  </dd>
                </div>
                <div className="border-t border-border pt-3">
                  <dt className="text-xs text-muted-foreground">
                    Default due period
                  </dt>
                  <dd className="mt-1 font-medium tabular-nums">
                    {config.defaultDueDays === 0
                      ? "Due on receipt"
                      : `${config.defaultDueDays} ${config.defaultDueDays === 1 ? "day" : "days"}`}
                  </dd>
                </div>
                <div className="border-t border-border pt-3">
                  <dt className="text-xs text-muted-foreground">
                    Payment reminder offset
                  </dt>
                  <dd>
                    {config.reminderOffset == null
                      ? "Disabled"
                      : config.reminderOffset + " days from due date"}
                  </dd>
                </div>
              </>
            ) : (
              <div>
                <dt className="text-xs text-muted-foreground">
                  Invoice prefix
                </dt>
                <dd className="mt-1 [overflow-wrap:anywhere]">
                  <span className="font-medium">{config.invoicePrefix}</span>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    The prefix applies to new invoice drafts. Existing numbers
                    stay unchanged.
                  </p>
                </dd>
              </div>
            )}
          </dl>
        )}
      </SettingsSection>
      <div className="grid min-w-0 gap-4">
        {billingTerms ? (
          <SettingsSection
            title="Configuration preview"
            description="Example using today’s invoice date in Manila."
          >
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Payment due period
                </dt>
                <dd className="font-semibold">
                  {validDays
                    ? dueDays === 0
                      ? "Due on receipt"
                      : `Net ${dueDays}`
                    : "Enter a valid due period"}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Example invoice date
                  </dt>
                  <dd>{dateFormat.format(invoiceDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Example due date
                  </dt>
                  <dd>
                    {validDays ? dateFormat.format(dueDate) : "Unavailable"}
                  </dd>
                </div>
              </div>
            </dl>
          </SettingsSection>
        ) : (
          <SettingsSection
            title="Number format preview"
            description="Invoice prefix followed by a unique sequence."
          >
            <p className="rounded-lg bg-muted p-3 font-mono text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
              {/^[A-Z0-9]{1,20}$/.test(prefix)
                ? `${prefix}-000001`
                : "Enter a valid prefix"}
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Illustrative format only. An invoice number is assigned when a
              draft is created.
            </p>
          </SettingsSection>
        )}
      </div>
    </div>
  )
}
function PaymentMethods({
  methods,
  canCreate,
  canDelete,
  onSaved,
}: {
  methods: Method[]
  canCreate: boolean
  canDelete: boolean
  onSaved: () => void
}) {
  const [label, setLabel] = useState("")
  const [adding, setAdding] = useState(false)
  const [selected, setSelected] = useState<Method | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function change(path: string, method: string, body?: object) {
    if (pending || (method === "DELETE" ? !canDelete : !canCreate)) return
    setPending(true)
    setError("")
    try {
      await apiRequest(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      setLabel("")
      setAdding(false)
      setSelected(null)
      onSaved()
    } catch (reason) {
      setError(errorMessage(reason, "Could not update payment methods."))
    } finally {
      setPending(false)
    }
  }
  const addAction = canCreate && !adding && (
    <Button variant="brand" onClick={() => setAdding(true)}>
      Add payment method
    </Button>
  )
  return (
    <div className="grid max-w-5xl gap-4">
      <SettingsSection
        title="Configured methods"
        description="These labels describe manually recorded payments. They do not connect to a payment gateway."
      >
        {methods.length ? (
          <div className="grid gap-4">
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {methods.map((method) => (
                <li
                  key={method.id}
                  className="flex min-w-0 items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                    {method.label}
                  </span>
                  {canDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Remove ${method.label}`}
                      onClick={() => setSelected(method)}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {addAction && <div className="justify-self-end">{addAction}</div>}
          </div>
        ) : (
          <DataTableEmptyState
            title="No payment methods configured"
            description={
              canCreate
                ? "Add a label such as Bank Transfer, GCash, or Cash."
                : "Authorized administrators can add labels for manually recorded payments."
            }
            action={addAction}
          />
        )}
        {canCreate && adding && (
          <Form
            className="mt-4 grid max-w-sm gap-3 text-sm"
            onSubmit={(event) => {
              event.preventDefault()
              void change("/api/billing/payment-methods", "POST", { label })
            }}
          >
            <div className="grid gap-1.5" data-validation-field>
              <label className="font-medium" htmlFor="method-label">
                Payment method label
              </label>
              <FormInput
                id="method-label"
                required
                maxLength={100}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="brand" disabled={pending}>
                {pending ? "Adding…" : "Add method"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setAdding(false)
                  setLabel("")
                  setError("")
                }}
              >
                Cancel
              </Button>
            </div>
          </Form>
        )}
        {error && !selected && <Alert className="mt-4">{error}</Alert>}
      </SettingsSection>
      {selected && (
        <ConfirmationDialog
          title="Remove payment method?"
          subject={selected.label}
          description="Methods used by recorded payments cannot be removed."
          confirmLabel="Remove"
          pendingLabel="Removing…"
          pending={pending}
          error={error}
          onClose={() => {
            setSelected(null)
            setError("")
          }}
          onConfirm={() =>
            void change(
              `/api/billing/payment-methods/${encodeURIComponent(selected.id)}`,
              "DELETE",
            )
          }
        />
      )}
    </div>
  )
}
const settingsTabs = [
  ["billing-defaults", "Billing defaults"],
  ["payment-methods", "Payment methods"],
  ["invoice-numbering", "Invoice numbering"],
] as const

function subscribeToSettingsTab(onChange: () => void) {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

function activeSettingsTab() {
  const hash = window.location.hash.slice(1)
  return (
    settingsTabs.find(([value]) => value === hash)?.[0] ?? "billing-defaults"
  )
}

export function BillingSettings() {
  const account = usePortalAccount()
  const canManage =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-settings", "edit")
  const canCreate =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-settings", "create")
  const canDelete =
    canManageBilling(account) &&
    canUseAdminPage(account, "billing-settings", "delete")
  const result = useAsyncResource(
    (signal) => apiRequest<Settings>("/api/billing/settings", { signal }),
    [],
    { fallbackError: "Could not load billing settings." },
  )
  const activeTab = useSyncExternalStore(
    subscribeToSettingsTab,
    activeSettingsTab,
    () => "billing-defaults",
  )
  if (result.loading && !result.data)
    return (
      <div className={`mt-5 ${settingsLayout}`} role="status">
        <span className="sr-only">Loading billing settings…</span>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    )
  const loadError = (
    <div className="grid max-w-lg justify-items-start gap-3">
      <Alert>{result.error || "Could not load billing settings."}</Alert>
      <Button variant="outline" size="sm" onClick={result.retry}>
        Try again
      </Button>
    </div>
  )
  if (!result.data) return <div className="mt-5">{loadError}</div>
  return (
    <section className="mt-5 grid gap-4">
      {result.error && loadError}
      {!canManage && !canCreate && !canDelete && <ReadOnlyNote />}
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          window.location.hash = value
        }}
        className="min-w-0"
      >
        <TabsList variant="underline" aria-label="Billing settings sections">
          {settingsTabs.map(([value, label]) => (
            <TabsTrigger key={value} value={value} variant="underline">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent
          value="billing-defaults"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          <ConfigurationForm
            title="Billing Configuration"
            config={result.data.configuration}
            canManage={canManage}
            onReload={result.retry}
          />
        </TabsContent>
        <TabsContent
          value="payment-methods"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          <PaymentMethods
            methods={result.data.methods}
            canCreate={canCreate}
            canDelete={canDelete}
            onSaved={result.retry}
          />
        </TabsContent>
        <TabsContent
          value="invoice-numbering"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          <ConfigurationForm
            title="Invoice Numbering"
            config={result.data.configuration}
            canManage={canManage}
            onReload={result.retry}
          />
        </TabsContent>
      </Tabs>
    </section>
  )
}
