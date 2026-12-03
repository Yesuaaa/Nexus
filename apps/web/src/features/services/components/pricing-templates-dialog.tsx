"use client"

import { FormInput } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"

import { Form } from "@/components/ui/form"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"

import { useState, type FormEvent, type ReactNode } from "react"
import { sileo } from "@/lib/toast"
import { focusRing } from "@/components/layout/styles"
import { InlineConfirm } from "@/components/ui/inline-confirm"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SheetClose } from "@/components/ui/sheet"
import {
  SidePanel,
  SidePanelAlert,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { cn } from "@/lib/utils"
import {
  deletePricingTemplate,
  updatePricingTemplate,
  type PricingTemplate,
} from "../api/services-api"
import { needsAmount, PriceFields } from "./service-price-fields"
import { errorMessage } from "@/lib/error-message"
import { LETTERS_ONLY_NAME_PATTERN } from "@/lib/validation"
import { isValidCurrency } from "../model/pricing-validation"

const inputClass = `h-10 w-full min-w-0 rounded-lg border border-[color:var(--portal-control-border,#d6dfec)] bg-background px-3 text-sm ${focusRing}`
const fieldClass = formFieldClass
const labelClass = "text-xs font-semibold"
const selectionId = "managed-template-selection"
const deleteButtonId = "managed-template-delete"

/** Focus an element once React has committed the view that renders it. */
function focusAfterRender(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus())
}

