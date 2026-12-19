"use client"

import { useState } from "react"
import { Eye, Plus } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { FilterSelect, filterBarClass } from "@/components/ui/filter-select"
import { FormInput } from "@/components/ui/form-input"
import { SearchField } from "@/components/ui/search-field"
import { InfoTip } from "@/components/ui/info-tip"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { EmptyState } from "@/components/ui/empty-state"
import { DataTableSkeletonRows } from "@/components/ui/data-table-skeleton"
import {
  TablePaginationFooter,
  pageRange,
} from "@/components/ui/table-pagination-footer"
import {
  ResponsiveDataTable,
  ResponsiveDataTableHeader,
  ResponsiveDataTableBody,
  ResponsiveDataTableRow,
  ResponsiveDataTableCell,
  ResponsiveDataTableColumnHeader,
} from "@/components/ui/responsive-data-table"
import { Pill } from "@/components/ui/pill"
import {
  SidePanelSection,
  DetailList,
  DetailItem,
  SidePanel,
  SidePanelHeader,
  SidePanelBody,
  SidePanelFooter,
  SidePanelError,
} from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { useAsyncResource } from "@/lib/use-async-resource"
import { errorMessage } from "@/lib/error-message"
import { formatDateTime, humanizeEnum } from "@/lib/format"

type Destination = {
  id: string
  employeeId: string
  status: string
  channel: string
  environment?: "REAL" | "XENDIT_TEST" | "LOCAL_SIMULATOR"
  institutionName?: string | null
  batchId?: string
  masked: string
  holderName: string
  submittedBy: string
  submitterName?: string
  reviewedBy: string | null
  reviewerName?: string | null
  reviewedAt: string | null
  reason: string | null
  updatedAt?: string
  employee?: { fullName: string; employeeId: string }
}

const grid =
  "grid grid-cols-[minmax(130px,1.4fr)_minmax(90px,1fr)_minmax(80px,0.9fr)_minmax(100px,1fr)_minmax(90px,0.9fr)_minmax(125px,1.2fr)_56px] items-center gap-3 px-4 py-3 text-xs"
const columns = [
  "Employee",
  "Payout Method",
  "Provider",
  "Account",
  "Status",
  "Last Updated",
  "Action",
]
function method(channel: string | undefined) {
  return channel === "PH_GCASH" || channel === "TEST_EWALLET"
    ? "E-wallet"
    : channel === "PH_BPI" || channel === "TEST_BANK"
      ? "Bank transfer"
      : "Unknown"
}
function provider(channel: string | undefined) {
  return channel === "PH_GCASH"
    ? "GCash"
    : channel === "PH_BPI"
      ? "BPI"
      : channel
        ? humanizeEnum(channel)
        : "Unknown"
}
function masked(value: string) {
  const suffix = value.replace(/[^a-z0-9]/gi, "").slice(-4)
  return suffix.length === 4 ? `•••• ${suffix}` : "••••"
}
function statusTone(status: string) {
  return status === "APPROVED"
    ? "success"
    : status === "REJECTED"
      ? "danger"
      : status === "PENDING"
        ? "warning"
        : "neutral"
}

function DestinationHistory({ id }: { id: string }) {
  const history = useAsyncResource(
    (signal) =>
      apiRequest<{
        events: {
          id: string
          action: string
          actorId: string
          actorName: string
          createdAt: string
          reason: string | null
        }[]
      }>(
        `/api/payroll/disbursements/destinations/${encodeURIComponent(id)}/history`,
        { signal },
      ),
    [id],
  )
  return (
    <div>
      {history.error && <Alert>{history.error}</Alert>}
      {history.loading && <p>Loading history…</p>}
      {history.data?.events.map((event) => (
        <p key={event.id} className="text-xs">
          {event.action} · {event.actorName || event.actorId} ·{" "}
          {new Date(event.createdAt).toLocaleString()}
          {event.reason ? ` · ${event.reason}` : ""}
        </p>
      ))}
    </div>
  )
}

