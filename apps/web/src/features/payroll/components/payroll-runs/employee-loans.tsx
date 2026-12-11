"use client"

import { useState, type FormEvent } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DateInput } from "@/components/ui/date-input"
import { FilterSelect } from "@/components/ui/filter-select"
import { Form } from "@/components/ui/form"
import { FormInput } from "@/components/ui/form-input"
import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { errorMessage } from "@/lib/error-message"
import { sileo } from "@/lib/toast"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatMoney } from "../../model/payroll-run-view"

const classifications = [
  { value: "COMPANY_ISSUED", label: "Company-issued" },
  { value: "GOVERNMENT_AGENCY", label: "Government agency" },
  { value: "THIRD_PARTY_LENDER", label: "Third-party lender" },
]

const changeTypes = [
  { value: "AMENDMENT", label: "Amend repayment schedule" },
  { value: "PAYOFF", label: "Schedule early payoff" },
  { value: "PRINCIPAL_ADJUSTMENT", label: "Adjust principal" },
  { value: "RETRY", label: "Authorize installment retry" },
]

type Loan = {
  id: string
  reference: string
  lender: string
  kind: string
  principal: string
  contractualInterest: string
  totalRepayment: string
  outstanding: string
  reserved?: string
  adjustedPrincipal?: string
  changes?: {
    id: string
    kind: string
    effectiveFrom: string
    evidenceReference: string
    reason: string
    balanceAdjustment: string
  }[]
  remainingInstallments: number
  agreementReference: string
  authorizationReference: string
  authorizedFrom: string
  authorizedThrough: string
  allowPartial: boolean
  stop: { effectiveFrom: string; reason: string } | null
  installments: {
    id: string
    dueDate: string
    amount: string
    collected: string
    outstanding: string
    replacement?: { changeId: string } | null
    deduction: {
      approved: string
      component: { item: { calculationId: string } }
      evidence: {
        id: string
        kind: string
        amount: string
        reference: string
        reversesId: string | null
      }[]
    } | null
  }[]
}

