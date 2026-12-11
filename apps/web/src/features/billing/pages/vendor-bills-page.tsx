"use client"

import { useId, useRef, useState, type FormEvent } from "react"
import { useSearchParams } from "next/navigation"
import { PageHeader } from "@/components/layout/page-header"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog"
import { DateInput } from "@/components/ui/date-input"
import { EmptyState } from "@/components/ui/empty-state"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { MoneyInput } from "@/components/ui/money-input"
import { Pill } from "@/components/ui/pill"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import {
  ResponsiveDataTable,
  ResponsiveDataTableBody,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
  ResponsiveDataTableHeader,
  ResponsiveDataTableRow,
} from "@/components/ui/responsive-data-table"
import { SearchField } from "@/components/ui/search-field"
import {
  DetailItem,
  DetailList,
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  SidePanelSection,
} from "@/components/ui/side-panel"
import {
  pageRange,
  TablePaginationFooter,
} from "@/components/ui/table-pagination-footer"
import { useTableSearchQuery } from "@/components/ui/use-table-search-query"
import {
  ApiError,
  apiRequest,
  downloadAuthenticatedFile,
} from "@/features/auth/api/auth-api"
import {
  canManageBilling,
  canUseAdminPage,
} from "@/features/auth/model/permissions"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { errorMessage } from "@/lib/error-message"
import { readFileBase64 } from "@/lib/file-base64"
import { useAsyncResource } from "@/lib/use-async-resource"
import {
  clearBillingSubmission,
  readBillingSubmission,
  saveBillingSubmission,
} from "../model/expense-submission"
import { keepTyped, staleSaveMessage } from "../model/stale-save"
import { money } from "../model/format"
import { ExpenseProjectPicker, type ExpenseProject } from "./expenses-page"

const path = "/api/billing/vendor-bills"
const fileTypes = "application/pdf,image/png,image/jpeg"
const billGrid =
  "grid min-w-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 @max-[760px]:grid-cols-2"
const columns = [
  "Reference",
  "Vendor",
  "Invoice",
  "Due date",
  "Total",
  "Outstanding",
  "Status",
  "Actions",
]
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(
    new Date(),
  )

type Payment = {
  id: string
  amount: string
  paidOn: string
  method: string
  reference: string
  evidence: string | null
  reversal: { reason: string; createdAt: string } | null
}
type Bill = {
  id: string
  reference: string
  vendorName: string
  invoiceReference: string
  description: string
  category: string
  project: ExpenseProject | null
  amount: string
  paid: string
  outstanding: string
  billDate: string
  dueDate: string | null
  state: "DRAFT" | "OPEN" | "VOIDED"
  status: string
  planningStatus: string | null
  version: number
  document: { name: string } | null
  payments: Payment[]
}
type BillPage = { rows: Bill[]; total: number; pageSize: number; page: number }
type Upload = {
  uploadId: string
  name: string
  mimeType: string
  content: string
}

async function upload(file: File): Promise<Upload> {
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error("Choose a nonempty file up to 5 MB.")
  return {
    uploadId: crypto.randomUUID(),
    name: file.name,
    mimeType:
      file.type ||
      (/\.pdf$/i.test(file.name)
        ? "application/pdf"
        : /\.png$/i.test(file.name)
          ? "image/png"
          : "image/jpeg"),
    content: await readFileBase64(file),
  }
}

/**
 * The saved bill after a refused change, or undefined when it's still the one
 * on screen (or can't be loaded), so the API's own message applies.
 */
async function changedBill(bill: Bill, reason: unknown) {
  if (!(reason instanceof ApiError) || reason.status !== 409) return
  const latest = await apiRequest<BillPage>(
    path + "?" + new URLSearchParams({ id: bill.id }),
  ).catch(() => undefined)
  const row = latest?.rows[0]
  return row && row.version !== bill.version ? row : undefined
}

const billValues = (bill?: Bill) => ({
  vendor: bill?.vendorName ?? "",
  reference: bill?.invoiceReference ?? "",
  description: bill?.description ?? "",
  category: bill?.category ?? "",
  amount: bill?.amount ?? "",
  billDate: bill?.billDate ?? today(),
  dueDate: bill?.dueDate ?? "",
  project: bill?.project ?? null,
})