export function PayrollDestinations({
  admin = false,
  canManage = false,
  onClose,
}: {
  admin?: boolean
  canManage?: boolean
  onClose?: () => void
}) {
  const [refresh, setRefresh] = useState(0)
  const [status, setStatus] = useState("")
  const [payoutMethod, setPayoutMethod] = useState("")
  const [addOpen, setAddOpen] = useState(false)
  const [fixture, setFixture] = useState("GCASH_TEST")
  const [holderName, setHolderName] = useState("")
  const [testReference, setTestReference] = useState("")
  const validTestDestination =
    /^\d{4}$/.test(testReference) &&
    /^Test [\p{L}][\p{L} .'-]{0,54}$/iu.test(holderName.trim())
  const [search, setSearch] = useState("")
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [pendingDecision, setPendingDecision] = useState("")
  const [historyId, setHistoryId] = useState("")
  const [selectedId, setSelectedId] = useState("")
  const [page, setPage] = useState(1)
  const account = usePortalAccount()
  const path = admin
    ? "/api/payroll/disbursements/destinations"
    : "/api/staff/my-payroll/destinations"
  const resource = useAsyncResource(
    (signal) =>
      apiRequest<{
        destinations: Destination[]
        testRegistrationAvailable?: boolean
      }>(path, { signal }),
    [path, refresh],
    { fallbackError: "Couldn't load payment details." },
  )
  const items = (resource.data?.destinations ?? []).filter(
    (item) =>
      (!search ||
        `${item.employee?.fullName ?? ""} ${item.employee?.employeeId ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())) &&
      (!admin || !status || item.status === status) &&
      (!admin || !payoutMethod || method(item.channel) === payoutMethod),
  )
  const currentPage = Math.min(page, Math.max(1, Math.ceil(items.length / 10)))
  async function change(url: string, body: object) {
    setBusy(true)
    setPendingDecision(
      "action" in body && typeof body.action === "string" ? body.action : "",
    )
    setError("")
    try {
      await apiRequest(url, { method: "POST", body: JSON.stringify(body) })
      if (!admin && url === path) {
        setAddOpen(false)
        setTestReference("")
        setHolderName("")
      }
      setReasons({})
      setRefresh((value) => value + 1)
    } catch (cause) {
      setError(errorMessage(cause, "Couldn't update payment details."))
    } finally {
      setBusy(false)
      setPendingDecision("")
    }
  }
  const content = (
    <>
      {admin ? (
        <div className={filterBarClass}>
          <SearchField
            label="Search employees"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Search employee name or ID…"
          />
          <FilterSelect
            label="Destination status"
            fitOptions
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={[
              { value: "", label: "All statuses" },
              ...["DRAFT", "PENDING", "APPROVED", "REJECTED", "INACTIVE"].map(
                (value) => ({ value, label: humanizeEnum(value) }),
              ),
            ]}
          />
          <div className="flex min-w-0 items-center gap-2">
            <FilterSelect
              fitOptions
              label="Payout method"
              value={payoutMethod}
              onChange={(value) => {
                setPayoutMethod(value)
                setPage(1)
              }}
              options={[
                { value: "", label: "All payout methods" },
                { value: "E-wallet", label: "E-wallet" },
                { value: "Bank transfer", label: "Bank transfer" },
              ]}
            />
            <InfoTip label="About destination review" align="end">
              Xendit test destinations use synthetic recipients. Approval is an
              internal review decision; real destination collection is disabled.
            </InfoTip>
          </div>
        </div>
      ) : null}
      {error && !addOpen && <Alert role="alert">{error}</Alert>}
      {resource.error &&
        (admin ? (
          <SidePanelError message={resource.error} onRetry={resource.retry} />
        ) : (
          <Alert>{resource.error}</Alert>
        ))}
      {!admin && resource.loading && <p>Loading payment details…</p>}
      {!admin && !resource.loading && !resource.error && !items.length && (
        <p>No destinations found.</p>
      )}
      {admin && !resource.error && (
        <>
          <ResponsiveDataTable
            label="Payout destinations"
            aria-busy={resource.loading}
            className="overflow-x-auto"
          >
            <ResponsiveDataTableHeader rowClassName={grid}>
              {columns.map((title) => (
                <ResponsiveDataTableColumnHeader
                  key={title}
                  className={title === "Action" ? "text-center" : ""}
                >
                  {title}
                </ResponsiveDataTableColumnHeader>
              ))}
            </ResponsiveDataTableHeader>
            <ResponsiveDataTableBody>
              {resource.loading ? (
                <DataTableSkeletonRows
                  label="Payout destinations"
                  rows={3}
                  rowClassName={grid}
                  cellClassNames={columns.map((column) =>
                    column === "Action" ? "text-center" : "",
                  )}
                />
              ) : (
                items
                  .slice((currentPage - 1) * 10, currentPage * 10)
                  .map((item) => (
                    <ResponsiveDataTableRow
                      key={item.id}
                      variant="directory"
                      className={grid}
                    >
                      <ResponsiveDataTableCell>
                        <strong>
                          {item.employee?.fullName ?? item.employeeId}
                        </strong>
                        <div className="text-muted-foreground">
                          {item.employee?.employeeId ?? "—"}
                        </div>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        {method(item.channel)}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        {item.institutionName ??
                          (item.environment === "LOCAL_SIMULATOR"
                            ? method(item.channel)
                            : provider(item.channel))}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        {masked(item.masked)}
                        <span className="block text-muted-foreground">
                          {item.environment === "LOCAL_SIMULATOR"
                            ? "Test environment"
                            : item.environment === "REAL"
                              ? "Real · PHP"
                              : "Xendit test"}
                        </span>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        <Pill tone={statusTone(item.status)}>
                          {humanizeEnum(item.status)}
                        </Pill>
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell>
                        {item.updatedAt
                          ? formatDateTime(item.updatedAt, "Asia/Manila")
                          : "—"}
                      </ResponsiveDataTableCell>
                      <ResponsiveDataTableCell className="text-center">
                        <Button
                          type="button"
                          variant="rowAction"
                          size={null}
                          aria-label={`View destination for ${item.employee?.fullName ?? item.employeeId}`}
                          onClick={() => setSelectedId(item.id)}
                        >
                          <Eye size={15} aria-hidden="true" />
                          <HoverTooltip>View destination details</HoverTooltip>
                        </Button>
                      </ResponsiveDataTableCell>
                    </ResponsiveDataTableRow>
                  ))
              )}
            </ResponsiveDataTableBody>
          </ResponsiveDataTable>
          {!resource.loading && !items.length && (
            <EmptyState
              size="sm"
              title={
                (resource.data?.destinations.length ?? 0) === 0
                  ? "No payout destinations"
                  : "No matching destinations"
              }
            />
          )}
        </>
      )}
      {admin && !resource.loading && !resource.error && items.length > 10 && (
        <TablePaginationFooter
          {...pageRange(currentPage, 10, items.length)}
          page={currentPage}
          total={items.length}
          totalPages={Math.ceil(items.length / 10)}
          label="Payout destination pages"
          onPageChange={setPage}
          hidePaginationWhenSinglePage
        />
      )}
      {items
        .filter((item) => !admin || item.id === selectedId)
        .map((item) => {
          const details = (
            <div key={item.id} className="grid gap-5">
              {admin && (
                <SidePanelSection title="Employee">
                  <DetailList>
                    <DetailItem label="Name">
                      {item.employee?.fullName ?? item.employeeId}
                    </DetailItem>
                    <DetailItem label="Employee ID">
                      {item.employee?.employeeId}
                    </DetailItem>
                  </DetailList>
                </SidePanelSection>
              )}
              <SidePanelSection
                title="Destination"
                action={
                  <Pill tone={statusTone(item.status)}>
                    {admin ? humanizeEnum(item.status) : item.status}
                  </Pill>
                }
              >
                <DetailList>
                  <DetailItem label="Provider">
                    {item.institutionName ??
                      (item.environment === "LOCAL_SIMULATOR"
                        ? "—"
                        : provider(item.channel))}
                  </DetailItem>
                  <DetailItem label="Payout method">
                    {method(item.channel)}
                  </DetailItem>
                  <DetailItem label="Masked account">
                    {masked(item.masked)}
                  </DetailItem>
                  <DetailItem label="Account holder">
                    {item.holderName}
                  </DetailItem>
                  <DetailItem label="Environment">
                    {item.environment === "LOCAL_SIMULATOR"
                      ? "Test environment · Local simulation"
                      : item.environment === "REAL"
                        ? "Real employee destination"
                        : "Xendit test"}
                  </DetailItem>
                  <DetailItem label="Currency">PHP</DetailItem>
                  {item.status === "APPROVED" && (
                    <DetailItem label="Default">
                      Default for this environment
                    </DetailItem>
                  )}
                </DetailList>
              </SidePanelSection>
              <SidePanelSection title="Activity">
                <DetailList>
                  {item.batchId && (
                    <DetailItem label="Source batch">
                      <span className="break-all">{item.batchId}</span>
                    </DetailItem>
                  )}
                  <DetailItem label="Last updated">
                    {item.updatedAt
                      ? formatDateTime(item.updatedAt, "Asia/Manila")
                      : "—"}
                  </DetailItem>
                  <DetailItem label="Submitted by">
                    {item.submitterName ?? item.submittedBy}
                  </DetailItem>
                  {item.reviewedBy && (
                    <DetailItem label="Reviewed by">
                      {item.reviewerName ?? item.reviewedBy}
                    </DetailItem>
                  )}
                  {item.reviewedAt && (
                    <DetailItem label="Reviewed at">
                      {new Date(item.reviewedAt).toLocaleString()}
                    </DetailItem>
                  )}
                  {item.reason && (
                    <DetailItem label="Reason">{item.reason}</DetailItem>
                  )}
                </DetailList>
              </SidePanelSection>
              {!admin && item.status === "DRAFT" && (
                <Button
                  disabled={busy}
                  onClick={() => void change(`${path}/${item.id}/submit`, {})}
                >
                  Submit for approval
                </Button>
              )}
              {!admin &&
                ["DRAFT", "PENDING", "APPROVED"].includes(item.status) && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void change(`${path}/${item.id}/withdraw`, {})
                    }
                  >
                    Withdraw destination
                  </Button>
                )}
              {admin && item.environment !== "LOCAL_SIMULATOR" && (
                <div>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setHistoryId(historyId === item.id ? "" : item.id)
                    }
                  >
                    {historyId === item.id ? "Hide history" : "View history"}
                  </Button>
                  {historyId === item.id && <DestinationHistory id={item.id} />}
                </div>
              )}
              {admin && canManage && item.status === "PENDING" && (
                <div className="grid gap-2">
                  {item.submittedBy === account.id && (
                    <Alert>
                      You cannot review a destination you submitted.
                    </Alert>
                  )}
                  <FormInput
                    aria-label={`Rejection reason for ${item.employee?.fullName ?? "employee"}`}
                    value={reasons[item.id] ?? ""}
                    onChange={(event) =>
                      setReasons((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                    placeholder="Rejection reason"
                  />
                  <div className="flex gap-2">
                    <Button
                      disabled={busy || item.submittedBy === account.id}
                      onClick={() =>
                        void change(`${path}/${item.id}/decision`, {
                          action: "APPROVE",
                        })
                      }
                    >
                      {pendingDecision === "APPROVE" ? "Approving…" : "Approve"}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={
                        busy ||
                        item.submittedBy === account.id ||
                        (reasons[item.id] ?? "").trim().length < 5
                      }
                      onClick={() =>
                        void change(`${path}/${item.id}/decision`, {
                          action: "REJECT",
                          reason: reasons[item.id] ?? "",
                        })
                      }
                    >
                      {pendingDecision === "REJECT" ? "Rejecting…" : "Reject"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
          return admin ? (
            <SidePanel
              readable
              layout="responsive"
              key={item.id}
              open
              onOpenChange={(open) => {
                if (!open) setSelectedId("")
              }}
              busy={busy}
            >
              <SidePanelHeader
                title="Payout destination details"
                description={item.employee?.fullName ?? item.employeeId}
              />
              <SidePanelBody>{details}</SidePanelBody>
            </SidePanel>
          ) : (
            details
          )
        })}
    </>
  )
  return admin ? (
    <div className="grid min-w-0 gap-3">{content}</div>
  ) : (
    <SidePanel
      readable
      layout="responsive"
      open
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
      busy={busy}
    >
      <SidePanelHeader
        title={addOpen ? "Add test destination" : "My payment destination"}
        description={
          addOpen
            ? "Xendit Test Mode uses configured test recipients. Enter only a fictional reference."
            : undefined
        }
      />
      <SidePanelBody>
        {addOpen ? (
          <form
            id="staff-test-payout-destination"
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy && validTestDestination)
                void change(path, {
                  fixture,
                  testReference,
                  holderName: holderName.trim(),
                })
            }}
          >
            <label className="grid gap-2 text-sm">
              Bank or e-wallet
              <Select value={fixture} onValueChange={setFixture}>
                <SelectTrigger aria-label="Bank or e-wallet">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GCASH_TEST">
                    GCash (test e-wallet)
                  </SelectItem>
                  <SelectItem value="BPI_TEST">
                    Test BPI bank account
                  </SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm">
              Fictional account holder (begin with Test)
              <FormInput
                value={holderName}
                onChange={(event) => setHolderName(event.target.value)}
                placeholder="e.g. Test Employee"
                maxLength={60}
                required
                autoComplete="off"
              />
            </label>
            <label className="grid gap-2 text-sm">
              Four-digit fictional test reference
              <FormInput
                value={testReference}
                onChange={(event) => setTestReference(event.target.value)}
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                placeholder="e.g. 1234"
                required
                autoComplete="off"
              />
            </label>
            {error && <Alert role="alert">{error}</Alert>}
          </form>
        ) : (
          <SidePanelSection title="My payment details">
            <div className="grid gap-3 text-sm">{content}</div>
          </SidePanelSection>
        )}
      </SidePanelBody>
      {(addOpen || resource.data?.testRegistrationAvailable) && (
        <SidePanelFooter>
          {addOpen ? (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setError("")
                  setAddOpen(false)
                }}
              >
                Back
              </Button>
              <Button
                variant="brand"
                type="submit"
                form="staff-test-payout-destination"
                disabled={busy || !validTestDestination}
              >
                {busy ? "Saving…" : "Save test destination"}
              </Button>
            </>
          ) : (
            <Button
              variant="brand"
              onClick={() => {
                setError("")
                setAddOpen(true)
              }}
            >
              <Plus size={14} aria-hidden="true" />
              Add test destination
            </Button>
          )}
        </SidePanelFooter>
      )}
    </SidePanel>
  )
}
