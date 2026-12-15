import { ChangePasswordForm } from "@/features/accounts/components/change-password-form"
import { AdminPermissionEditor } from "@/features/accounts/components/admin-permission-editor"
import {
  getAdminAccessCatalog,
  updateAccount,
} from "@/features/accounts/api/accounts-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import { FormInput } from "@/components/ui/form-input"
import { formFieldClass } from "@/components/ui/form-control-styles"
import { Form } from "@/components/ui/form"
import { DialogStepProgress } from "@/components/ui/dialog-step-progress"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { focusRing } from "@/components/layout/styles"
import {
  SidePanel,
  SidePanelAlert,
  SidePanelBody,
  SidePanelButton,
  SidePanelFieldset,
  SidePanelFooter,
  SidePanelHeader,
  useSidePanel,
} from "@/components/ui/side-panel"
import { PasswordInput } from "@/components/ui/password-input"
import { RequiredMark } from "@/components/ui/required-mark"
import { DateInput } from "@/components/ui/date-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useDepartments } from "@/features/departments/hooks/use-departments"
import {
  createEmployee,
  changeEmployeePassword,
  createEmployeeProfile,
  getEmployee,
  listTeamOptions,
  updateEmployee,
  type Employee,
  type EmployeeAccountRole,
  type EmploymentType,
} from "../api/employees-api"
import {
  employeeIdPrefix,
  toEmployeeDraft,
  validateEmployeeDraft,
  visibleEmployeeError,
  type EmployeeDraft,
  type EmployeeField,
} from "../model/validation"
import { employmentTypeOptions } from "../model/employment"
import { errorMessage } from "@/lib/error-message"
import { changedFields, rebaseDraft } from "@/lib/form-changes"
import { isStaleRecordError, staleRecordMessage } from "@/lib/stale-record"
import { useAsyncResource } from "@/lib/use-async-resource"
import { EmployeeRoleStep } from "./employee-role-step"

const fieldClass = `${formFieldClass} content-start grid-rows-[16px_36px_minmax(16px,auto)]`
const inputClass = `h-9 min-w-0 rounded-lg border-[color:var(--portal-control-border,#d6dfec)] bg-[var(--portal-control-disabled,#f1f5f8)] px-[11px] text-sm placeholder:text-[color:var(--portal-muted-foreground,#9aa8bb)] ${focusRing}`
const selectClass = `h-9 min-w-0 rounded-lg border-[color:var(--portal-control-border,#d6dfec)] bg-[var(--portal-control-disabled,#f1f5f8)] px-[11px] text-sm ${focusRing}`
/** Retry action on its own line inside a SidePanelAlert. */
const retryButtonClass = `mt-2 block cursor-pointer rounded border-0 bg-transparent p-0 font-semibold text-[color:var(--portal-selected-text,#244993)] underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`

function RequiredFieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-4 min-w-0 items-center gap-1 whitespace-nowrap leading-4">
      {children}
      <RequiredMark />
    </span>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <p
      id={id}
      className="m-0 min-h-4 text-[11px] leading-4 font-normal break-words text-[color:var(--portal-danger,#bc3649)]"
      aria-live="polite"
      aria-atomic="true"
    >
      {message}
    </p>
  )
}

const fieldIds: Record<EmployeeField, string> = {
  employeeId: "employee-id",
  fullName: "employee-full-name",
  email: "employee-email",
  contactNumber: "employee-contact-number",
  password: "employee-password",
  passwordConfirmation: "employee-password-confirmation",
  position: "employee-position",
  employmentType: "employee-employment-type",
  startDate: "employee-start-date",
  departmentId: "employee-department",
  teamId: "employee-team",
}

const employmentFields = [
  "employeeId",
  "position",
  "employmentType",
  "startDate",
  "departmentId",
  "teamId",
] as const

/** Saved together: a team only makes sense inside its department. */
const placementFields = ["departmentId", "teamId"] as const
const creationSteps = [
  { id: "role", label: "Role" },
  { id: "details", label: "Details" },
  { id: "access", label: "Access" },
] as const