function TemplateEditor({
  template,
  selector,
  confirmingDelete,
  onStartDelete,
  onCancelDelete,
  onSaved,
  onDeleted,
  onPendingChange,
}: {
  template: PricingTemplate
  /** Template picker shown above the fields. */
  selector: ReactNode
  confirmingDelete: boolean
  onStartDelete: () => void
  onCancelDelete: () => void
  onSaved: (template: PricingTemplate) => void
  onDeleted: (id: string) => void
  onPendingChange: (pending: boolean) => void
}) {
  const [name, setName] = useState(template.name)
  const [model, setModel] = useState(template.pricingModel)
  const [amount, setAmount] = useState(template.amount ?? "")
  const [currency, setCurrency] = useState(template.currency)
  const [interval, setInterval] = useState(template.billingInterval)
  const [isPublic, setIsPublic] = useState(template.isPublic)
  const [pending, setPending] = useState(false)
  // Save errors show at the top of the body; delete errors inside the confirm.
  const [error, setError] = useState("")
  const [deleteError, setDeleteError] = useState("")
  const linkedServices = template.services ?? []
  const nameIssue =
    name.length > 0
      ? !LETTERS_ONLY_NAME_PATTERN.test(name.trim())
        ? "Template name must contain letters and spaces only"
        : name.trim().length < 2
          ? "Enter a template name with at least 2 characters"
          : ""
      : ""
  const currencyIssue =
    currency.length > 0 && !isValidCurrency(currency)
      ? "Enter a recognized three-letter currency code, such as PHP or USD"
      : ""

  function setBusy(value: boolean) {
    setPending(value)
    onPendingChange(value)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    if (pending) return
    if (name.trim().length < 2) {
      setError("Enter a template name with at least 2 characters")
      return
    }
    if (!LETTERS_ONLY_NAME_PATTERN.test(name.trim())) {
      setError("Template name must contain letters and spaces only")
      return
    }
    if (!isValidCurrency(currency)) {
      setError(
        "Enter a recognized three-letter currency code, such as PHP or USD",
      )
      return
    }
    if (
      needsAmount(model) &&
      (!Number.isFinite(Number(amount)) || Number(amount) <= 0)
    ) {
      setError("Enter a valid price")
      return
    }
    if (model === "RECURRING" && !interval) {
      setError("Select a billing interval")
      return
    }
    setBusy(true)
    setError("")
    try {
      const saved = await updatePricingTemplate(template.id, {
        name: name.trim(),
        pricingModel: model,
        currency: currency.toUpperCase(),
        amount: needsAmount(model) ? Number(amount) : null,
        billingInterval: model === "RECURRING" ? interval : null,
        isPublic,
      })
      onSaved(saved)
      sileo.success({
        title: "Pricing template updated",
        description: `${saved.name} was saved successfully.`,
      })
    } catch (caught) {
      setError(
        errorMessage(
          caught,
          "Couldn't update the pricing template. Please try again.",
        ),
      )
    } finally {
      setBusy(false)
    }
  }

  function startDelete() {
    setError("")
    setDeleteError("")
    onStartDelete()
  }

  async function remove() {
    if (pending || linkedServices.length > 0) return
    setBusy(true)
    setDeleteError("")
    try {
      await deletePricingTemplate(template.id)
      onDeleted(template.id)
      sileo.success({
        title: "Pricing template deleted",
        description: `${template.name} was deleted.`,
      })
    } catch (caught) {
      setDeleteError(
        errorMessage(
          caught,
          "Couldn't delete the pricing template. Please try again.",
        ),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => void save(event)}
    >
      <SidePanelBody>
        {error && <SidePanelAlert>{error}</SidePanelAlert>}
        {selector}
        <fieldset
          disabled={pending}
          className="m-0 grid min-w-0 gap-4 border-0 p-0"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_96px] items-start gap-3">
            <div className={fieldClass}>
              <label className={labelClass} htmlFor="managed-template-name">
                Template Name
              </label>
              <FormInput
                id="managed-template-name"
                aria-invalid={Boolean(nameIssue)}
                aria-describedby={
                  nameIssue ? "managed-template-name-error" : undefined
                }
                value={name}
                onChange={(event) => {
                  event.currentTarget.setCustomValidity(
                    event.target.value.trim() &&
                      !LETTERS_ONLY_NAME_PATTERN.test(event.target.value.trim())
                      ? "Template name must contain letters and spaces only"
                      : "",
                  )
                  setName(event.target.value)
                }}
                minLength={2}
                maxLength={100}
                required
              />
              {nameIssue && (
                <p
                  id="managed-template-name-error"
                  role="status"
                  className="m-0 text-[11px] leading-5 font-normal text-[color:var(--portal-danger,#bc3649)]"
                >
                  {nameIssue}
                </p>
              )}
            </div>
            <div className={fieldClass}>
              <label className={labelClass} htmlFor="managed-template-currency">
                Currency
              </label>
              <FormInput
                id="managed-template-currency"
                aria-invalid={Boolean(currencyIssue)}
                aria-describedby={
                  currencyIssue ? "managed-template-currency-error" : undefined
                }
                value={currency}
                onChange={(event) => {
                  const value = event.target.value.toUpperCase()
                  event.currentTarget.setCustomValidity(
                    value && !isValidCurrency(value)
                      ? "Enter a recognized three-letter currency code, such as PHP or USD"
                      : "",
                  )
                  setCurrency(value)
                }}
                pattern="[A-Z]{3}"
                title="Use a recognized three-letter currency code, such as PHP or USD"
                maxLength={3}
                required
              />
              {currencyIssue && (
                <p
                  id="managed-template-currency-error"
                  role="status"
                  className="m-0 text-[11px] leading-5 font-normal text-[color:var(--portal-danger,#bc3649)] [overflow-wrap:anywhere]"
                >
                  {currencyIssue}
                </p>
              )}
            </div>
          </div>
          <PriceFields
            idPrefix="managed-template"
            model={model}
            amount={amount}
            currency={currency}
            billingInterval={interval}
            onModelChange={(value) => {
              setModel(value)
              if (value !== "RECURRING") setInterval(null)
            }}
            onAmountChange={setAmount}
            onBillingIntervalChange={setInterval}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            Display pricing publicly
          </label>
          <div className="rounded-lg border border-[color:var(--portal-border,#dce3ed)] bg-[var(--portal-elevated,#f1f5fc)] p-3 text-xs leading-5 text-[color:var(--portal-muted-foreground,#526686)]">
            {linkedServices.length > 0 ? (
              <>
                <p className="m-0">
                  Used by {linkedServices.length}{" "}
                  {linkedServices.length === 1 ? "service" : "services"}:{" "}
                  {linkedServices.map((service) => service.name).join(", ")}.
                </p>
                <p className="mt-1 mb-0">
                  Saving updates pricing for all of these services. Existing
                  requests keep their agreed pricing. Reassign or remove this
                  template from these services before deleting it.
                </p>
              </>
            ) : (
              <p className="m-0">
                This template is not currently used by a service.
              </p>
            )}
          </div>
        </fieldset>
      </SidePanelBody>
      <SidePanelFooter
        className={
          confirmingDelete ? "block p-0 max-[560px]:p-0" : "justify-between"
        }
      >
        {confirmingDelete ? (
          <InlineConfirm
            message={`Permanently delete “${template.name}”?`}
            detail="This cannot be undone."
            confirmLabel="Delete permanently"
            cancelLabel="Cancel deletion"
            pendingLabel="Deleting..."
            pending={pending}
            error={deleteError}
            className="px-6 py-3.5 max-[560px]:px-5"
            onCancel={onCancelDelete}
            onConfirm={() => void remove()}
          />
        ) : (
          <>
            <SidePanelButton
              id={deleteButtonId}
              variant="secondary"
              className="border-[color:var(--portal-danger-border,#f1cbd1)] text-[color:var(--portal-danger,#bc3649)] hover:bg-[var(--portal-danger-hover,#fff6f7)] hover:text-[color:var(--portal-danger,#bc3649)]"
              disabled={pending || linkedServices.length > 0}
              onClick={startDelete}
            >
              Delete Template
            </SidePanelButton>
            <SidePanelButton type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save Template"}
            </SidePanelButton>
          </>
        )}
      </SidePanelFooter>
    </Form>
  )
}