function BillForm({
  bill,
  onClose,
  onSaved,
  onLatest,
}: {
  bill?: Bill
  onClose: () => void
  onSaved: (bill: Bill) => void
  onLatest: (bill: Bill) => void
}) {
  const prefix = useId()
  const [initial] = useState(() => billValues(bill))
  const [vendor, setVendor] = useState(initial.vendor)
  const [reference, setReference] = useState(initial.reference)
  const [description, setDescription] = useState(initial.description)
  const [category, setCategory] = useState(initial.category)
  const [amount, setAmount] = useState(initial.amount)
  const [billDate, setBillDate] = useState(initial.billDate)
  const [dueDate, setDueDate] = useState(initial.dueDate)
  const [project, setProject] = useState(initial.project)
  const [file, setFile] = useState<File | null>(null)
  const [removeDocument, setRemoveDocument] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const vendorQuery = useTableSearchQuery(vendor)
  const vendors = useAsyncResource(
    (signal) =>
      apiRequest<{ id: string; name: string }[]>(
        path + "/vendors?" + new URLSearchParams({ search: vendorQuery.query }),
        { signal },
      ),
    [vendorQuery.query],
    { fallbackError: "Could not load vendor suggestions." },
  )
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError("")
    try {
      const document = file
        ? await upload(file)
        : removeDocument
          ? null
          : undefined
      const saved = await apiRequest<Bill>(bill ? path + "/" + bill.id : path, {
        method: bill ? "PATCH" : "POST",
        body: JSON.stringify({
          vendor,
          invoiceReference: reference,
          description,
          category,
          amount,
          billDate,
          dueDate,
          projectId: project?.id ?? null,
          document,
          version: bill?.version,
        }),
      })
      onSaved(saved)
    } catch (error) {
      const latest = bill && (await changedBill(bill, error))
      if (!latest) {
        setError(errorMessage(error, "Could not save the vendor bill."))
        return
      }
      onLatest(latest)
      if (latest.state !== "DRAFT") {
        setError(
          "This bill is no longer a draft, so it can't be edited. What you typed is still here to copy.",
        )
        return
      }
      const next = keepTyped(
        {
          vendor,
          reference,
          description,
          category,
          amount,
          billDate,
          dueDate,
          project,
        },
        billValues(bill),
        billValues(latest),
      )
      setVendor(next.vendor)
      setReference(next.reference)
      setDescription(next.description)
      setCategory(next.category)
      setAmount(next.amount)
      setBillDate(next.billDate)
      setDueDate(next.dueDate)
      setProject(next.project)
      setError(staleSaveMessage("bill"))
    } finally {
      setPending(false)
    }
  }
  return (
    <SidePanel
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
      dismissible={false}
      busy={pending}
    >
      <SidePanelHeader
        title={bill ? "Edit vendor bill" : "New vendor bill"}
        description={bill?.reference ?? "Record the supplier invoice details."}
        closeDisabled={pending}
        wrapDescription
      />
      <Form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <SidePanelBody className="grid gap-3">
          <label htmlFor={prefix + "vendor"}>Vendor</label>
          <FormInput
            id={prefix + "vendor"}
            list={prefix + "vendors"}
            value={vendor}
            onChange={(event) => setVendor(event.target.value)}
            required
            maxLength={300}
          />
          <datalist id={prefix + "vendors"}>
            {vendors.data?.map((item) => (
              <option key={item.id} value={item.name} />
            ))}
          </datalist>
          <label htmlFor={prefix + "reference"}>Vendor invoice reference</label>
          <FormInput
            id={prefix + "reference"}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            required
            maxLength={300}
          />
          <label htmlFor={prefix + "description"}>Description</label>
          <FormTextarea
            id={prefix + "description"}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            maxLength={1000}
          />
          <label htmlFor={prefix + "category"}>Expense category</label>
          <FormInput
            id={prefix + "category"}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            required
            maxLength={100}
          />
          <label htmlFor={prefix + "amount"}>Amount (PHP)</label>
          <MoneyInput
            id={prefix + "amount"}
            value={amount}
            onValueChange={setAmount}
            requirePositive
          />
          <label htmlFor={prefix + "bill-date"}>Bill date</label>
          <DateInput
            id={prefix + "bill-date"}
            value={billDate}
            onChange={(event) => setBillDate(event.target.value)}
            required
          />
          <label htmlFor={prefix + "due-date"}>Due date (optional)</label>
          <DateInput
            id={prefix + "due-date"}
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            min={billDate}
          />
          <ExpenseProjectPicker
            project={project}
            onChange={setProject}
            endpoint={path + "/projects"}
            label="Vendor bill project"
          />
          <label htmlFor={prefix + "file"}>Supplier invoice (optional)</label>
          <FormInput
            id={prefix + "file"}
            type="file"
            accept={fileTypes}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          {bill?.document && (
            <div className="flex items-center gap-2">
              <Checkbox
                id={prefix + "remove"}
                checked={removeDocument}
                onChange={(event) => setRemoveDocument(event.target.checked)}
              />
              <label htmlFor={prefix + "remove"}>
                Remove current invoice attachment
              </label>
            </div>
          )}
          {error && <Alert>{error}</Alert>}
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </SidePanelButton>
          <SidePanelButton type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save draft"}
          </SidePanelButton>
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}

