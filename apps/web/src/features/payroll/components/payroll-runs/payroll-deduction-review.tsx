"use client"

import { useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DateInput } from "@/components/ui/date-input"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput, FormTextarea } from "@/components/ui/form-input"
import { MoneyInput } from "@/components/ui/money-input"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { decimalMoneyValue } from "@/lib/money-input"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatMoney } from "../../model/payroll-run-view"

type Evidence = {
  id: string
  kind: "COLLECTION" | "REMITTANCE"
  amount: string
  reference: string
  reason: string
  paymentDate: string
  reversesId: string | null
}

type Installment = {
  id: string
  scheduled: string
  approved: string
  collected: string
  outstanding: string
  pendingRemittance: string | null
  carryForwardAvailable?: string
  carryForwardEligible?: boolean
  carryForwardCollected?: string
  authorization?: {
    authorizationReference: string
    allowPartial: boolean
    authorizedFrom: string
    authorizedThrough: string | null
  }
  carryForward?: { source: { component: { item: { calculationId: string } } } }
  carryForwards?: {
    id: string
    amount: string
    releasedAt: string | null
    targetRun: { status: string; reference: string }
    applied: {
      component: { item: { calculationId: string } }
      evidence: Evidence[]
    } | null
  }[]
  component: {
    name: string
    item: {
      id: string
      employeeNameSnapshot: string
      calculationId: string
      netAmount: string
    }
  }
  evidence: Evidence[]
}

function CarryForwardForm({
  path,
  row,
  onSaved,
}: {
  path: string
  row: Installment
  onSaved: () => void
}) {
  const [targetRunId, setTarget] = useState("")
  const [amount, setAmount] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const targets = useAsyncResource(
    (signal) =>
      apiRequest<{
        rows: {
          id: string
          reference: string
          period: string
          available: string
        }[]
      }>(path + "?installmentId=" + encodeURIComponent(row.id), { signal }),
    [path, row.id],
  )
  const selected = targets.data?.rows.find(({ id }) => id === targetRunId)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      await apiRequest(path, {
        method: "POST",
        body: JSON.stringify({
          installmentId: row.id,
          targetRunId,
          amount: decimalMoneyValue(amount),
          reason: fields.get("reason"),
          confirmed: fields.get("confirmed") === "on",
        }),
      })
      sileo.success({
        title: "Carry-forward reserved. Recalculate the target payroll.",
      })
      onSaved()
    } catch (problem) {
      setError(
        errorMessage(problem, "Could not allocate the outstanding deduction"),
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <Form className="grid gap-3" onSubmit={submit}>
      {row.authorization && (
        <p className="m-0 break-words text-sm">
          Authorization {row.authorization.authorizationReference} ·{" "}
          {row.authorization.authorizedFrom}
          {row.authorization.authorizedThrough
            ? " through " + row.authorization.authorizedThrough
            : " onward"}
          {" · "}
          {row.authorization.allowPartial
            ? "Partial allocation permitted"
            : "Full allocation required"}
        </p>
      )}
      {targets.loading && <p role="status">Checking target payroll runs…</p>}
      {targets.error && <Alert role="alert">{targets.error}</Alert>}
      {targets.data?.rows.length === 0 && (
        <p className="m-0 text-sm">
          No later calculated run has eligible pay and authorization for this
          balance.
        </p>
      )}
      {error && <Alert role="alert">{error}</Alert>}
      <FilterSelect
        label="Target payroll run"
        value={targetRunId}
        options={[
          { value: "", label: "Select an eligible later run" },
          ...(targets.data?.rows ?? []).map(({ id, reference, period }) => ({
            value: id,
            label: reference + " · " + period,
          })),
        ]}
        onChange={(id) => {
          setTarget(id)
          setAmount(
            targets.data?.rows.find((run) => run.id === id)?.available ?? "",
          )
        }}
      />
      {selected && (
        <p className="m-0 text-sm">
          Available for allocation {formatMoney(selected.available)}
        </p>
      )}
      <label className="grid gap-1 text-sm">
        Carry-forward amount
        <MoneyInput
          id="carry-forward-amount"
          value={amount}
          onValueChange={setAmount}
          requirePositive
        />
      </label>
      <label className="grid gap-1 text-sm">
        Allocation reason
        <FormInput name="reason" maxLength={500} required />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox name="confirmed" required /> I verified the authorization for
        continued collection.
      </label>
      <Button type="submit" disabled={pending || !selected}>
        Confirm carry-forward allocation
      </Button>
    </Form>
  )
}