export function EmployeeFormPanel({
  employee: openedEmployee,
  canCreateAdmin,
  onClose,
  onSaved,
}: {
  employee?: Employee | null
  canCreateAdmin: boolean
  onClose: () => void
  onSaved: (employee: Employee) => void
}) {
  const actor = usePortalAccount()
  // The copy being edited; replaced when a save finds a newer one.
  const [employee, setEmployee] = useState(openedEmployee)
  const isEditing = Boolean(employee)
  const needsAccount = !isEditing
  const roleFirst = needsAccount && canCreateAdmin
  const [draft, setDraft] = useState(() => toEmployeeDraft(employee))
  const [accountRole, setAccountRole] = useState<EmployeeAccountRole | "USER">(
    employee?.accountRole ?? "STAFF",
  )
  const [creationRole, setCreationRole] = useState<EmployeeAccountRole | "">("")
  const [step, setStep] = useState<"role" | "details" | "access">(
    roleFirst ? "role" : "details",
  )
  const [adminPageAccess, setAdminPageAccess] = useState<string[]>([])
  const [changingPassword, setChangingPassword] = useState(false)
  const canResetStaffPassword =
    actor.role === "ADMIN" &&
    employee?.accountRole === "STAFF" &&
    hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
    canUseAdminPage(actor, "employees", "edit")
  // Role changes remain restricted to Superadmins.
  const managedAccount =
    (canCreateAdmin || canResetStaffPassword) &&
    employee?.hasAccount &&
    employee.accountRole &&
    employee.accountId &&
    employee.accountId !== actor.id &&
    employee.email
      ? { id: employee.accountId, email: employee.email }
      : null
  // The API refuses this change, also on the Admin's own record.
  const emailLocked = !canCreateAdmin && employee?.accountRole === "ADMIN"
  const [error, setError] = useState("")
  const [touchedFields, setTouchedFields] = useState<
    Partial<Record<EmployeeField, boolean>>
  >({})
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const panel = useSidePanel(onClose)
  const accessCatalog = useAsyncResource(getAdminAccessCatalog, [], {
    enabled: roleFirst && step === "access",
    fallbackError: "Couldn't load page permissions.",
  })
  const accessUnavailable =
    accessCatalog.loading || Boolean(accessCatalog.error) || !accessCatalog.data

  useEffect(() => {
    if (!roleFirst) return
    const form = formRef.current
    if (!form) return
    if (step === "details") {
      const target =
        form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        form.querySelector<HTMLElement>("#employee-id")
      target?.focus()
    } else {
      const target =
        step === "role"
          ? (form.querySelector<HTMLInputElement>(
              'input[name="employee-create-role"]:checked',
            ) ??
            form.querySelector<HTMLInputElement>(
              'input[name="employee-create-role"]',
            ))
          : form.querySelector<HTMLElement>("#employee-form-heading")
      target?.focus()
    }
  }, [roleFirst, step])

  const {
    departments,
    loading: loadingDepartments,
    error: departmentError,
    retry: retryDepartments,
  } = useDepartments()
  const teamList = useAsyncResource(
    (signal) => listTeamOptions(draft.departmentId, signal),
    [draft.departmentId],
    {
      enabled: Boolean(draft.departmentId),
      fallbackError: "Couldn't load department teams.",
    },
  )
  const loadingTeams = teamList.loading
  const teamError = teamList.error

  const initialDraft = toEmployeeDraft(employee)
  const changed = new Set(changedFields(draft, initialDraft))
  const placementChanged = placementFields.some((field) => changed.has(field))
  if (placementChanged) for (const field of placementFields) changed.add(field)
  const hasEmployeeRecord = employee
    ? employee.hasEmployeeRecord !== false
    : false
  const roleChanged = Boolean(
    canCreateAdmin && managedAccount && accountRole !== employee?.accountRole,
  )
  const editingAccountOnly =
    managedAccount &&
    !hasEmployeeRecord &&
    (employee?.accountRole === "ADMIN" || roleChanged) &&
    employmentFields.every((field) => !changed.has(field))
  // Until the lists load, the stored department and team stay selectable, so
  // a slow or failed list never blocks a save that leaves the placement alone.
  const departmentOptions =
    employee?.department &&
    !departments.some(({ id }) => id === employee.departmentId)
      ? [employee.department, ...departments]
      : departments
  const teams =
    !draft.departmentId || loadingTeams || teamError
      ? employee?.team && draft.departmentId === initialDraft.departmentId
        ? [employee.team]
        : []
      : (teamList.data ?? [])
  const placementUnavailable =
    !editingAccountOnly &&
    (!hasEmployeeRecord || placementChanged) &&
    Boolean(
      loadingDepartments ||
      departmentError ||
      (draft.departmentId && (loadingTeams || teamError)),
    )
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  const errors = validateEmployeeDraft(
    draft,
    needsAccount,
    needsAccount ? today : undefined,
  )
  // Only changed values are saved, so stored ones from before a rule stay valid.
  if (hasEmployeeRecord || editingAccountOnly)
    for (const field of Object.keys(errors) as EmployeeField[])
      if (!changed.has(field)) delete errors[field]
  if (editingAccountOnly) {
    for (const field of employmentFields) delete errors[field]
    if (!draft.contactNumber.trim()) delete errors.contactNumber
  }
  if (emailLocked) delete errors.email

  function change<K extends keyof EmployeeDraft>(
    key: K,
    value: EmployeeDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
    setTouchedFields((current) => ({ ...current, [key]: true }))
    setError("")
  }

  function blur(field: EmployeeField) {
    setTouchedFields((current) => ({ ...current, [field]: true }))
  }

  function fieldError(field: EmployeeField) {
    return visibleEmployeeError(
      field,
      submitted || touchedFields[field] ? field : null,
      errors,
    )
  }

  function validatedInputClass(field: EmployeeField) {
    return cn(
      inputClass,
      fieldError(field) &&
        "border-[color:var(--portal-danger-border,#d64557)] focus-visible:border-[color:var(--portal-danger-border,#d64557)] focus-visible:ring-0",
    )
  }

  function validatedSelectClass(field: EmployeeField) {
    return cn(
      selectClass,
      fieldError(field) &&
        "border-[color:var(--portal-danger-border,#d64557)] focus-visible:border-[color:var(--portal-danger-border,#d64557)] focus-visible:ring-0",
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!panel.open || pending) return
    if (step === "role") {
      if (creationRole) setStep("details")
      return
    }
    if (placementUnavailable) {
      if (step === "access") setStep("details")
      return
    }
    setSubmitted(true)
    const firstInvalid = (Object.keys(fieldIds) as EmployeeField[]).find(
      (field) => errors[field],
    )
    if (firstInvalid) {
      if (step === "access") setStep("details")
      else
        formRef.current
          ?.querySelector<HTMLElement>(`#${fieldIds[firstInvalid]}`)
          ?.focus()
      return
    }
    if (roleFirst && creationRole === "ADMIN") {
      if (step === "details") {
        setError("")
        setStep("access")
        return
      }
      if (accessUnavailable) return
    }
    if (isEditing && !changed.size && !roleChanged) {
      panel.close()
      return
    }
    const input = {
      employeeId: draft.employeeId.trim(),
      fullName: draft.fullName.trim(),
      email: draft.email.trim(),
      contactNumber: draft.contactNumber.trim(),
      position: draft.position.trim(),
      employmentType: draft.employmentType as EmploymentType,
      startDate: `${draft.startDate}T00:00:00.000Z`,
      departmentId: draft.departmentId,
      teamId: draft.teamId === "none" ? null : draft.teamId,
    }
    const changes: Partial<typeof input> = { ...input }
    for (const field of Object.keys(input) as (keyof typeof input)[])
      if (!changed.has(field)) delete changes[field]
    setPending(true)
    setError("")
    try {
      if (editingAccountOnly && employee) {
        await updateAccount(managedAccount.id, {
          ...changes,
          ...(roleChanged ? { role: accountRole } : {}),
        })
        panel.close(() => onSaved(employee))
        return
      }
      const role = roleChanged ? { accountRole } : {}
      const saved = !employee
        ? await createEmployee({
            ...input,
            password: draft.password,
            ...(roleFirst && creationRole === "ADMIN"
              ? { accountRole: creationRole, adminPageAccess }
              : roleFirst
                ? { accountRole: "STAFF" }
                : {}),
          })
        : !hasEmployeeRecord && employee.accountId
          ? await createEmployeeProfile(employee.accountId, {
              ...input,
              ...role,
              expectedUpdatedAt: employee.updatedAt,
            })
          : await updateEmployee(employee.id, {
              ...changes,
              ...role,
              expectedUpdatedAt: employee.updatedAt,
            })
      panel.close(() => onSaved(saved))
    } catch (reason: unknown) {
      if (employee && isStaleRecordError(reason))
        await loadLatest(employee, reason)
      else setError(errorMessage(reason, "Couldn't save this employee."))
    } finally {
      setPending(false)
    }
  }

  /** Someone else saved first: keep what was typed on top of their version. */
  async function loadLatest(opened: Employee, reason: unknown) {
    try {
      const latest = await getEmployee(opened.id)
      setDraft((current) =>
        rebaseDraft(
          current,
          toEmployeeDraft(opened),
          toEmployeeDraft(latest),
          placementFields,
        ),
      )
      if (!roleChanged) setAccountRole(latest.accountRole ?? "STAFF")
      setEmployee(latest)
      setError(staleRecordMessage)
    } catch {
      setError(errorMessage(reason, "Couldn't save this employee."))
    }
  }

  return (
    <SidePanel
      open={panel.open}
      onOpenChange={panel.onOpenChange}
      dismissible={false}
      busy={pending}
    >
      {managedAccount && changingPassword ? (
        <ChangePasswordForm
          account={managedAccount}
          onClose={() => setChangingPassword(false)}
          onChangePassword={
            canResetStaffPassword && employee
              ? (password) => changeEmployeePassword(employee.id, password)
              : undefined
          }
        />
      ) : (
        <Form
          ref={formRef}
          noValidate
          onSubmit={(event) => void submit(event)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <SidePanelHeader
            id="employee-form-heading"
            tabIndex={-1}
            title={
              employee?.hasEmployeeRecord === false
                ? "Complete employee details"
                : isEditing
                  ? "Edit Employee"
                  : "Add Employee"
            }
            description={
              roleFirst
                ? step === "access"
                  ? "Choose which pages this Admin can access."
                  : "Create and configure a new employee account."
                : draft.fullName.trim() ||
                  "Employment details, placement, and login."
            }
            closeLabel="Close employee form"
            closeDisabled={pending}
          />
          {roleFirst && (
            <DialogStepProgress
              steps={
                creationRole === "STAFF"
                  ? creationSteps.slice(0, 2)
                  : creationSteps
              }
              currentStep={creationSteps.findIndex(({ id }) => id === step)}
              label="Employee creation progress"
              layout="inline"
            />
          )}
          <SidePanelBody key={step}>
            {error && <SidePanelAlert>{error}</SidePanelAlert>}
            {step === "role" ? (
              <EmployeeRoleStep
                value={creationRole}
                onChange={(value) => {
                  setCreationRole(value)
                  if (value === "STAFF") setAdminPageAccess([])
                }}
              />
            ) : step === "access" ? (
              accessCatalog.loading ? (
                <p role="status" className="text-sm text-muted-foreground">
                  Loading page permissions…
                </p>
              ) : accessCatalog.error ? (
                <SidePanelAlert>
                  {accessCatalog.error}
                  <button
                    type="button"
                    className={retryButtonClass}
                    onClick={accessCatalog.retry}
                  >
                    Retry permissions
                  </button>
                </SidePanelAlert>
              ) : accessCatalog.data ? (
                <>
                  <AdminPermissionEditor
                    catalog={accessCatalog.data}
                    access={adminPageAccess}
                    disabled={pending}
                    onChange={(access) => {
                      setAdminPageAccess(access)
                      setError("")
                    }}
                  />
                  {adminPageAccess.length === 0 && (
                    <p className="m-0 text-xs text-muted-foreground">
                      No page permissions selected.
                    </p>
                  )}
                </>
              ) : null
            ) : (
              <>
                {departmentError && (
                  <SidePanelAlert>
                    {departmentError}
                    <button
                      type="button"
                      className={retryButtonClass}
                      disabled={loadingDepartments || pending}
                      onClick={retryDepartments}
                    >
                      Retry departments
                    </button>
                  </SidePanelAlert>
                )}
                {teamError && draft.departmentId && (
                  <SidePanelAlert>
                    {teamError}
                    <button
                      type="button"
                      className={retryButtonClass}
                      disabled={loadingTeams || pending}
                      onClick={teamList.retry}
                    >
                      Retry teams
                    </button>
                  </SidePanelAlert>
                )}
                <SidePanelFieldset
                  title="Basic information"
                  className="grid-cols-2"
                  description="Identity and contact details."
                >
                  <label className={fieldClass}>
                    <RequiredFieldLabel>Employee ID</RequiredFieldLabel>
                    <div className="flex min-w-0">
                      <span className="flex h-9 items-center rounded-l-lg border border-r-0 border-[color:var(--portal-control-border,#d6dfec)] bg-[var(--portal-elevated,#eef1f8)] px-3 text-sm text-[color:var(--portal-secondary-text,#52627a)]">
                        {changed.has("employeeId")
                          ? "EXP-"
                          : employeeIdPrefix(employee)}
                      </span>{" "}
                      <FormInput
                        id="employee-id"
                        className="rounded-l-none"
                        value={draft.employeeId.replace(/^EXP-/, "")}
                        maxLength={36}
                        autoComplete="off"
                        placeholder="1042"
                        disabled={pending}
                        onChange={(event) =>
                          change(
                            "employeeId",
                            `EXP-${event.target.value.replace(/[^A-Za-z0-9_-]/g, "")}`,
                          )
                        }
                        onBlur={() => blur("employeeId")}
                        aria-invalid={Boolean(fieldError("employeeId"))}
                        aria-describedby={
                          fieldError("employeeId")
                            ? "employee-id-error"
                            : undefined
                        }
                        required
                      />
                    </div>
                    <FieldError
                      id="employee-id-error"
                      message={fieldError("employeeId")}
                    />
                  </label>
                  <label className={fieldClass}>
                    <RequiredFieldLabel>Full Name</RequiredFieldLabel>
                    <FormInput
                      id="employee-full-name"
                      className={validatedInputClass("fullName")}
                      value={draft.fullName}
                      minLength={2}
                      maxLength={100}
                      autoComplete="name"
                      placeholder="Employee Name"
                      disabled={pending}
                      onChange={(event) =>
                        change("fullName", event.target.value)
                      }
                      onBlur={() => blur("fullName")}
                      aria-invalid={Boolean(fieldError("fullName"))}
                      aria-describedby={
                        fieldError("fullName")
                          ? "employee-full-name-error"
                          : undefined
                      }
                      required
                    />
                    <FieldError
                      id="employee-full-name-error"
                      message={fieldError("fullName")}
                    />
                  </label>
                  <label className={fieldClass}>
                    <RequiredFieldLabel>Email</RequiredFieldLabel>
                    <FormInput
                      type="email"
                      id="employee-email"
                      className={validatedInputClass("email")}
                      value={draft.email}
                      maxLength={254}
                      autoComplete="email"
                      placeholder="name@example.com"
                      disabled={pending}
                      readOnly={emailLocked}
                      onChange={(event) => change("email", event.target.value)}
                      onBlur={() => blur("email")}
                      aria-invalid={Boolean(fieldError("email"))}
                      aria-describedby={
                        emailLocked
                          ? "employee-email-hint"
                          : fieldError("email")
                            ? "employee-email-error"
                            : undefined
                      }
                      required
                    />
                    {emailLocked ? (
                      <p
                        id="employee-email-hint"
                        className="m-0 min-h-4 text-[11px] leading-4 font-normal text-[color:var(--portal-muted-foreground,#738096)]"
                      >
                        Only a Superadmin can change an Admin&apos;s email.
                      </p>
                    ) : (
                      <FieldError
                        id="employee-email-error"
                        message={fieldError("email")}
                      />
                    )}
                  </label>
                  <label className={fieldClass}>
                    <RequiredFieldLabel>Contact Number</RequiredFieldLabel>
                    <FormInput
                      type="tel"
                      id="employee-contact-number"
                      value={draft.contactNumber}
                      inputMode="numeric"
                      maxLength={11}
                      autoComplete="tel"
                      placeholder="09123456789"
                      disabled={pending}
                      onChange={(event) =>
                        change(
                          "contactNumber",
                          event.target.value.replace(/\D/g, ""),
                        )
                      }
                      onBlur={() => blur("contactNumber")}
                      aria-invalid={Boolean(fieldError("contactNumber"))}
                      aria-describedby={
                        fieldError("contactNumber")
                          ? "employee-contact-number-error"
                          : undefined
                      }
                      required
                    />
                    <FieldError
                      id="employee-contact-number-error"
                      message={fieldError("contactNumber")}
                    />
                  </label>
                </SidePanelFieldset>
                {managedAccount && (
                  <SidePanelFieldset
                    title="Account Credentials"
                    description="Access level and password."
                    className="grid-cols-2"
                  >
                    <label className={fieldClass}>
                      Account role
                      <Select
                        value={accountRole}
                        onValueChange={(value: EmployeeAccountRole | "USER") =>
                          setAccountRole(value)
                        }
                        disabled={pending || !canCreateAdmin}
                      >
                        <SelectTrigger
                          aria-label="Account role"
                          className={selectClass}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADMIN">Admin</SelectItem>
                          <SelectItem value="STAFF">Staff</SelectItem>
                          <SelectItem value="USER">Client</SelectItem>
                        </SelectContent>
                      </Select>
                    </label>
                    <div className={fieldClass}>
                      <span>Password</span>
                      <SidePanelButton
                        variant="secondary"
                        type="button"
                        disabled={pending}
                        onClick={() => setChangingPassword(true)}
                      >
                        Change password
                      </SidePanelButton>
                    </div>
                  </SidePanelFieldset>
                )}
                {needsAccount && (
                  <SidePanelFieldset
                    title="Account Credentials"
                    description={
                      roleFirst
                        ? "Set the password for this employee's login."
                        : "Saving creates an active Staff account for this employee."
                    }
                  >
                    <label className={fieldClass}>
                      <RequiredFieldLabel>Password</RequiredFieldLabel>
                      <PasswordInput
                        id="employee-password"
                        toggleLabel="password"
                        value={draft.password}
                        autoComplete="new-password"
                        placeholder="At least 12 characters"
                        disabled={pending}
                        onChange={(event) =>
                          change("password", event.target.value)
                        }
                        onBlur={() => blur("password")}
                        aria-invalid={Boolean(fieldError("password"))}
                        aria-describedby={
                          fieldError("password")
                            ? "employee-password-error"
                            : undefined
                        }
                        required
                      />
                      <FieldError
                        id="employee-password-error"
                        message={fieldError("password")}
                      />
                    </label>
                    <label className={fieldClass}>
                      <RequiredFieldLabel>Confirm password</RequiredFieldLabel>
                      <PasswordInput
                        id="employee-password-confirmation"
                        toggleLabel="confirm password"
                        value={draft.passwordConfirmation}
                        autoComplete="new-password"
                        placeholder="Enter the password again"
                        disabled={pending}
                        onChange={(event) =>
                          change("passwordConfirmation", event.target.value)
                        }
                        onBlur={() => blur("passwordConfirmation")}
                        aria-invalid={Boolean(
                          fieldError("passwordConfirmation"),
                        )}
                        aria-describedby={
                          fieldError("passwordConfirmation")
                            ? "employee-password-confirmation-error"
                            : undefined
                        }
                        required
                      />
                      <FieldError
                        id="employee-password-confirmation-error"
                        message={fieldError("passwordConfirmation")}
                      />
                    </label>
                  </SidePanelFieldset>
                )}
                <SidePanelFieldset
                  title="Employment"
                  className="grid-cols-2"
                  description="Role, contract type, and start date."
                >
                  <label className={cn(fieldClass, "col-span-2")}>
                    <RequiredFieldLabel>Position</RequiredFieldLabel>
                    <FormInput
                      id="employee-position"
                      className={validatedInputClass("position")}
                      value={draft.position}
                      minLength={2}
                      maxLength={100}
                      placeholder="Job Title"
                      disabled={pending}
                      onChange={(event) =>
                        change("position", event.target.value)
                      }
                      onBlur={() => blur("position")}
                      aria-invalid={Boolean(fieldError("position"))}
                      aria-describedby={
                        fieldError("position")
                          ? "employee-position-error"
                          : undefined
                      }
                      required
                    />
                    <FieldError
                      id="employee-position-error"
                      message={fieldError("position")}
                    />
                  </label>
                  <div className={fieldClass}>
                    <RequiredFieldLabel>Employment Type</RequiredFieldLabel>
                    <Select
                      value={draft.employmentType}
                      onValueChange={(value) =>
                        change("employmentType", value as EmploymentType)
                      }
                      disabled={pending}
                    >
                      <SelectTrigger
                        id="employee-employment-type"
                        className={validatedSelectClass("employmentType")}
                        aria-label="Employment type"
                        aria-required="true"
                        aria-invalid={Boolean(fieldError("employmentType"))}
                        aria-describedby={
                          fieldError("employmentType")
                            ? "employee-employment-type-error"
                            : undefined
                        }
                        onBlur={() => blur("employmentType")}
                      >
                        <SelectValue placeholder="Select employment type" />
                      </SelectTrigger>
                      <SelectContent>
                        {employmentTypeOptions.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError
                      id="employee-employment-type-error"
                      message={fieldError("employmentType")}
                    />
                  </div>
                  <label className={fieldClass}>
                    <RequiredFieldLabel>Start Date</RequiredFieldLabel>
                    <DateInput
                      type="date"
                      id="employee-start-date"
                      className={validatedInputClass("startDate")}
                      value={draft.startDate}
                      min={needsAccount ? today : undefined}
                      disabled={pending}
                      onChange={(event) =>
                        change("startDate", event.target.value)
                      }
                      onBlur={() => blur("startDate")}
                      aria-invalid={Boolean(fieldError("startDate"))}
                      aria-describedby={
                        fieldError("startDate")
                          ? "employee-start-date-error"
                          : undefined
                      }
                      required
                    />
                    <FieldError
                      id="employee-start-date-error"
                      message={fieldError("startDate")}
                    />
                  </label>
                </SidePanelFieldset>
                <SidePanelFieldset
                  title="Placement"
                  className="grid-cols-2"
                  description="Where this employee sits in the organization."
                >
                  <div className={fieldClass}>
                    <RequiredFieldLabel>Department</RequiredFieldLabel>
                    <Select
                      value={draft.departmentId}
                      onValueChange={(value) => {
                        const nextDepartmentId = value
                        change("departmentId", nextDepartmentId)
                        change("teamId", "")
                        setError("")
                      }}
                      disabled={pending || loadingDepartments}
                    >
                      <SelectTrigger
                        id="employee-department"
                        className={validatedSelectClass("departmentId")}
                        aria-label="Department"
                        aria-required="true"
                        aria-invalid={Boolean(fieldError("departmentId"))}
                        aria-describedby={
                          fieldError("departmentId")
                            ? "employee-department-error"
                            : undefined
                        }
                        onBlur={() => blur("departmentId")}
                      >
                        <SelectValue
                          placeholder={
                            loadingDepartments
                              ? "Loading departments…"
                              : "Select a department"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {departmentOptions.map((department) => (
                          <SelectItem key={department.id} value={department.id}>
                            {department.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError
                      id="employee-department-error"
                      message={fieldError("departmentId")}
                    />
                  </div>
                  <div className={fieldClass}>
                    <RequiredFieldLabel>Team</RequiredFieldLabel>
                    <Select
                      value={draft.teamId}
                      onValueChange={(value) => change("teamId", value)}
                      disabled={
                        pending ||
                        !draft.departmentId ||
                        loadingTeams ||
                        Boolean(teamError)
                      }
                    >
                      <SelectTrigger
                        id="employee-team"
                        className={validatedSelectClass("teamId")}
                        aria-label="Team"
                        aria-required="true"
                        aria-invalid={Boolean(fieldError("teamId"))}
                        aria-describedby={
                          fieldError("teamId")
                            ? "employee-team-error"
                            : undefined
                        }
                        onBlur={() => blur("teamId")}
                      >
                        <SelectValue
                          placeholder={
                            !draft.departmentId
                              ? "Choose a department first"
                              : loadingTeams
                                ? "Loading teams…"
                                : "Select a team"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Team</SelectItem>
                        {teams.map((team) => (
                          <SelectItem key={team.id} value={team.id}>
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError
                      id="employee-team-error"
                      message={fieldError("teamId")}
                    />
                  </div>
                </SidePanelFieldset>
              </>
            )}
          </SidePanelBody>
          <SidePanelFooter
            className={cn(
              "bg-[var(--portal-control-disabled,#f1f5f8)]",
              roleFirst && "justify-between",
            )}
          >
            <SidePanelButton
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                if (!roleFirst || step === "role") {
                  panel.close()
                  return
                }
                setError("")
                setStep(step === "access" ? "details" : "role")
              }}
            >
              {roleFirst && step !== "role" ? "Back" : "Cancel"}
            </SidePanelButton>
            <SidePanelButton
              type="submit"
              disabled={
                pending ||
                (step === "role" && !creationRole) ||
                (step === "details" && placementUnavailable) ||
                (step === "access" && accessUnavailable)
              }
            >
              {pending
                ? "Saving…"
                : isEditing
                  ? "Save Employee"
                  : !roleFirst
                    ? "Add Employee"
                    : step === "role"
                      ? "Continue"
                      : step === "access"
                        ? "Create Admin"
                        : creationRole === "ADMIN"
                          ? "Configure Access"
                          : "Create Staff"}
            </SidePanelButton>
          </SidePanelFooter>
        </Form>
      )}
    </SidePanel>
  )
}