const vendorPaymentKey = (accountId: string, billId: string) =>
  "vendor-payment:" + accountId + ":" + billId

type PaymentInput = {
  idempotencyKey: string
  amount: string
  paidOn: string
  method: string
  reference: string
  verified: true
  evidence: Upload
}

function PaymentForm({
  bill,
  onClose,
  onSaved,
  onLatest,
}: {
  bill: Bill
  onClose: () => void
  onSaved: (bill: Bill) => void
  onLatest: (bill: Bill) => void
}) {
  const prefix = useId()
  const account = usePortalAccount()
  const storageKey = vendorPaymentKey(account.id, bill.id)
  const [amount, setAmount] = useState(bill.outstanding)
  const [paidOn, setPaidOn] = useState(today())
  const [method, setMethod] = useState("")
  const [reference, setReference] = useState("")
  const [evidence, setEvidence] = useState<File | null>(null)
  const [verified, setVerified] = useState(false)
  const [submission, setSubmission] = useState<PaymentInput>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const submitting = useRef(false)
  const recovery = useAsyncResource(
    () => readBillingSubmission<PaymentInput>(storageKey),
    [storageKey],
    { fallbackError: "Could not check for a saved payment submission." },
  )
  const active = submission ?? recovery.data
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || recovery.loading || recovery.error) return
    submitting.current = true
    setPending(true)
    setError("")
    const firstAttempt = !active
    let payload = active
    try {
      if (!payload) {
        if (!evidence || !verified)
          throw new Error("Payment evidence and confirmation are required.")
        const next: PaymentInput = {
          idempotencyKey: crypto.randomUUID(),
          amount,
          paidOn,
          method,
          reference,
          verified: true,
          evidence: await upload(evidence),
        }
        await saveBillingSubmission(storageKey, next)
        payload = next
      }
      const result = await apiRequest<{ bill: Bill }>(
        path + "/" + bill.id + "/payments",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      )
      await clearBillingSubmission(storageKey, payload.idempotencyKey)
      onSaved(result.bill)
    } catch (error) {
      const refused =
        error instanceof ApiError && [400, 409].includes(error.status)
      // Until the result is unclear, the form stays open with its chosen file.
      if (payload && !refused) setSubmission(payload)
      if (payload && refused) {
        try {
          await clearBillingSubmission(storageKey, payload.idempotencyKey)
          if (!firstAttempt) {
            setSubmission(undefined)
            recovery.retry()
          }
        } catch {
          setSubmission(payload)
          setError(
            "Could not clear the saved payment attempt. Reopen the bill to retry.",
          )
          return
        }
      }
      setError(
        errorMessage(
          error,
          "Could not record the payment. Retry the saved submission.",
        ),
      )
      const latest = await changedBill(bill, error)
      if (latest) {
        if (amount === bill.outstanding) setAmount(latest.outstanding)
        onLatest(latest)
      }
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  return (
    <SidePanel
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
      dismissible={false}
      busy={pending}
    >
      <SidePanelHeader
        title="Record verified payment"
        description={bill.reference}
        closeDisabled={pending}
        wrapDescription
      />
      <Form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
        <SidePanelBody className="grid gap-3">
          <DetailList layout="summary">
            <DetailItem label="Outstanding" emphasis>
              {money(bill.outstanding)}
            </DetailItem>
          </DetailList>
          {recovery.loading ? (
            <p role="status">Checking for a saved submission…</p>
          ) : recovery.error ? (
            <Alert>{recovery.error}</Alert>
          ) : active ? (
            <Alert>
              Retry the saved {money(active.amount)} payment from{" "}
              {active.paidOn} with reference {active.reference}.
            </Alert>
          ) : Number(bill.outstanding) <= 0 ? (
            <EmptyState
              title="This bill is settled"
              description="There is no remaining balance to pay."
            />
          ) : (
            <fieldset disabled={pending} className="contents">
              <label htmlFor={prefix + "amount"}>Paid amount (PHP)</label>
              <MoneyInput
                id={prefix + "amount"}
                value={amount}
                onValueChange={setAmount}
                requirePositive
              />
              <label htmlFor={prefix + "date"}>Payment date</label>
              <DateInput
                id={prefix + "date"}
                value={paidOn}
                onChange={(event) => setPaidOn(event.target.value)}
                min={bill.billDate}
                max={today()}
                required
              />
              <label htmlFor={prefix + "method"}>Payment method</label>
              <FormInput
                id={prefix + "method"}
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                required
                maxLength={100}
              />
              <label htmlFor={prefix + "reference"}>Payment reference</label>
              <FormInput
                id={prefix + "reference"}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                required
                maxLength={300}
              />
              <label htmlFor={prefix + "evidence"}>Supporting evidence</label>
              <FormInput
                id={prefix + "evidence"}
                type="file"
                accept={fileTypes}
                required
                onChange={(event) =>
                  setEvidence(event.target.files?.[0] ?? null)
                }
              />
              <div className="flex items-start gap-2">
                <Checkbox
                  id={prefix + "verified"}
                  checked={verified}
                  onChange={(event) => setVerified(event.target.checked)}
                />
                <label htmlFor={prefix + "verified"}>
                  I verified that this payment was completed outside Converyn.
                </label>
              </div>
            </fieldset>
          )}
          {error && <Alert>{error}</Alert>}
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            onClick={onClose}
            disabled={pending}
          >
            Back
          </SidePanelButton>
          <SidePanelButton
            type="submit"
            disabled={
              pending ||
              recovery.loading ||
              !!recovery.error ||
              (!active &&
                (!verified || !evidence || Number(bill.outstanding) <= 0))
            }
          >
            {pending
              ? "Recording…"
              : active
                ? "Retry payment"
                : "Record payment"}
          </SidePanelButton>
        </SidePanelFooter>
      </Form>
    </SidePanel>
  )
}