function EvidenceForm({
  path,
  row,
  agency = false,
  reversal,
  settlements,
  onSaved,
  onCancel,
}: {
  path: string
  row: Installment | { id: string }
  agency?: boolean
  reversal:
    | (Pick<Evidence, "id" | "amount" | "reference"> & {
        kind?: Evidence["kind"]
      })
    | null
  settlements: { value: string; label: string }[]
  onSaved: () => void
  onCancel: () => void
}) {
  const [amount, setAmount] = useState(reversal?.amount ?? "")
  const [kind, setKind] = useState(
    reversal?.kind ?? (agency ? "REMITTANCE" : "COLLECTION"),
  )
  const [settlementId, setSettlementId] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const requiresSettlement =
    !reversal &&
    "component" in row &&
    kind === "COLLECTION" &&
    Number(row.component.item.netAmount) > 0

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const values = new FormData(event.currentTarget)
    if (requiresSettlement && !settlementId) {
      setError("Select the employee’s verified salary settlement.")
      return
    }
    setPending(true)
    setError("")
    try {
      await apiRequest(path, {
        method: "POST",
        body: JSON.stringify({
          ...(agency
            ? { obligationId: row.id }
            : { installmentId: row.id, kind }),
          amount: decimalMoneyValue(amount),
          paymentDate: values.get("paymentDate"),
          reference: values.get("reference"),
          evidence: values.get("evidence"),
          reason: values.get("reason"),
          confirmedLive: values.get("confirmed") === "on",
          reversesId: reversal?.id ?? null,
          settlementId: requiresSettlement ? settlementId : null,
        }),
      })
      sileo.success({
        title: agency
          ? reversal
            ? "Remittance reversed"
            : "Remittance recorded"
          : reversal
            ? "Deduction evidence reversed"
            : "Deduction evidence recorded",
      })
      onSaved()
    } catch (problem) {
      setError(
        errorMessage(
          problem,
          agency
            ? "Could not record remittance evidence"
            : "Could not record deduction evidence",
        ),
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Form className="grid gap-3" onSubmit={save}>
      {error && <Alert role="alert">{error}</Alert>}
      {reversal ? (
        <p className="m-0 text-sm">
          Reverse {formatMoney(reversal.amount)} · {reversal.reference}
        </p>
      ) : (
        <>
          {!agency && "pendingRemittance" in row && (
            <FilterSelect
              label="Evidence type"
              value={kind}
              options={[
                { value: "COLLECTION", label: "Employee withholding" },
                ...(row.pendingRemittance === null
                  ? []
                  : [{ value: "REMITTANCE", label: "Recipient remittance" }]),
              ]}
              onChange={(value) =>
                setKind(value === "REMITTANCE" ? "REMITTANCE" : "COLLECTION")
              }
            />
          )}
          <label className="grid gap-1 text-sm">
            Evidence amount
            <MoneyInput
              id={
                agency
                  ? "agency-remittance-amount"
                  : "deduction-evidence-amount"
              }
              value={amount}
              onValueChange={setAmount}
              requirePositive
            />
          </label>
        </>
      )}
      {requiresSettlement && (
        <FilterSelect
          label="Verified salary settlement"
          value={settlementId}
          options={[
            { value: "", label: "Select verified salary settlement" },
            ...settlements,
          ]}
          onChange={setSettlementId}
        />
      )}
      <label className="grid gap-1 text-sm">
        Evidence date
        <DateInput name="paymentDate" required />
      </label>
      <label className="grid gap-1 text-sm">
        Evidence reference
        <FormInput name="reference" maxLength={160} required />
      </label>
      <label className="grid gap-1 text-sm">
        Supporting evidence
        <FormTextarea name="evidence" maxLength={2000} required />
      </label>
      <label className="grid gap-1 text-sm">
        Verification reason
        <FormInput name="reason" maxLength={500} required />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox name="confirmed" required /> I verified this evidence against
        the actual transaction.
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {reversal ? "Confirm reversal" : "Record evidence"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </Form>
  )
}

export function PayrollDeductionReview({
  runId,
  canEdit,
}: {
  runId: string
  canEdit: boolean
}) {
  const path =
    "/api/payroll/runs/" + encodeURIComponent(runId) + "/reconciliation"
  const [selected, setSelected] = useState("")
  const [allocating, setAllocating] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [action, setAction] = useState<{ reversal: Evidence | null } | null>(
    null,
  )
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{ rows: Installment[] }>(path + "/deductions", { signal }),
    [path],
  )
  const row = resource.data?.rows.find(({ id }) => id === selected)
  const settlements = useAsyncResource(
    (signal) =>
      apiRequest<{
        rows: {
          id: string
          itemId: string
          reference: string
          reversesId: string | null
        }[]
      }>(path + "/verified-settlements", { signal }),
    [path, row?.id],
    { enabled: Boolean(canEdit && row && action) },
  )
  const verified = settlements.data?.rows ?? []
  return (
    <SidePanelSection title="Deduction collections">
      {resource.loading && <p role="status">Loading deduction collections…</p>}
      {resource.error && (
        <Alert role="alert">
          {resource.error}{" "}
          <Button type="button" variant="outline" onClick={resource.retry}>
            Retry
          </Button>
        </Alert>
      )}
      {resource.data && resource.data.rows.length === 0 && (
        <p className="m-0 text-sm">
          This run has no approved recurring deductions.
        </p>
      )}
      {resource.data && resource.data.rows.length > 0 && (
        <FilterSelect
          label="Deduction installment"
          value={selected}
          options={[
            { value: "", label: "Select a deduction" },
            ...resource.data.rows.map((item) => ({
              value: item.id,
              label:
                item.component.item.employeeNameSnapshot +
                " · " +
                item.component.name,
            })),
          ]}
          onChange={(value) => {
            setSelected(value)
            setAction(null)
            setAllocating(false)
          }}
        />
      )}
      {row && (
        <>
          <DetailList>
            <DetailItem label="Payroll revision">
              {row.component.item.calculationId}
            </DetailItem>
            <DetailItem label="Scheduled">
              {formatMoney(row.scheduled)}
            </DetailItem>
            <DetailItem label="Approved">
              {formatMoney(row.approved)}
            </DetailItem>
            <DetailItem label="Verified collection">
              {formatMoney(row.collected)}
            </DetailItem>
            <DetailItem label="Outstanding deduction">
              {formatMoney(row.outstanding)}
            </DetailItem>
            {row.carryForward && (
              <DetailItem label="Source payroll revision">
                {row.carryForward.source.component.item.calculationId}
              </DetailItem>
            )}
            {row.carryForwardCollected && (
              <DetailItem label="Collected on later runs">
                {formatMoney(row.carryForwardCollected)}
              </DetailItem>
            )}
            {row.pendingRemittance !== null && (
              <DetailItem label="Pending remittance">
                {formatMoney(row.pendingRemittance)}
              </DetailItem>
            )}
          </DetailList>
          {row.carryForwards?.map((allocation) => (
            <div key={allocation.id} className="grid gap-1 text-sm">
              <p className="m-0">
                {allocation.targetRun.reference} ·{" "}
                {formatMoney(allocation.amount)} allocated ·{" "}
                {allocation.releasedAt
                  ? "Released"
                  : allocation.applied
                    ? "Approved"
                    : "Reserved"}
              </p>
              {allocation.applied && (
                <p className="m-0 break-all">
                  Target payroll revision{" "}
                  {allocation.applied.component.item.calculationId}
                </p>
              )}
              {allocation.applied?.evidence.map((entry) => (
                <p
                  key={entry.id}
                  className="m-0 break-all text-muted-foreground"
                >
                  {entry.paymentDate.slice(0, 10)} ·{" "}
                  {entry.kind === "COLLECTION" ? "Collection" : "Remittance"}
                  {entry.reversesId ? " reversal" : ""} ·{" "}
                  {formatMoney(entry.amount)} · {entry.reference}
                </p>
              ))}
              {canEdit &&
                !allocation.releasedAt &&
                !allocation.applied &&
                allocation.targetRun.status === "CALCULATED" && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={releasing}
                    onClick={async () => {
                      setReleasing(true)
                      try {
                        await apiRequest(
                          path +
                            "/deductions/carry-forward/" +
                            encodeURIComponent(allocation.id) +
                            "/release",
                          { method: "POST" },
                        )
                        sileo.success({
                          title:
                            "Allocation released. Recalculate the target payroll.",
                        })
                        resource.retry()
                      } catch (error) {
                        sileo.error({
                          title: errorMessage(
                            error,
                            "Could not release the allocation",
                          ),
                        })
                      } finally {
                        setReleasing(false)
                      }
                    }}
                  >
                    Release carry-forward allocation
                  </Button>
                )}
            </div>
          ))}
          {!row.carryForward &&
            row.carryForwardEligible === false &&
            Number(row.outstanding) > 0 && (
              <Alert>
                Review the outstanding deduction. This installment does not
                permit carry-forward.
              </Alert>
            )}
          {canEdit &&
            Number(row.carryForwardAvailable) > 0 &&
            (allocating ? (
              <CarryForwardForm
                path={path + "/deductions/carry-forward"}
                row={row}
                onSaved={() => {
                  setAllocating(false)
                  resource.retry()
                }}
              />
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAllocating(true)}
              >
                Allocate carry-forward
              </Button>
            ))}
          <h3 className="m-0 text-sm font-semibold">Evidence history</h3>
          {row.evidence.length === 0 ? (
            <p className="m-0 text-sm">No evidence recorded.</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {row.evidence.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="m-0">
                      {entry.paymentDate.slice(0, 10)} ·{" "}
                      {entry.kind === "COLLECTION"
                        ? "Collection"
                        : "Remittance"}
                      {entry.reversesId ? " reversal" : ""} ·{" "}
                      {formatMoney(entry.amount)}
                    </p>
                    <p className="m-0 break-all text-muted-foreground">
                      {entry.reference} · {entry.reason}
                    </p>
                  </div>
                  {canEdit &&
                    !action &&
                    !entry.reversesId &&
                    !row.evidence.some(
                      (event) => event.reversesId === entry.id,
                    ) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAction({ reversal: entry })}
                      >
                        Reverse {entry.reference}
                      </Button>
                    )}
                </li>
              ))}
            </ul>
          )}
          {canEdit &&
            (action ? (
              <EvidenceForm
                path={path + "/deductions"}
                row={row}
                reversal={action.reversal}
                settlements={verified
                  .filter(
                    (entry) =>
                      entry.itemId === row.component.item.id &&
                      !entry.reversesId &&
                      !verified.some((event) => event.reversesId === entry.id),
                  )
                  .map(({ id, reference }) => ({
                    value: id,
                    label: reference,
                  }))}
                onCancel={() => setAction(null)}
                onSaved={() => {
                  setAction(null)
                  resource.retry()
                }}
              />
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAction({ reversal: null })}
              >
                Add verified evidence
              </Button>
            ))}
        </>
      )}
    </SidePanelSection>
  )
}

