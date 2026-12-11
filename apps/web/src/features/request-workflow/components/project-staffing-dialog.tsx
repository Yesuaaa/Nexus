"use client"

import { Checkbox } from "@/components/ui/checkbox"

import { useState } from "react"
import { Check, Users } from "lucide-react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { FormInput } from "@/components/ui/form-input"
import { MemberIdentity } from "@/components/ui/member-identity"
import { Modal, ModalFooter, ModalHeader } from "@/components/ui/modal"
import { DialogStepProgress } from "@/components/ui/dialog-step-progress"
import { SearchField } from "@/components/ui/search-field"
import { humanizeEnum } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { WorkflowControls } from "../hooks/use-request-workflow"
import type { Workflow } from "../model/workflow"
import { WorkflowDraftFrame } from "./workflow-draft-frame"
import {
  WorkflowDraftFooter,
  draftPrimaryButton,
  draftSecondaryButton,
} from "./workflow-draft-footer"

type StaffOption = NonNullable<Workflow["internal"]>["staff"][number]

function canAssign(person: StaffOption) {
  return (
    person.status === "ACTIVE" &&
    person.eligible !== false &&
    !person.availability?.onFullDayLeave
  )
}

function workloadText(person: StaffOption) {
  const availability = person.availability
  if (!availability) return null
  if (availability.onFullDayLeave) return "On approved leave today"
  if (availability.capacityHours === null) return "Weekly capacity unknown"
  const { assignedHours, capacityHours, hasUnestimatedAssignments } =
    availability
  const load = `${assignedHours} of ${capacityHours} hours allocated this week`
  const status =
    assignedHours > capacityHours
      ? "Over capacity"
      : assignedHours === capacityHours
        ? "At capacity"
        : null
  return [
    load,
    status,
    hasUnestimatedAssignments ? "Some assignments lack hours" : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

export function ProjectStaffingDialog({
  workflow,
  controls,
  mode,
  onClose,
  onMutationSuccess,
  onReturnFocus,
  sheet = false,
}: {
  workflow: Workflow
  controls: WorkflowControls
  mode: "activation" | "staffing"
  onClose: () => void
  onMutationSuccess?: () => void
  /** Moves focus back to the workspace after a sheet closes or a dialog loses its opener. */
  onReturnFocus: () => void
  sheet?: boolean
}) {
  const staff = workflow.internal?.staff ?? []
  const teams = workflow.internal?.teams ?? []
  const [selection, setSelection] = useState(() =>
    staff
      .filter((person) => person.assigned && canAssign(person))
      .map((person) => person.id),
  )
  const [selectedTeams, setSelectedTeams] = useState<string[]>([])
  const [search, setSearch] = useState("")
  const [projectName, setProjectName] = useState(
    workflow.project?.name || workflow.request.title,
  )
  const [actionError, setActionError] = useState("")
  const eligible = new Set(staff.filter(canAssign).map(({ id }) => id))
  const teamMembers = new Set(
    teams
      .filter((team) => selectedTeams.includes(team.id))
      .flatMap((team) => team.employeeIds),
  )
  const selected = staff.filter(
    (person) =>
      canAssign(person) &&
      (selection.includes(person.id) || teamMembers.has(person.id)),
  )
  const teamSelectionInvalid = selectedTeams.some((id) => {
    const team = teams.find((item) => item.id === id)
    return (
      !team?.employeeIds.length ||
      team.employeeIds.some((employeeId) => !eligible.has(employeeId))
    )
  })
  const assigned = staff.filter((person) => person.assigned)
  const unavailable = assigned.filter((person) => !canAssign(person))
  const approved =
    selected.length > 0 &&
    selected.length === assigned.length &&
    assigned.every(
      (person) =>
        canAssign(person) &&
        (selection.includes(person.id) || teamMembers.has(person.id)),
    )
  const activation = mode === "activation"
  const selectionInvalid =
    teamSelectionInvalid || (!(activation && approved) && selected.length > 30)
  const mutable =
    workflow.permissions.manage &&
    !!workflow.internal &&
    !!workflow.approval &&
    (activation
      ? workflow.state === "READY_FOR_ACTIVATION"
      : [
          "AGREEMENT_PAYMENT_PENDING",
          "READY_FOR_ACTIVATION",
          "ACTIVE_PROJECT",
        ].includes(workflow.state))
  const visible = staff.filter((person) =>
    `${person.fullName} ${person.position ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  )
  function close() {
    onClose()
    if (sheet) onReturnFocus()
  }

  async function submit() {
    if (controls.busy || !mutable || !selected.length || selectionInvalid)
      return
    setActionError("")
    if (activation && approved) {
      const name = projectName.trim()
      if (name.length < 2 || name.length > 120) {
        setActionError("Enter a project name between 2 and 120 characters.")
        return
      }
      if (await controls.act({ type: "ACTIVATE_PROJECT", projectName: name }))
        close()
      else setActionError("Couldn't activate the project. Please try again.")
    } else {
      if (
        await controls.act({
          type: "STAFF_PROJECT",
          employeeIds: selection.filter((id) => eligible.has(id)),
          ...(selectedTeams.length && {
            teamIds: selectedTeams,
            expectedEmployeeIds: selected.map(({ id }) => id),
          }),
        })
      ) {
        if (activation) {
          setSelection(selected.map(({ id }) => id))
          setSelectedTeams([])
        } else {
          onMutationSuccess?.()
          close()
        }
      } else
        setActionError(
          "Couldn't approve staffing. Your selection is saved here so you can retry.",
        )
    }
  }
  const content = (
    <>
      {!sheet && (
        <ModalHeader
          eyebrow={workflow.request.referenceNumber || workflow.request.id}
          title={activation ? "Activate project" : "Manage project staff"}
          description={`${workflow.request.serviceName} · ${workflow.request.department?.name || "Your department"}`}
          closeLabel="Close project staffing"
          closeDisabled={controls.busy}
        />
      )}
      {activation && !sheet && (
        <DialogStepProgress
          steps={[{ label: "Approve staffing" }, { label: "Activate project" }]}
          currentStep={approved ? 1 : 0}
          label="Project activation steps"
        />
      )}
      {activation && sheet && (
        <div className="space-y-3">
          <ol
            aria-label="Project activation steps"
            className="m-0 grid list-none grid-cols-2 gap-2 p-0"
          >
            {["Approve staffing", "Activate project"].map((label, index) => (
              <li
                key={label}
                aria-current={index === (approved ? 1 : 0) ? "step" : undefined}
                className={cn(
                  "flex items-center justify-center gap-1.5 text-[10px] font-semibold",
                  index <= (approved ? 1 : 0)
                    ? "text-[color:var(--portal-selected-text,#203f8c)]"
                    : "text-[color:var(--portal-secondary-text,#52627a)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full text-[10px]",
                    index === (approved ? 1 : 0)
                      ? "bg-[var(--portal-brand,#203f8c)] text-white"
                      : approved
                        ? "bg-[var(--portal-selected,#edf2fb)] text-[color:var(--portal-selected-text,#203f8c)]"
                        : "bg-[var(--portal-canvas,#f5f7fa)] text-[color:var(--portal-muted-foreground,#8791a2)]",
                  )}
                >
                  {approved && index === 0 ? <Check size={12} /> : index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
          <div
            role="progressbar"
            aria-label="Project activation progress"
            aria-valuemin={0}
            aria-valuemax={2}
            aria-valuenow={approved ? 2 : 1}
            className="h-[3px] overflow-hidden rounded-full bg-[var(--portal-skeleton,#e8edf5)]"
          >
            <div
              className="h-full rounded-full bg-[var(--portal-brand,#203f8c)] transition-[width] duration-200 ease-out motion-reduce:transition-none"
              style={{ width: approved ? "100%" : "50%" }}
            />
          </div>
        </div>
      )}
      <div
        className={cn(
          "min-h-0 flex-1",
          sheet ? "py-3" : "overflow-y-auto px-5 py-5 sm:px-6",
        )}
      >
        {activation && (
          <div className="mb-5 grid gap-1.5">
            <label
              className="text-xs font-semibold text-foreground"
              htmlFor="project-activation-name"
            >
              Project name
            </label>
            <FormInput
              id="project-activation-name"
              value={projectName}
              maxLength={120}
              aria-describedby="project-activation-name-help"
              disabled={controls.busy || !mutable}
              onChange={(event) => {
                setProjectName(event.target.value)
                setActionError("")
              }}
            />
            <p
              id="project-activation-name-help"
              className="m-0 text-[11px] leading-5 text-[color:var(--portal-muted-foreground,#738096)]"
            >
              This name appears in the client project portal and workspace.
            </p>
          </div>
        )}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="m-0 text-sm font-semibold text-[color:var(--portal-foreground,#182235)]">
              Select your project team
            </h3>
            <p className="mt-1 mb-0 text-xs leading-5 text-[color:var(--portal-muted-foreground,#738096)]">
              Choose teams, individual staff, or both.
            </p>
          </div>
          <span
            className="shrink-0 rounded-full bg-[var(--portal-selected,#eaf0fb)] px-2.5 py-1 text-[10px] font-semibold text-[color:var(--portal-selected-text,#203f8c)]"
            role="status"
          >
            {selected.length} selected
          </span>
        </div>
        {teams.length > 0 && (
          <fieldset
            className="mb-4 grid gap-2"
            disabled={controls.busy || !mutable}
          >
            <legend className="mb-2 text-xs font-semibold">
              Department teams
            </legend>
            {teams.map((team) => {
              const checked = selectedTeams.includes(team.id)
              const available =
                team.employeeIds.length > 0 &&
                team.employeeIds.every((id) => eligible.has(id))
              const description =
                team.employeeIds.length === 0
                  ? "No members"
                  : `${team.employeeIds.length} staff${available ? "" : " · Some members are unavailable"}`
              return (
                <label
                  key={team.id}
                  className="flex items-center gap-3 rounded-lg border p-2.5 text-xs"
                >
                  <Checkbox
                    checked={checked}
                    disabled={!available && !checked}
                    onChange={(event) => {
                      setSelectedTeams((current) =>
                        event.target.checked
                          ? [...current, team.id]
                          : current.filter((id) => id !== team.id),
                      )
                      setActionError("")
                    }}
                  />
                  <span>
                    <span className="block font-semibold">{team.name}</span>
                    <span className="text-muted-foreground">{description}</span>
                  </span>
                </label>
              )
            })}
          </fieldset>
        )}
        {selectionInvalid && (
          <Alert className="mb-3">
            {teamSelectionInvalid
              ? "Review the selected teams and their current members."
              : "Select at most 30 staff."}
          </Alert>
        )}
        {!!staff.length && (
          <SearchField
            label="Search department staff"
            placeholder="Search name or job title…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            containerClassName="mb-3 w-full max-[1050px]:w-full"
          />
        )}
        <fieldset
          disabled={controls.busy || !mutable}
          className="m-0 border-0 p-0"
        >
          <legend className="sr-only">Department employees</legend>
          <ul
            className={cn(
              "m-0 grid list-none gap-2 p-0",
              !sheet && "max-h-64 overflow-y-auto",
            )}
            aria-label="Department employees"
          >
            {visible.map((person) => {
              const active = canAssign(person)
              const fromTeam = teamMembers.has(person.id)
              const checked =
                active && (fromTeam || selection.includes(person.id))
              return (
                <li
                  key={person.id}
                  className={cn(
                    "flex min-w-0 items-center gap-3 rounded-lg border border-[color:var(--portal-border,#e1e6ee)] p-2.5 transition-colors",
                    !active
                      ? "bg-[var(--portal-elevated,#f5f7fa)] opacity-65"
                      : checked
                        ? "border-[color:var(--portal-border,#9bb0db)] bg-[var(--portal-selected,#edf2fb)]"
                        : "bg-[var(--portal-elevated,#f8fafd)] hover:border-[color:var(--portal-border,#a7b9df)]",
                  )}
                >
                  <Checkbox
                    name="employeeIds"
                    value={person.id}
                    aria-label={person.fullName}
                    disabled={!active || fromTeam}
                    checked={checked}
                    onChange={(event) => {
                      setSelection((current) =>
                        event.target.checked
                          ? [...current, person.id]
                          : current.filter((id) => id !== person.id),
                      )
                      setActionError("")
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <MemberIdentity
                      member={{
                        fullName: person.fullName,
                        email: null,
                        user: null,
                      }}
                      secondaryText={
                        [
                          person.position?.trim() || null,
                          fromTeam ? "Included through a team" : null,
                          person.status !== "ACTIVE"
                            ? humanizeEnum(person.status, {
                                capitalize: false,
                              })
                            : person.eligible === false
                              ? "no longer available"
                              : null,
                          workloadText(person),
                        ]
                          .filter(Boolean)
                          .join(" · ") || null
                      }
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </fieldset>
        {!visible.length && (
          <EmptyState
            size="sm"
            icon={Users}
            className="py-7"
            description={
              staff.length
                ? "No staff match your search."
                : "No employees are assigned to this department."
            }
          />
        )}
        {!!unavailable.length && (
          <Alert variant="text" className="mt-3">
            Unavailable staff:{" "}
            {unavailable.map((person) => person.fullName).join(", ")}. Update
            staffing to continue.
          </Alert>
        )}
        <p
          className={cn(
            "mt-4 mb-0 rounded-lg px-3 py-2.5 text-xs leading-5",
            approved
              ? "bg-[var(--portal-success-surface,#ecfdf3)] text-[color:var(--portal-success,#19703a)]"
              : "bg-[var(--portal-selected,#edf2fb)] text-[color:var(--portal-secondary-text,#52627a)]",
          )}
          role="status"
        >
          {approved
            ? activation
              ? "Staffing approved. Activate the project to open its workspace."
              : "These employees are currently assigned to the project."
            : activation
              ? "Approve your team before activating. Staffing approval does not activate the project."
              : "Saving updates project access for the selected employees."}
        </p>
        {!mutable && (
          <Alert variant="text" className="mt-3">
            Staffing is unavailable at the current booking stage.
          </Alert>
        )}
        {actionError && (
          <Alert className="mt-3">{controls.error || actionError}</Alert>
        )}
      </div>
      {sheet ? (
        <WorkflowDraftFooter sticky fullBleed>
          <Button
            type="button"
            variant="outline"
            disabled={controls.busy}
            onClick={close}
            className={draftSecondaryButton}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              controls.busy ||
              !mutable ||
              !selected.length ||
              selectionInvalid ||
              (!activation && approved)
            }
            variant="brand"
            className={draftPrimaryButton}
          >
            {controls.busy
              ? activation && approved
                ? "Activating…"
                : "Saving…"
              : activation
                ? approved
                  ? "Activate project"
                  : "Approve staffing"
                : "Save staffing"}
          </Button>
        </WorkflowDraftFooter>
      ) : (
        <ModalFooter className="items-center bg-background">
          <Button
            type="button"
            variant="outline"
            disabled={controls.busy}
            onClick={close}
            className="h-10 text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              controls.busy ||
              !mutable ||
              !selected.length ||
              selectionInvalid ||
              (!activation && approved)
            }
            variant="brand"
            className="h-10 text-xs"
          >
            {controls.busy
              ? activation && approved
                ? "Activating…"
                : "Saving…"
              : activation
                ? approved
                  ? "Activate project"
                  : "Approve staffing"
                : "Save staffing"}
          </Button>
        </ModalFooter>
      )}
    </>
  )
  if (sheet) {
    return (
      <WorkflowDraftFrame
        title="Activate project"
        booking={workflow.request}
        description={`${workflow.request.serviceName} · ${workflow.request.department?.name || "Your department"}`}
        onClose={close}
        closeDisabled={controls.busy}
        meetingLayout
        hideScrollbar
      >
        {content}
      </WorkflowDraftFrame>
    )
  }
  return (
    <Modal
      onClose={onClose}
      busy={controls.busy}
      closeOnEscape={false}
      className="flex flex-col overflow-hidden"
      fallbackFocus={() => {
        onReturnFocus()
        return null
      }}
    >
      {content}
    </Modal>
  )
}