type BillAction = {
  kind: "confirm" | "void" | "due-date" | "reverse"
  paymentId?: string
}

/** Same conditions as the buttons that start each action. */
function actionAllowed(bill: Bill, { kind, paymentId }: BillAction) {
  if (kind === "confirm") return bill.state === "DRAFT"
  if (kind === "due-date")
    return bill.state === "OPEN" && bill.status !== "Paid"
  if (kind === "void")
    return (
      bill.state !== "VOIDED" &&
      bill.payments.every((payment) => payment.reversal)
    )
  return bill.payments.some(
    (payment) => payment.id === paymentId && !payment.reversal,
  )
}

function BillDetails({
  bill,
  canEdit,
  onClose,
  onEdit,
  onPay,
  onSaved,
  onLatest,
}: {
  bill: Bill
  canEdit: boolean
  onClose: () => void
  onEdit: () => void
  onPay: () => void
  onSaved: (bill: Bill) => void
  onLatest: (bill: Bill) => void
}) {
  const prefix = useId()
  const account = usePortalAccount()
  const storageKey = vendorPaymentKey(account.id, bill.id)
  const savedPayment = useAsyncResource(
    () => readBillingSubmission<PaymentInput>(storageKey),
    [storageKey, bill.version],
  )
  const [action, setAction] = useState<BillAction | null>(null)
  const [reason, setReason] = useState("")
  const [dueDate, setDueDate] = useState(bill.dueDate ?? "")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const title =
    action?.kind === "confirm"
      ? "Confirm bill"
      : action?.kind === "void"
        ? "Void bill"
        : action?.kind === "reverse"
          ? "Reverse payment record"
          : "Change due date"
  function open(next: BillAction) {
    setReason("")
    setDueDate(bill.dueDate ?? "")
    setError("")
    setAction(next)
  }
  async function confirm() {
    if (!action || pending) return
    setPending(true)
    setError("")
    try {
      const suffix =
        action.kind === "reverse"
          ? "/payments/" + action.paymentId + "/reverse"
          : "/" + action.kind
      const result = await apiRequest<Bill>(path + "/" + bill.id + suffix, {
        method: "POST",
        body: JSON.stringify({
          version: bill.version,
          reason,
          dueDate: dueDate || null,
        }),
      })
      setAction(null)
      onSaved(result)
    } catch (error) {
      setError(errorMessage(error, "Could not update the vendor bill."))
      const latest = await changedBill(bill, error)
      if (latest) {
        if (dueDate === (bill.dueDate ?? "")) setDueDate(latest.dueDate ?? "")
        onLatest(latest)
        if (actionAllowed(latest, action))
          setError(
            "Someone else changed this bill. The panel now shows the latest details. Review them, then confirm again.",
          )
        else {
          setAction(null)
          setError(
            "Someone else changed this bill, so this action no longer applies. The latest details are shown.",
          )
        }
      }
    } finally {
      setPending(false)
    }
  }
  function download(suffix: string, name: string) {
    setError("")
    void downloadAuthenticatedFile(path + "/" + bill.id + suffix, name).catch(
      (error) => {
        setError(errorMessage(error, "Could not download the document."))
      },
    )
  }
  return (
    <>
      <SidePanel
        open
        busy={pending}
        dismissible={!action}
        onOpenChange={(open) => {
          if (!open && !action) onClose()
        }}
      >
        <SidePanelHeader
          title={bill.reference}
          eyebrow="Vendor bill"
          description={bill.vendorName + " · " + bill.invoiceReference}
          meta={
            <Pill
              tone={
                bill.planningStatus === "Overdue"
                  ? "danger"
                  : bill.status === "Paid"
                    ? "success"
                    : "neutral"
              }
            >
              {bill.status}
            </Pill>
          }
          wrapTitle
          wrapDescription
          closeDisabled={pending}
        />
        <SidePanelBody>
          <DetailList layout="summary">
            <DetailItem label="Outstanding" emphasis>
              {bill.state === "OPEN" ? money(bill.outstanding) : "—"}
            </DetailItem>
            <DetailItem label="Due date">
              {bill.dueDate ?? "Unscheduled"}
            </DetailItem>
            <DetailItem label="Total">{money(bill.amount)}</DetailItem>
            <DetailItem label="Verified payments">
              {money(bill.paid)}
            </DetailItem>
          </DetailList>
          <SidePanelSection title="Bill details">
            <DetailList layout="stacked">
              <DetailItem label="Description">{bill.description}</DetailItem>
              <DetailItem label="Category">{bill.category}</DetailItem>
              <DetailItem label="Bill date">{bill.billDate}</DetailItem>
              <DetailItem label="Project">
                {bill.project?.name ?? "Unallocated"}
              </DetailItem>
            </DetailList>
            <div className="flex flex-wrap gap-2">
              {bill.document && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => download("/document", bill.document!.name)}
                >
                  Download vendor invoice
                </Button>
              )}
              {canEdit && bill.state === "DRAFT" && (
                <>
                  <Button size="sm" variant="outline" onClick={onEdit}>
                    Edit draft
                  </Button>
                  <Button size="sm" onClick={() => open({ kind: "confirm" })}>
                    Confirm bill
                  </Button>
                </>
              )}
              {canEdit && bill.state === "OPEN" && (
                <>
                  {(bill.status !== "Paid" || savedPayment.data) && (
                    <Button size="sm" onClick={onPay}>
                      {savedPayment.data
                        ? "Retry saved payment"
                        : "Record payment"}
                    </Button>
                  )}
                  {bill.status !== "Paid" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => open({ kind: "due-date" })}
                    >
                      Change due date
                    </Button>
                  )}
                </>
              )}
              {canEdit &&
                bill.state !== "VOIDED" &&
                bill.payments.every((payment) => payment.reversal) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => open({ kind: "void" })}
                  >
                    Void bill
                  </Button>
                )}
            </div>
          </SidePanelSection>
          <SidePanelSection title="Payment history">
            {bill.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No payments recorded.
              </p>
            ) : (
              <ul aria-label="Vendor payment history" className="space-y-3">
                {bill.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="space-y-2 border-b pb-3 text-sm"
                  >
                    <p>
                      {money(payment.amount)} · {payment.paidOn} ·{" "}
                      {payment.method}
                    </p>
                    <p className="break-all text-muted-foreground">
                      {payment.reference}
                    </p>
                    {payment.reversal && (
                      <p>Reversed: {payment.reversal.reason}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {payment.evidence && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            download(
                              "/payments/" + payment.id + "/evidence",
                              payment.evidence!,
                            )
                          }
                        >
                          Download evidence
                        </Button>
                      )}
                      {canEdit && !payment.reversal && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            open({ kind: "reverse", paymentId: payment.id })
                          }
                        >
                          Reverse payment
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </SidePanelSection>
          {!action && error && <Alert>{error}</Alert>}
        </SidePanelBody>
        <SidePanelFooter>
          <SidePanelButton
            variant="secondary"
            disabled={pending || !!action}
            onClick={onClose}
          >
            Close
          </SidePanelButton>
        </SidePanelFooter>
      </SidePanel>
      {action && (
        <ConfirmationDialog
          title={title}
          description={
            action.kind === "reverse"
              ? "Use this to correct an erroneous record. It restores the bill balance and retains the original expense and evidence for audit."
              : action.kind === "confirm"
                ? "The unpaid balance will appear in Cash Planning."
                : title
          }
          confirmLabel={title}
          pendingLabel="Saving…"
          pending={pending}
          error={error}
          destructive={action.kind === "void" || action.kind === "reverse"}
          onClose={() => {
            if (!pending) {
              setAction(null)
              setError("")
            }
          }}
          onConfirm={() => void confirm()}
        >
          {action.kind === "due-date" && (
            <div className="space-y-2">
              <label htmlFor={prefix + "due"}>Due date (optional)</label>
              <DateInput
                id={prefix + "due"}
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                min={bill.billDate}
              />
            </div>
          )}
          {action.kind !== "confirm" && (
            <div className="mt-2 space-y-2">
              <label htmlFor={prefix + "reason"}>Reason</label>
              <FormTextarea
                id={prefix + "reason"}
                value={reason}
                maxLength={240}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          )}
        </ConfirmationDialog>
      )}
    </>
  )
}

