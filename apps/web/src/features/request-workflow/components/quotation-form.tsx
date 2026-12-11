"use client"

import { FormInput, FormTextarea } from "@/components/ui/form-input"

import { Form, validateFields } from "@/components/ui/form"
import { useState } from "react"
import { Check, Plus, Trash2 } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useDatePreferences } from "@/features/settings/providers/preferences-provider"
import type { WorkflowControls } from "../hooks/use-request-workflow"
import { defaultValidUntil } from "../model/quotation-validity"
import type { Workflow } from "../model/workflow"
import {
  WorkflowField,
  workflowMoney,
  workflowInput,
} from "./workflow-primitives"
import {
  WorkflowDraftFooter,
  draftSecondaryButton,
  draftPrimaryButton,
} from "./workflow-draft-footer"
import { QuotationMoneyInput } from "./quotation-money-input"
import { QuotationDateTimePicker } from "./quotation-date-time-picker"
import {
  meetingInputValue,
  meetingIso,
} from "@/features/request-conversations/model/meeting-time"

export function QuotationForm({
  controls,
  workflow,
  onComplete,
  onCancel,
  compact = false,
}: {
  controls: WorkflowControls
  workflow: Workflow
  onComplete?: () => void
  onCancel?: () => void
  compact?: boolean
}) {
  const { formatDateTime, timeZone: savedTimeZone } = useDatePreferences()
  // Fixed while the form is open, so the typed date keeps meaning one moment.
  const [timeZone] = useState(savedTimeZone)
  const latest = workflow.quotations.at(-1)
  const fixedPrice = workflow.request.fixedPrice
  const fixedItem = fixedPrice && {
    description: workflow.request.packageName || workflow.request.serviceName,
    quantity: 1,
    unitPrice: fixedPrice.amount,
  }
  const [rows, setRows] = useState(() =>
    latest?.lineItems.length
      ? latest.lineItems.map((item, key) => ({ key, ...item }))
      : [{ key: 0, description: "", quantity: 1, unitPrice: "" }],
  )
  const [nextKey, setNextKey] = useState(rows.length)
  const [step, setStep] = useState(0)
  const [review, setReview] = useState<FormData | null>(null)
  const [quoteCurrency, setCurrency] = useState(latest?.currency || "PHP")
  const currency =
    fixedPrice?.currency ?? (workflow.paymentRequired ? "PHP" : quoteCurrency)
  const paidTowardCommencement = Number(
    workflow.commencementInvoicePayments ?? 0,
  )
  const cardLimits = currency === "PHP" ? workflow.checkoutLimits : undefined
  const [validUntil, setValidUntil] = useState(() =>
    meetingInputValue(
      defaultValidUntil(latest?.validUntil, Date.now()),
      timeZone,
    ),
  )
  const [error, setError] = useState("")
  const steps = ["Scope", "Pricing", "Terms", "Review"]
  function readLineItems(data: FormData) {
    if (fixedItem) return [fixedItem]
    return rows.map(({ key }) => ({
      description: String(data.get(`description-${key}`)),
      quantity: Number(data.get(`quantity-${key}`)),
      unitPrice: String(data.get(`price-${key}`)),
    }))
  }
  const reviewItems = review ? readLineItems(review) : []
  function validate(form: HTMLFormElement, index: number) {
    setError("")
    const data = new FormData(form)
    const section = form.querySelector(`[data-quotation-step="${index}"]`)
    for (const input of section?.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >("input, textarea, select") ?? []) {
      input.setCustomValidity(
        input.required && !input.value.trim() ? "Complete this field." : "",
      )
      if (input.name === "deliverables" && input.value.trim()) {
        const items = input.value
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean)
        if (items.length > 30 || items.some((item) => item.length > 300))
          input.setCustomValidity(
            "Provide up to 30 deliverables, each at most 300 characters.",
          )
      }
      if (
        input instanceof HTMLInputElement &&
        input.dataset.moneyMin !== undefined &&
        input.value
      ) {
        const amount = Number(input.value.replace(/,/g, ""))
        const minimum = Number(input.dataset.moneyMin)
        const maximum = Number(input.dataset.moneyMax)
        const display = new Intl.NumberFormat("en-PH", {
          minimumFractionDigits: 2,
        })
        if (amount < minimum || amount > maximum)
          input.setCustomValidity(
            Number.isFinite(maximum)
              ? `Enter an amount between ${display.format(minimum)} and ${display.format(maximum)}.`
              : `Enter an amount of at least ${display.format(minimum)}.`,
          )
      }
      if (input.name === "paymentDueDisplay" && input.value) {
        const depositCents = Math.round(Number(data.get("paymentDue")) * 100)
        const cardCents =
          depositCents - Math.round(paidTowardCommencement * 100)
        const total = readLineItems(data).reduce(
          (sum, { unitPrice, quantity }) =>
            sum + Math.round(Number(unitPrice) * 100) * quantity,
          0,
        )
        if (depositCents > total)
          input.setCustomValidity(
            "The commencement payment cannot exceed the quotation total.",
          )
        else if (
          workflow.paymentRequired &&
          currency !== "PHP" &&
          cardCents > 0
        )
          input.setCustomValidity(
            "Have Billing record the remaining commencement amount against an invoice in the booking currency.",
          )
        else if (
          workflow.paymentRequired &&
          cardLimits &&
          cardCents > 0 &&
          (cardCents < cardLimits.min * 100 || cardCents > cardLimits.max * 100)
        )
          input.setCustomValidity(
            `After invoice payments, the amount due by card must be between ${workflowMoney(String(cardLimits.min), currency)} and ${workflowMoney(String(cardLimits.max), currency)}.`,
          )
      }
      if (!validateFields([input])) return false
    }
    if (index === 2) {
      const validity = Date.parse(meetingIso(validUntil, timeZone))
      if (
        !Number.isFinite(validity) ||
        validity <= Date.now() ||
        validity > Date.now() + 366 * 86_400_000
      ) {
        setError("Choose a future validity date and time within the next year.")
        form
          .querySelector<HTMLButtonElement>("[data-quotation-validity] button")
          ?.focus()
        return false
      }
    }
    return true
  }
  return (
    <Form
      className="@container space-y-3 [&_input]:text-xs [&_label]:grid-cols-[minmax(0,1fr)] [&_label]:[overflow-wrap:anywhere] [&_textarea]:text-xs"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        if (controls.busy) return
        if (step < 3) {
          if (validate(form, step)) {
            setReview(new FormData(form))
            setStep(step + 1)
          }
          return
        }
        const data = new FormData(form)
        if (
          await controls.act({
            type: "CREATE_QUOTATION",
            scope: String(data.get("scope")),
            deliverables: String(data.get("deliverables"))
              .split("\n")
              .map((item) => item.trim())
              .filter(Boolean),
            lineItems: readLineItems(data),
            currency,
            timeline: String(data.get("timeline")),
            paymentTerms: String(data.get("paymentTerms")),
            paymentDue: String(data.get("paymentDue")),
            validUntil: meetingIso(data.get("validUntil"), timeZone),
          })
        )
          onComplete?.()
      }}
    >
      <div className="flex flex-col gap-3">
        <ol
          aria-label="Quotation steps"
          className="m-0 grid list-none grid-cols-4 gap-2 p-0"
        >
          {steps.map((label, index) => (
            <li
              key={label}
              aria-current={step === index ? "step" : undefined}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-semibold @[260px]:flex-row @[260px]:gap-1.5",
                index <= step
                  ? "text-[color:var(--portal-selected-text,#203f8c)]"
                  : "text-[color:var(--portal-secondary-text,#52627a)]",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full text-[10px]",
                  index === step
                    ? "bg-[var(--portal-brand,#203f8c)] text-white"
                    : index < step
                      ? "bg-[var(--portal-selected,#edf2fb)] text-[color:var(--portal-selected-text,#203f8c)]"
                      : "bg-[var(--portal-canvas,#f5f7fa)] text-[color:var(--portal-muted-foreground,#8791a2)]",
                )}
              >
                {index < step ? <Check size={12} /> : index + 1}
              </span>
              <span>{label}</span>
              <span className="sr-only">
                {index < step
                  ? " completed"
                  : index === step
                    ? " current step"
                    : " upcoming"}
              </span>
            </li>
          ))}
        </ol>
        <div
          role="progressbar"
          aria-label="Quotation progress"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={step + 1}
          aria-valuetext={`Step ${step + 1} of ${steps.length}: ${steps[step]}`}
          className="h-[3px] overflow-hidden rounded-full bg-[var(--portal-skeleton,#e8edf5)]"
        >
          <div
            className="h-full rounded-full bg-[var(--portal-brand,#203f8c)] transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${((step + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>
      <div className="space-y-3">
        <header className="space-y-1 pt-3">
          <p className="sr-only">
            Step {step + 1} of {steps.length}
          </p>
          <h3 className="m-0 text-xs font-semibold text-[color:var(--portal-foreground,#182235)]">
            {
              [
                "Define the scope",
                fixedItem ? "Review the booked price" : "Set the pricing",
                "Timeline & payment terms",
                "Review quotation",
              ][step]
            }
          </h3>
          <p className="m-0 text-[11px] leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
            {
              [
                "Describe the work and what the client will receive.",
                fixedItem
                  ? "The fixed price from this booking applies to the quotation."
                  : "List each item with its quantity and unit price.",
                "Set the delivery schedule, expiration date, and upfront deposit.",
                "Check the details before sending to the client.",
              ][step]
            }
          </p>
        </header>
        <div data-quotation-step="0" hidden={step !== 0} className="space-y-3">
          <WorkflowField label="Service scope">
            <FormTextarea
              name="scope"
              required
              rows={3}
              maxLength={6000}
              defaultValue={latest?.scope || workflow.request.goals}
              placeholder="Describe the work covered by this quotation."
              className="min-h-16"
            />
          </WorkflowField>
          <WorkflowField label="Deliverables (one per line)">
            <FormTextarea
              name="deliverables"
              required
              rows={3}
              maxLength={8000}
              defaultValue={latest?.deliverables.join("\n") || ""}
              placeholder="List the outputs the client will receive, one per line."
              className="min-h-16"
            />
          </WorkflowField>
        </div>
        <div data-quotation-step="1" hidden={step !== 1} className="space-y-3">
          {fixedItem ? (
            <dl className="m-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] p-3 text-xs">
              <dt className="min-w-0 [overflow-wrap:anywhere]">
                {fixedItem.description}
              </dt>
              <dd className="m-0 font-semibold tabular-nums">
                {workflowMoney(fixedItem.unitPrice, currency)}
              </dd>
            </dl>
          ) : (
            <>
              <WorkflowField label="Currency" asGroup>
                <Select
                  name="currency"
                  value={currency}
                  onValueChange={setCurrency}
                  disabled={workflow.paymentRequired}
                >
                  <SelectTrigger
                    aria-label="Currency"
                    className={cn(workflowInput, "h-10 shadow-none")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[160]">
                    <SelectItem value="PHP">PHP · Philippine Peso</SelectItem>
                    <SelectItem value="USD">USD · US Dollar</SelectItem>
                    <SelectItem value="EUR">EUR · Euro</SelectItem>
                    <SelectItem value="GBP">GBP · British Pound</SelectItem>
                    {latest &&
                      !["PHP", "USD", "EUR", "GBP"].includes(
                        latest.currency,
                      ) && (
                        <SelectItem value={latest.currency}>
                          {latest.currency}
                        </SelectItem>
                      )}
                  </SelectContent>
                </Select>
              </WorkflowField>
              <fieldset className="m-0 min-w-0 space-y-2 border-0 p-0">
                <legend className="mb-2 text-xs font-semibold">
                  Pricing breakdown
                </legend>
                {rows.map(({ key }, index) => (
                  <div
                    key={key}
                    className="space-y-3 rounded-lg border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] p-3"
                  >
                    <WorkflowField label={`Item ${index + 1}`}>
                      <FormInput
                        name={`description-${key}`}
                        defaultValue={rows[index].description}
                        required
                        maxLength={300}
                        placeholder="e.g. Design and development"
                      />
                    </WorkflowField>
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-3">
                      <WorkflowField label="Quantity">
                        <FormInput
                          name={`quantity-${key}`}
                          type="number"
                          required
                          min="1"
                          max="10000"
                          step="1"
                          defaultValue={rows[index].quantity}
                        />
                      </WorkflowField>
                      <WorkflowField label="Unit price">
                        <QuotationMoneyInput
                          name={`price-${key}`}
                          label="Unit price"
                          defaultValue={rows[index].unitPrice}
                          currency={currency}
                        />
                      </WorkflowField>
                    </div>
                    {rows.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        aria-label={`Remove item ${index + 1}`}
                        className="h-8 gap-1.5 border-0 bg-transparent px-0 text-[11px] text-[color:var(--portal-muted-foreground,#738096)] shadow-none hover:bg-transparent hover:text-[color:var(--portal-danger,#b42318)]"
                        onClick={() =>
                          setRows((items) =>
                            items.filter((item) => item.key !== key),
                          )
                        }
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        Remove
                      </Button>
                    )}
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  className={draftSecondaryButton}
                  disabled={rows.length >= 30}
                  onClick={() => {
                    setRows((items) => [
                      ...items,
                      {
                        key: nextKey,
                        description: "",
                        quantity: 1,
                        unitPrice: "",
                      },
                    ])
                    setNextKey((value) => value + 1)
                  }}
                >
                  <Plus size={12} aria-hidden="true" />
                  Add item
                </Button>
              </fieldset>
            </>
          )}
        </div>
        <div data-quotation-step="2" hidden={step !== 2} className="space-y-3">
          <div className="grid grid-cols-2 gap-3" data-quotation-terms-row>
            <WorkflowField label="Timeline">
              <FormTextarea
                name="timeline"
                required
                maxLength={1000}
                rows={1}
                className="min-h-10 h-10 text-xs"
                defaultValue={
                  latest?.timeline || workflow.request.expectedTimeline
                }
              />
            </WorkflowField>
            <WorkflowField label="Valid until" asGroup>
              <QuotationDateTimePicker
                value={validUntil}
                timeZone={timeZone}
                onChange={(value) => {
                  setValidUntil(value)
                  setError("")
                }}
              />
            </WorkflowField>
          </div>
          <WorkflowField
            label={`Due before commencement (${new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((part) => part.type === "currency")?.value ?? currency})`}
          >
            <QuotationMoneyInput
              name="paymentDue"
              label="Amount due before commencement"
              currency={currency}
              min={
                workflow.paymentRequired
                  ? paidTowardCommencement > 0
                    ? 0.01
                    : (cardLimits?.min ?? 0.01)
                  : 0
              }
              max={
                workflow.paymentRequired && cardLimits
                  ? cardLimits.max + paidTowardCommencement
                  : undefined
              }
              defaultValue={latest?.paymentDue}
              showCurrency={false}
            />
          </WorkflowField>
          <WorkflowField label="Payment terms">
            <FormTextarea
              name="paymentTerms"
              required
              maxLength={2000}
              rows={2}
              defaultValue={latest?.paymentTerms || ""}
            />
          </WorkflowField>
        </div>
        {step === 3 && review && (
          <section
            aria-label="Quotation review"
            className="space-y-4 text-xs leading-5 text-[color:var(--portal-foreground,#203047)]"
          >
            <p className="whitespace-pre-wrap">
              <strong>Scope</strong>
              <br />
              {String(review.get("scope"))}
            </p>
            <p className="whitespace-pre-wrap">
              <strong>Deliverables</strong>
              <br />
              {String(review.get("deliverables"))}
            </p>
            <ul className="m-0 list-none space-y-2 p-0 pr-3">
              {reviewItems.map(
                ({ description, quantity, unitPrice }, index) => (
                  <li
                    key={fixedItem ? 0 : rows[index].key}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3"
                  >
                    <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {description}
                    </span>
                    <span className="text-right tabular-nums whitespace-nowrap">
                      {quantity} × {workflowMoney(unitPrice, currency)}
                    </span>
                  </li>
                ),
              )}
            </ul>
            <div className="rounded-lg bg-[var(--portal-selected,#edf2fb)] px-3 py-2.5">
              <p className="m-0 flex flex-wrap items-center justify-between gap-2 font-semibold text-[color:var(--portal-selected-text,#203f8c)]">
                <strong>Total:</strong>
                {workflowMoney(
                  String(
                    reviewItems.reduce(
                      (total, { quantity, unitPrice }) =>
                        total + quantity * Number(unitPrice),
                      0,
                    ),
                  ),
                  currency,
                )}
              </p>
              <p className="m-0 mt-2 flex flex-wrap justify-between gap-2 border-t border-[color:var(--portal-control-track,#d6dfec)] pt-2">
                <span>Due before commencement:</span>
                <strong>
                  {workflowMoney(String(review.get("paymentDue")), currency)}
                </strong>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-[color:var(--portal-border,#e8ebef)] pt-3">
              <p className="m-0 whitespace-pre-wrap">
                <strong>Timeline</strong>
                <br />
                {String(review.get("timeline"))}
              </p>
              <p className="m-0">
                <strong>Valid until</strong>
                <br />
                {formatDateTime(meetingIso(review.get("validUntil"), timeZone))}
              </p>
            </div>
            <p className="m-0 whitespace-pre-wrap">
              <strong>Payment terms</strong>
              <br />
              {String(review.get("paymentTerms"))}
            </p>
          </section>
        )}
        {workflow.quotationApprovalRequired && (
          <p className="mt-5 mb-0 rounded-lg bg-[var(--portal-selected,#edf2fb)] p-3 text-xs leading-5 text-[color:var(--portal-secondary-text,#52627a)]">
            The assigned quotation approver must authorize this version before
            the client can accept it.
          </p>
        )}
        {error && (
          <Alert variant="text" className="mt-4">
            {error}
          </Alert>
        )}
      </div>
      <WorkflowDraftFooter sticky={!compact} fullBleed={compact}>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={controls.busy}
            onClick={onCancel}
            className={draftSecondaryButton}
          >
            Cancel
          </Button>
        )}
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            disabled={controls.busy}
            onClick={() => setStep(step - 1)}
            className={draftSecondaryButton}
          >
            Back
          </Button>
        )}
        <Button
          variant="brand"
          className={draftPrimaryButton}
          disabled={controls.busy}
          onClick={(event) => {
            // Double-clicking "Review" must not also press "Send quotation".
            if (step === 3 && event.detail > 1) event.preventDefault()
          }}
        >
          {controls.busy
            ? "Saving…"
            : step < 2
              ? "Next"
              : step === 2
                ? "Review"
                : latest
                  ? "Send revised quotation"
                  : "Send quotation"}
        </Button>
      </WorkflowDraftFooter>
    </Form>
  )
}