export function PricingTemplatesDialog({
  templates,
  initialTemplateId,
  onClose,
  onSaved,
  onDeleted,
}: {
  templates: PricingTemplate[]
  initialTemplateId?: string
  onClose: () => void
  onSaved: (template: PricingTemplate) => void
  onDeleted: (id: string) => void
}) {
  const panel = useSidePanel(onClose)
  const [confirmingExit, setConfirmingExit] = useState(false)
  const [selectedId, setSelectedId] = useState(
    initialTemplateId ?? templates[0]?.id ?? "",
  )
  const [pending, setPending] = useState(false)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
    null,
  )
  const selected =
    templates.find((template) => template.id === selectedId) ?? templates[0]
  const confirmingDelete =
    selected !== undefined && confirmingDeleteId === selected.id

  function requestClose() {
    if (!pending) setConfirmingExit(true)
  }

  function cancelDelete() {
    if (pending) return
    setConfirmingDeleteId(null)
    focusAfterRender(deleteButtonId)
  }

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
      dismissible={false}
      busy={pending}
      // Escape cancels deletion first, then confirms before leaving the editor.
      onEscapeKeyDown={() => {
        if (confirmingDelete) cancelDelete()
        else if (!confirmingExit) requestClose()
      }}
    >
      <SidePanelHeader
        title="Pricing Templates"
        description="Customize reusable pricing or delete an unused template."
        closeLabel="Close pricing templates"
        closeDisabled={pending}
      />
      {selected ? (
        <TemplateEditor
          key={selected.id}
          template={selected}
          selector={
            <div className={fieldClass}>
              <label className={labelClass} htmlFor={selectionId}>
                Pricing Template
              </label>
              <Select
                value={selected.id}
                onValueChange={(id) => {
                  setConfirmingDeleteId(null)
                  setSelectedId(id)
                }}
                disabled={pending}
              >
                <SelectTrigger
                  id={selectionId}
                  className={cn(inputClass, "shadow-none")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
          confirmingDelete={confirmingDelete}
          onStartDelete={() => setConfirmingDeleteId(selected.id)}
          onCancelDelete={cancelDelete}
          onSaved={(saved) => {
            onSaved(saved)
            panel.close()
          }}
          onDeleted={(id) => {
            setConfirmingDeleteId(null)
            onDeleted(id)
            focusAfterRender(selectionId)
          }}
          onPendingChange={setPending}
        />
      ) : (
        <>
          <SidePanelBody>
            <p className="m-0 py-4 text-center text-sm text-[color:var(--portal-muted-foreground,#738096)]">
              No pricing templates yet. Create a reusable template when
              configuring a service&apos;s pricing.
            </p>
          </SidePanelBody>
          <SidePanelFooter>
            <SheetClose asChild>
              <SidePanelButton>Done</SidePanelButton>
            </SheetClose>
          </SidePanelFooter>
        </>
      )}
      {confirmingExit && (
        <ConfirmationDialog
          title="Exit pricing templates?"
          description="Any unsaved changes will be discarded. Are you sure you want to exit?"
          confirmLabel="Discard and exit"
          pendingLabel="Closing..."
          cancelLabel="Keep editing"
          pending={false}
          onClose={() => setConfirmingExit(false)}
          onConfirm={() => {
            setConfirmingExit(false)
            panel.close()
          }}
        />
      )}
    </SidePanel>
  )
}