export function VendorBillsPage({ description }: { description: string }) {
  const account = usePortalAccount()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(searchParams.get("search") ?? "")
  const { query } = useTableSearchQuery(search)
  const [state, setState] = useState("")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Bill | null>(null)
  const [panel, setPanel] = useState<"draft" | "detail" | "payment" | null>(
    null,
  )
  const isWriter = account.role === "ADMIN" && canManageBilling(account)
  const canEdit =
    isWriter && canUseAdminPage(account, "billing-vendor-bills", "edit", false)
  const canCreate =
    isWriter &&
    canUseAdminPage(account, "billing-vendor-bills", "create", false)
  const result = useAsyncResource(
    (signal) =>
      apiRequest<BillPage>(
        path +
          "?" +
          new URLSearchParams({ search: query, state, page: String(page) }),
        { signal },
      ),
    [query, state, page],
    { fallbackError: "Could not load vendor bills." },
  )
  const data = result.data
  function showLatest(bill: Bill) {
    setSelected(bill)
    result.retry()
  }
  function saved(bill: Bill) {
    showLatest(bill)
    setPanel("detail")
  }
  return (
    <>
      <PageHeader
        title="Vendor Bills"
        description={description}
        actions={
          canCreate && (
            <Button
              variant="brand"
              size="header"
              onClick={() => {
                setSelected(null)
                setPanel("draft")
              }}
            >
              New vendor bill
            </Button>
          )
        }
      />
      <div className="mt-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          <SearchField
            label="Search vendor bills"
            placeholder="Search vendor bills"
            value={search}
            maxLength={200}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <FilterSelect
            label="Bill state"
            value={state}
            options={[
              { value: "", label: "All states" },
              { value: "DRAFT", label: "Draft" },
              { value: "OPEN", label: "Confirmed" },
              { value: "VOIDED", label: "Voided" },
            ]}
            onChange={(value) => {
              setState(value)
              setPage(1)
            }}
          />
        </div>
        {result.error ? (
          <>
            <Alert>{result.error}</Alert>
            <Button variant="outline" onClick={result.retry}>
              Try again
            </Button>
          </>
        ) : !result.loading && !data?.rows.length ? (
          <EmptyState
            title="No vendor bills found"
            description="Vendor bills appear here after they are recorded."
          />
        ) : (
          <ResponsiveDataTable label="Vendor bills">
            <ResponsiveDataTableHeader
              className="@max-[760px]:hidden"
              rowClassName={billGrid}
            >
              {columns.map((column) => (
                <ResponsiveDataTableColumnHeader
                  key={column}
                  className={
                    column === "Total" || column === "Outstanding"
                      ? "text-right"
                      : undefined
                  }
                >
                  {column}
                </ResponsiveDataTableColumnHeader>
              ))}
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {result.loading ? (
                <DataTableSkeletonRows
                  label="vendor bills"
                  rowClassName={billGrid + " px-4"}
                  rows={5}
                  cellClassNames={columns.map(() => "")}
                />
              ) : (
                data?.rows.map((bill) => (
                  <ResponsiveDataTableRow
                    key={bill.id}
                    variant="directory"
                    className={billGrid + " break-words text-xs"}
                  >
                    <ResponsiveDataTableCell>
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Reference
                      </span>
                      {bill.reference}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Vendor
                      </span>
                      {bill.vendorName}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Invoice
                      </span>
                      {bill.invoiceReference}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Due date
                      </span>
                      {bill.dueDate ?? "Unscheduled"}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="tabular-nums @min-[761px]:text-right">
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Total
                      </span>
                      {money(bill.amount)}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell className="tabular-nums @min-[761px]:text-right">
                      <span
                        aria-hidden="true"
                        className="hidden text-muted-foreground @max-[760px]:block"
                      >
                        Outstanding
                      </span>
                      {bill.state === "OPEN" ? money(bill.outstanding) : "—"}
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <Pill
                        tone={
                          bill.planningStatus === "Overdue"
                            ? "danger"
                            : bill.status === "Paid"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {bill.status}
                        {bill.planningStatus === "Overdue" ? " · Overdue" : ""}
                      </Pill>
                    </ResponsiveDataTableCell>
                    <ResponsiveDataTableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={"View " + bill.reference}
                        onClick={() => {
                          setSelected(bill)
                          setPanel("detail")
                        }}
                      >
                        View
                      </Button>
                    </ResponsiveDataTableCell>
                  </ResponsiveDataTableRow>
                ))
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
        )}
        {data && !result.error && (
          <TablePaginationFooter
            {...pageRange(page, data.pageSize, data.total)}
            total={data.total}
            page={page}
            totalPages={Math.ceil(data.total / data.pageSize)}
            label="Vendor bill pages"
            onPageChange={setPage}
          />
        )}
      </div>
      {panel === "draft" && (
        <BillForm
          bill={selected ?? undefined}
          onClose={() => setPanel(selected ? "detail" : null)}
          onSaved={saved}
          onLatest={showLatest}
        />
      )}
      {panel === "detail" && selected && (
        <BillDetails
          bill={selected}
          canEdit={canEdit}
          onClose={() => setPanel(null)}
          onEdit={() => setPanel("draft")}
          onPay={() => setPanel("payment")}
          onSaved={saved}
          onLatest={showLatest}
        />
      )}
      {panel === "payment" && selected && (
        <PaymentForm
          bill={selected}
          onClose={() => setPanel("detail")}
          onSaved={saved}
          onLatest={showLatest}
        />
      )}
    </>
  )
}