function LoanChangeForm({
  loan,
  path,
  onSaved,
  onCancel,
}: {
  loan: Loan
  path: string
  onSaved: () => void
  onCancel: () => void
}) {
  const [kind, setKind] = useState("")
  const [direction, setDirection] = useState("DECREASE")
  const [installmentId, selectInstallment] = useState("")
  const [count, setCount] = useState(1)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const single = kind === "PAYOFF" || kind === "RETRY"
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const installments = Array.from(
      { length: single ? 1 : count },
      (_, index) => ({
        dueDate: fields.get(`change-date-${index}`),
        amount: fields.get(`change-amount-${index}`),
      }),
    )
    setPending(true)
    setError("")
    try {
      await apiRequest(path, {
        method: "POST",
        body: JSON.stringify({
          kind,
          direction,
          installmentId,
          installments,
          confirmed: fields.get("change-confirmed") === "on",
          releaseApprovedRemainder:
            fields.get("release-approved-remainder") === "on",
          effectiveFrom: fields.get("effectiveFrom"),
          evidenceReference: fields.get("evidenceReference"),
          authorizationReference: fields.get("changeAuthorization"),
          reason: fields.get("changeReason"),
          authorizedThrough: fields.get("changeAuthorizedThrough"),
          principalAdjustment: fields.get("adjustment"),
        }),
      })
      sileo.success({ title: "Loan change recorded" })
      onSaved()
    } catch (problem) {
      setError(errorMessage(problem, "Could not record the loan change"))
    } finally {
      setPending(false)
    }
  }
  return (
    <Form className="grid gap-3" onSubmit={save}>
      {error && <Alert role="alert">{error}</Alert>}
      <FilterSelect
        label="Loan change"
        value={kind}
        options={[{ value: "", label: "Select a change" }, ...changeTypes]}
        onChange={(value) => {
          setKind(value)
          setCount(1)
          setError("")
        }}
      />
      {kind && (
        <>
          <label className="grid gap-1 text-sm">
            Effective date
            <DateInput name="effectiveFrom" required />
          </label>
          <label className="grid gap-1 text-sm">
            {kind === "PAYOFF"
              ? "Contractual terms or lender payoff statement"
              : "Supporting evidence reference"}
            <FormInput name="evidenceReference" maxLength={250} required />
          </label>
          <label className="grid gap-1 text-sm">
            Change authorization reference
            <FormInput name="changeAuthorization" maxLength={250} required />
          </label>
          <label className="grid gap-1 text-sm">
            Change authorization ends
            <DateInput
              name="changeAuthorizedThrough"
              defaultValue={loan.authorizedThrough.slice(0, 10)}
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Reason for change
            <FormInput name="changeReason" maxLength={500} required />
          </label>
          {kind === "PRINCIPAL_ADJUSTMENT" && (
            <>
              <FilterSelect
                label="Principal adjustment direction"
                value={direction}
                options={[
                  { value: "DECREASE", label: "Decrease" },
                  { value: "INCREASE", label: "Increase" },
                ]}
                onChange={setDirection}
              />
              <label className="grid gap-1 text-sm">
                Principal adjustment (PHP)
                <FormInput name="adjustment" inputMode="decimal" required />
              </label>
            </>
          )}
          {kind === "RETRY" && (
            <FilterSelect
              label="Original installment"
              value={installmentId}
              options={[
                {
                  value: "",
                  label: "Select the missed or partial installment",
                },
                ...loan.installments
                  .filter(
                    (row) => !row.replacement && Number(row.outstanding) > 0,
                  )
                  .map((row) => ({
                    value: row.id,
                    label: `${row.dueDate.slice(0, 10)} · ${formatMoney(row.amount)}`,
                  })),
              ]}
              onChange={selectInstallment}
            />
          )}
          {kind === "RETRY" &&
            loan.installments.some(
              (row) =>
                row.id === installmentId &&
                Number(row.deduction?.approved ?? 0) > Number(row.collected),
            ) && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox name="release-approved-remainder" /> I verified the
                original payroll will no longer withhold its uncollected
                reservation
              </label>
            )}
          {Array.from({ length: single ? 1 : count }, (_, index) => (
            <div key={`${kind}-${index}`} className="grid gap-2 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">
                Replacement {index + 1} date
                <DateInput name={`change-date-${index}`} required />
              </label>
              <label className="grid gap-1 text-sm">
                Replacement {index + 1} amount (PHP)
                <FormInput
                  name={`change-amount-${index}`}
                  inputMode="decimal"
                  required
                />
              </label>
            </div>
          ))}
          {!single && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={pending || count >= 360}
                onClick={() => setCount(count + 1)}
              >
                Add replacement installment
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending || count === 0}
                onClick={() => setCount(count - 1)}
              >
                Remove last replacement
              </Button>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox name="change-confirmed" /> I verified the terms and
            authorization for this change
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={pending || !kind || (kind === "RETRY" && !installmentId)}
        >
          Save loan change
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

function LoanAgreementForm({
  path,
  onSaved,
  onCancel,
}: {
  path: string
  onSaved: () => void
  onCancel: () => void
}) {
  const [kind, setKind] = useState("")
  const [rows, setRows] = useState([0])
  const [nextRow, setNextRow] = useState(1)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      await apiRequest(path, {
        method: "POST",
        body: JSON.stringify({
          kind,
          lender: fields.get("lender"),
          reference: fields.get("reference"),
          agreementReference: fields.get("agreementReference"),
          authorizationReference: fields.get("authorizationReference"),
          authorizedFrom: fields.get("authorizedFrom"),
          authorizedThrough: fields.get("authorizedThrough"),
          principal: fields.get("principal"),
          contractualInterest: fields.get("contractualInterest"),
          allowPartial: fields.get("partial") === "on",
          installments: rows.map((row) => ({
            dueDate: fields.get(`date-${row}`),
            amount: fields.get(`amount-${row}`),
          })),
        }),
      })
      sileo.success({ title: "Employee loan recorded" })
      onSaved()
    } catch (problem) {
      setError(errorMessage(problem, "Could not record the employee loan"))
    } finally {
      setPending(false)
    }
  }
  return (
    <Form className="grid gap-3" onSubmit={save}>
      {error && <Alert role="alert">{error}</Alert>}
      <FilterSelect
        label="Loan classification"
        value={kind}
        options={[
          { value: "", label: "Select classification" },
          ...classifications,
        ]}
        onChange={setKind}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Lender
          <FormInput name="lender" maxLength={120} required />
        </label>
        <label className="grid gap-1 text-sm">
          Loan reference
          <FormInput name="reference" maxLength={120} required />
        </label>
        <label className="grid gap-1 text-sm">
          Agreement or official schedule
          <FormInput name="agreementReference" maxLength={250} required />
        </label>
        <label className="grid gap-1 text-sm">
          Authorization reference
          <FormInput name="authorizationReference" maxLength={250} required />
        </label>
        <label className="grid gap-1 text-sm">
          Authorization starts
          <DateInput name="authorizedFrom" required />
        </label>
        <label className="grid gap-1 text-sm">
          Authorization ends
          <DateInput name="authorizedThrough" required />
        </label>
        <label className="grid gap-1 text-sm">
          Principal (PHP)
          <FormInput name="principal" inputMode="decimal" required />
        </label>
        <label className="grid gap-1 text-sm">
          Contractual interest (PHP)
          <FormInput
            name="contractualInterest"
            inputMode="decimal"
            defaultValue="0.00"
            required
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox name="partial" /> Agreement permits partial payroll collection
      </label>
      <h4 className="m-0 text-sm font-semibold">Contractual schedule</h4>
      {rows.map((row, index) => (
        <div key={row} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="grid gap-1 text-sm">
            Installment {index + 1} date
            <DateInput name={`date-${row}`} required />
          </label>
          <label className="grid gap-1 text-sm">
            Installment {index + 1} amount (PHP)
            <FormInput name={`amount-${row}`} inputMode="decimal" required />
          </label>
          <Button
            type="button"
            variant="outline"
            className="self-end"
            disabled={rows.length === 1 || pending}
            onClick={() =>
              setRows((current) => current.filter((key) => key !== row))
            }
          >
            Remove installment {index + 1}
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 360 || pending}
          onClick={() => {
            setRows((current) => [...current, nextRow])
            setNextRow((current) => current + 1)
          }}
        >
          Add installment
        </Button>
        <Button type="submit" disabled={pending || !kind}>
          Save employee loan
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

export function EmployeeLoans({
  employeeId,
  canManage,
}: {
  employeeId: string
  canManage: boolean
}) {
  const path =
    "/api/payroll/compensation/" + encodeURIComponent(employeeId) + "/loans"
  const [adding, setAdding] = useState(false)
  const [selected, setSelected] = useState("")
  const [stopping, setStopping] = useState(false)
  const [changing, setChanging] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const resource = useAsyncResource(
    (signal) => apiRequest<{ rows: Loan[] }>(path, { signal }),
    [path],
  )
  const rows = resource.data?.rows ?? []
  const loan = rows.find((row) => row.id === selected)
  const date = (value: string) => value.slice(0, 10)
  async function stop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!loan || pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      await apiRequest(path + "/" + encodeURIComponent(loan.id) + "/stop", {
        method: "POST",
        body: JSON.stringify({ reason: fields.get("reason") }),
      })
      sileo.success({ title: "Future payroll repayments stopped" })
      setStopping(false)
      resource.retry()
    } catch (problem) {
      setError(errorMessage(problem, "Could not stop payroll repayments"))
    } finally {
      setPending(false)
    }
  }
  return (
    <SidePanelSection title="Employee loans">
      {resource.loading && <p role="status">Loading employee loans…</p>}
      {resource.error && (
        <Alert role="alert">
          {resource.error}{" "}
          <Button type="button" variant="outline" onClick={resource.retry}>
            Retry
          </Button>
        </Alert>
      )}
      {resource.data && !rows.length && (
        <p className="m-0 text-sm">No employee loan agreements recorded.</p>
      )}
      {canManage &&
        (adding ? (
          <LoanAgreementForm
            path={path}
            onCancel={() => setAdding(false)}
            onSaved={() => {
              setAdding(false)
              resource.retry()
            }}
          />
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setAdding(true)}
          >
            Add employee loan
          </Button>
        ))}
      {!!rows.length && (
        <FilterSelect
          label="Employee loan"
          value={selected}
          options={[
            { value: "", label: "Select a loan" },
            ...rows.map((row) => ({
              value: row.id,
              label: row.lender + " · " + row.reference,
            })),
          ]}
          onChange={(value) => {
            setSelected(value)
            setStopping(false)
            setChanging(false)
            setError("")
          }}
        />
      )}
      {loan && (
        <>
          <DetailList>
            <DetailItem label="Classification">
              {classifications.find(({ value }) => value === loan.kind)?.label}
            </DetailItem>
            <DetailItem label="Contractual principal">
              {formatMoney(loan.principal)}
            </DetailItem>
            <DetailItem label="Contractual interest">
              {formatMoney(loan.contractualInterest)}
            </DetailItem>
            <DetailItem label="Total repayment">
              {formatMoney(loan.totalRepayment)}
            </DetailItem>
            <DetailItem label="Outstanding loan balance">
              {formatMoney(loan.outstanding)}
            </DetailItem>
            {loan.reserved !== undefined && (
              <DetailItem label="Reserved in approved payroll">
                {formatMoney(loan.reserved)}
              </DetailItem>
            )}
            {loan.adjustedPrincipal &&
              loan.adjustedPrincipal !== loan.principal && (
                <DetailItem label="Adjusted principal">
                  {formatMoney(loan.adjustedPrincipal)}
                </DetailItem>
              )}
            <DetailItem label="Unsettled installments">
              {loan.remainingInstallments}
            </DetailItem>
            <DetailItem label="Agreement reference">
              {loan.agreementReference}
            </DetailItem>
            <DetailItem label="Authorization">
              {loan.authorizationReference} · {date(loan.authorizedFrom)}{" "}
              through {date(loan.authorizedThrough)}
            </DetailItem>
            <DetailItem label="Partial collection">
              {loan.allowPartial ? "Permitted" : "Prohibited"}
            </DetailItem>
          </DetailList>
          {loan.stop ? (
            <Alert>
              Payroll repayments stopped {date(loan.stop.effectiveFrom)}.{" "}
              {loan.stop.reason}
            </Alert>
          ) : (
            canManage &&
            (stopping ? (
              <Form className="grid gap-2" onSubmit={stop}>
                {error && <Alert role="alert">{error}</Alert>}
                <label className="grid gap-1 text-sm">
                  Reason for stopping repayments
                  <FormInput name="reason" maxLength={500} required />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={pending}>
                    Confirm stop
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={() => setStopping(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </Form>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStopping(true)}
              >
                Stop future payroll repayments
              </Button>
            ))
          )}
          {canManage &&
            !loan.stop &&
            !stopping &&
            (changing ? (
              <LoanChangeForm
                loan={loan}
                path={path + "/" + encodeURIComponent(loan.id) + "/changes"}
                onCancel={() => setChanging(false)}
                onSaved={() => {
                  setChanging(false)
                  resource.retry()
                }}
              />
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setChanging(true)}
              >
                Change loan repayments
              </Button>
            ))}
          {!!loan.changes?.length && (
            <>
              <h4 className="m-0 text-sm font-semibold">Loan change history</h4>
              <ul className="m-0 grid list-none gap-2 p-0 text-sm">
                {loan.changes.map((change) => (
                  <li key={change.id} className="break-words">
                    {date(change.effectiveFrom)} ·{" "}
                    {
                      changeTypes.find(({ value }) => value === change.kind)
                        ?.label
                    }{" "}
                    · {change.evidenceReference} · {change.reason}
                    {Number(change.balanceAdjustment) !== 0 && (
                      <>
                        {" "}
                        · {formatMoney(change.balanceAdjustment)} balance
                        adjustment
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4 className="m-0 text-sm font-semibold">Repayment history</h4>
          <ul className="m-0 grid list-none gap-2 p-0">
            {loan.installments.map((row) => (
              <li key={row.id} className="grid gap-1 break-words text-sm">
                <span>
                  {date(row.dueDate)} · {formatMoney(row.amount)} scheduled ·{" "}
                  {formatMoney(row.collected)} verified ·{" "}
                  {formatMoney(row.outstanding)} outstanding
                  {row.replacement && " · Replaced"}
                </span>
                {row.deduction && (
                  <>
                    <span className="text-muted-foreground">
                      Revision {row.deduction.component.item.calculationId} ·{" "}
                      {formatMoney(row.deduction.approved)} approved
                    </span>
                    {row.deduction.evidence.map((entry) => (
                      <span key={entry.id} className="text-muted-foreground">
                        {entry.kind === "COLLECTION"
                          ? "Collection"
                          : "Remittance"}
                        {entry.reversesId ? " reversal" : ""} ·{" "}
                        {formatMoney(entry.amount)} · {entry.reference}
                      </span>
                    ))}
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </SidePanelSection>
  )
}