type RemittanceEvent = Pick<
  Evidence,
  "id" | "reference" | "amount" | "paymentDate" | "reversesId"
>
type RemittanceObligation = {
  id: string
  category: string
  recipient: string
  employeeAmount: string
  employerExpense: string
  payable: string
  paid: string
  outstanding: string
  state: string
  events: RemittanceEvent[]
  editable: boolean
}

export function PayrollRemittanceReview({
  runId,
  canEdit,
}: {
  runId: string
  canEdit: boolean
}) {
  const path =
    "/api/payroll/runs/" +
    encodeURIComponent(runId) +
    "/reconciliation/remittances"
  const [selected, setSelected] = useState("")
  const [action, setAction] = useState<{
    reversal: RemittanceEvent | null
  } | null>(null)
  const resource = useAsyncResource(
    (signal) => apiRequest<{ rows: RemittanceObligation[] }>(path, { signal }),
    [path],
  )
  const row = resource.data?.rows.find(({ id }) => id === selected)
  return (
    <SidePanelSection title="Payroll remittances">
      {resource.loading && <p role="status">Loading payroll remittances…</p>}
      {resource.error && (
        <Alert role="alert">
          {resource.error}{" "}
          <Button type="button" variant="outline" onClick={resource.retry}>
            Retry
          </Button>
        </Alert>
      )}
      {resource.data && !resource.data.rows.length && (
        <p className="m-0 text-sm">
          No approved remittance obligations for this run.
        </p>
      )}
      {!!resource.data?.rows.length && (
        <FilterSelect
          label="Remittance obligation"
          value={selected}
          options={[
            { value: "", label: "Select an obligation" },
            ...resource.data.rows.map((entry) => ({
              value: entry.id,
              label:
                entry.recipient +
                (entry.category === "EXTERNAL_LOAN" ? " · External loan" : ""),
            })),
          ]}
          onChange={(value) => {
            setSelected(value)
            setAction(null)
          }}
        />
      )}
      {row && (
        <>
          <DetailList>
            <DetailItem label="Employee deductions">
              {formatMoney(row.employeeAmount)}
            </DetailItem>
            <DetailItem label="Employer expense">
              {formatMoney(row.employerExpense)}
            </DetailItem>
            <DetailItem label="Approved payable">
              {formatMoney(row.payable)}
            </DetailItem>
            <DetailItem label="Verified remitted">
              {formatMoney(row.paid)}
            </DetailItem>
            <DetailItem label="Outstanding remittance">
              {formatMoney(row.outstanding)}
            </DetailItem>
          </DetailList>
          {row.state === "REVIEW_REQUIRED" && (
            <Alert>Review the supporting evidence for this obligation.</Alert>
          )}
          {row.category === "EXTERNAL_LOAN" && (
            <p className="m-0 text-sm">
              Use deduction collections to record external loan remittance
              evidence.
            </p>
          )}
          {row.events.map((event) => (
            <div
              key={event.id}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <span className="break-words">
                {event.paymentDate.slice(0, 10)} ·{" "}
                {event.reversesId ? "Reversal" : "Remittance"} ·{" "}
                {formatMoney(event.amount)} · {event.reference}
              </span>
              {canEdit &&
                row.editable &&
                !action &&
                !event.reversesId &&
                !row.events.some(
                  ({ reversesId }) => reversesId === event.id,
                ) && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAction({ reversal: event })}
                  >
                    Reverse remittance
                  </Button>
                )}
            </div>
          ))}
          {canEdit &&
            row.editable &&
            (action ? (
              <EvidenceForm
                key={action.reversal?.id ?? row.id}
                agency
                row={row}
                path={path}
                reversal={action.reversal}
                settlements={[]}
                onCancel={() => setAction(null)}
                onSaved={() => {
                  setAction(null)
                  resource.retry()
                }}
              />
            ) : (
              Number(row.outstanding) > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAction({ reversal: null })}
                >
                  Record agency remittance
                </Button>
              )
            ))}
        </>
      )}
    </SidePanelSection>
  )
}
