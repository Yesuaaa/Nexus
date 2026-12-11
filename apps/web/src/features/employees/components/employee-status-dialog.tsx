import { useState } from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  SidePanel,
  SidePanelBody,
  SidePanelButton,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  getEmployeeStatusOptions,
  updateEmployee,
  type Employee,
  type EmployeeStatusOptions,
} from "../api/employees-api"
import { errorMessage } from "@/lib/error-message"
import { useAsyncResource } from "@/lib/use-async-resource"

export function EmployeeStatusDialog({
  employee,
  action,
  onClose,
  onSaved,
}: {
  employee: Employee
  action: "deactivate" | "reactivate"
  onClose: () => void
  onSaved: () => void
}) {
  const deactivating = action === "deactivate"
  // An HR record without a login has only its own status to change.
  const withoutLogin = employee.accountId === null
  const actionLabel = withoutLogin
    ? deactivating
      ? "Mark as inactive"
      : "Mark as active"
    : deactivating
      ? "Deactivate account"
      : "Reactivate account"
  const options = useAsyncResource<EmployeeStatusOptions>(
    (signal) => getEmployeeStatusOptions(employee.id, signal),
    [employee.departmentId, employee.id],
    { fallbackError: "Couldn't load department head options." },
  )
  const statusOptions = options.data ?? null
  const { loading: optionsLoading, error: optionsError } = options
  // The recommended replacement is preselected until the user picks one.
  const [replacementChoice, setReplacementHeadEmployeeId] = useState<
    string | null
  >(null)
  const replacementHeadEmployeeId =
    replacementChoice ?? statusOptions?.recommendedReplacementEmployeeId ?? ""
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  const changingHeadStatus = Boolean(
    deactivating && statusOptions?.isDepartmentHead,
  )

  async function submit() {
    if (
      pending ||
      !statusOptions ||
      (changingHeadStatus && !replacementHeadEmployeeId)
    )
      return
    setPending(true)
    setError("")
    try {
      await updateEmployee(employee.id, {
        status: deactivating ? "INACTIVE" : "ACTIVE",
        ...(changingHeadStatus ? { replacementHeadEmployeeId } : {}),
      })
      onSaved()
    } catch (reason: unknown) {
      setError(
        errorMessage(
          reason,
          withoutLogin
            ? "Couldn't change the employee's status."
            : deactivating
              ? "Couldn't deactivate the account."
              : "Couldn't reactivate the account.",
        ),
      )
    } finally {
      setPending(false)
    }
  }

  const panel = useSidePanel(onClose)
  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      busy={pending}
      dismissible={false}
    >
      <SidePanelHeader
        title={actionLabel + "?"}
        description={
          withoutLogin
            ? `${employee.fullName} has no login account. This changes the status on their employee record.`
            : deactivating
              ? `This signs ${employee.fullName} out and blocks sign-in. Any open shift stops accruing time and needs a confirmed clock-out in Time Logs.`
              : `This lets ${employee.fullName} sign in again with their existing password.`
        }
        wrapDescription
        closeLabel={`Close ${actionLabel.toLowerCase()} panel`}
        closeDisabled={pending}
      />
      <SidePanelBody className="gap-3">
        {optionsLoading && (
          <p
            className="m-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]"
            role="status"
          >
            Checking department head assignment…
          </p>
        )}
        {optionsError && (
          <Alert as="div" className="grid gap-2">
            <p className="m-0">{optionsError}</p>
            <Button
              type="button"
              variant="outline"
              className="h-auto min-h-0 w-fit border-0 bg-transparent p-0 font-semibold text-[color:var(--portal-selected-text,#244993)] shadow-none hover:bg-transparent"
              disabled={optionsLoading || pending}
              onClick={options.retry}
            >
              Try again
            </Button>
          </Alert>
        )}
        {changingHeadStatus && statusOptions && (
          <div className="grid gap-2">
            <label
              className="grid gap-1.5 text-xs font-semibold"
              htmlFor="temporary-department-head"
            >
              Temporary department head
              {statusOptions.replacementCandidates.length > 0 ? (
                <Select
                  value={replacementHeadEmployeeId}
                  onValueChange={(value) => {
                    setReplacementHeadEmployeeId(value)
                    setError("")
                  }}
                  disabled={pending}
                >
                  <SelectTrigger
                    id="temporary-department-head"
                    className="h-10 rounded-lg border-[color:var(--portal-control-border,#d6dfec)] bg-background px-[11px] text-sm"
                  >
                    <SelectValue placeholder="Choose a department member" />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.replacementCandidates.map(
                      (candidate, index) => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.fullName}
                          {candidate.email ? ` — ${candidate.email}` : ""}
                          {index === 0 ? " · Most senior" : ""}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              ) : (
                <Alert as="span" className="block font-normal">
                  No active Staff member with an EXP account is available.
                  Assign a department head first.
                </Alert>
              )}
            </label>
            {statusOptions.replacementCandidates.length > 0 && (
              <p className="m-0 text-[11px] font-normal text-[color:var(--portal-muted-foreground,#738096)]">
                The longest-serving active member is selected by default. You
                can choose someone else before confirming.
              </p>
            )}
          </div>
        )}
        {!deactivating && statusOptions?.willRestoreOriginalHead && (
          <p className="m-0 rounded-lg bg-[var(--portal-selected,#eef4ff)] p-3 text-xs text-[color:var(--portal-selected-text,#24437e)]">
            Returning to Active will restore {employee.fullName} as the
            department head and remove the temporary assignment.
          </p>
        )}
        {error && <Alert>{error}</Alert>}
      </SidePanelBody>
      <SidePanelFooter>
        <SidePanelButton
          variant="secondary"
          type="button"
          disabled={pending}
          onClick={() => panel.close()}
        >
          Cancel
        </SidePanelButton>
        <SidePanelButton
          type="button"
          variant={deactivating ? "danger" : "primary"}
          disabled={
            pending ||
            optionsLoading ||
            !statusOptions ||
            (changingHeadStatus && !replacementHeadEmployeeId)
          }
          onClick={() => void submit()}
        >
          {pending ? "Saving..." : actionLabel}
        </SidePanelButton>
      </SidePanelFooter>
    </SidePanel>
  )
}
