import {
  Archive,
  ArchiveRestore,
  Eye,
  KeyRound,
  Pencil,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react"
import {
  RowActionLabel,
  RowActionsMenu,
  type RowActionMenuItem,
} from "@/components/ui/row-actions-menu"
import type { Employee } from "../api/employees-api"
import { canEditEmployee } from "../model/employee-access"
import type { EmployeeLoginAction } from "./employee-login-action-dialog"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"

export type LoginAction = "create" | EmployeeLoginAction
export type WorkforceAccountAction = "account-status" | "account-delete"
type EmployeeAction =
  "view" | "edit" | "access" | LoginAction | WorkforceAccountAction

const dangerItem =
  "text-[color:var(--portal-danger,#c33945)] hover:bg-[var(--portal-danger-hover,#fff0f1)] focus:bg-[var(--portal-danger-hover,#fff0f1)] focus:text-[color:var(--portal-danger,#c33945)] focus-visible:bg-[var(--portal-danger-hover,#fff0f1)] data-[disabled]:text-[color:var(--portal-muted-foreground,#9aa8bb)] data-[disabled]:opacity-60"
const positiveItem =
  "text-[color:var(--portal-success,#247044)] hover:bg-[var(--portal-success-surface,#edf8f1)] focus:bg-[var(--portal-success-surface,#edf8f1)] focus:text-[color:var(--portal-success,#247044)] focus-visible:bg-[var(--portal-success-surface,#edf8f1)]"

export function EmployeeRowActions({
  employee,
  open,
  onOpenChange,
  archiveView = false,
  disabled,
  onView,
  onEdit,
  onManageLogin,
  onAdminAccess,
  onAccountAction,
}: {
  employee: Employee
  open: boolean
  onOpenChange: (open: boolean) => void
  archiveView?: boolean
  disabled: boolean
  onView: () => void
  onEdit: () => void
  onManageLogin: (action: LoginAction) => void
  onAdminAccess?: () => void
  onAccountAction?: (action: WorkforceAccountAction) => void
}) {
  const actor = usePortalAccount()
  const canManage =
    hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
    canUseAdminPage(actor, "employees", "edit")
  const canCreate = hasPermission(actor, Permissions.EMPLOYEES_CREATE)
  const canManageLogin =
    canManage &&
    employee.accountRole === "STAFF" &&
    employee.accountId !== actor.id
  const items: RowActionMenuItem<EmployeeAction>[] = []

  if (!archiveView) {
    items.push({
      action: "view",
      label: <RowActionLabel icon={Eye}>View Employee</RowActionLabel>,
    })
    if (canEditEmployee(actor, employee))
      items.push({
        action: "edit",
        label: <RowActionLabel icon={Pencil}>Edit</RowActionLabel>,
      })
    if (canCreate && !employee.hasAccount && !employee.accountDeletedAt)
      items.push({
        action: "create",
        label: (
          <RowActionLabel icon={KeyRound}>Create login account</RowActionLabel>
        ),
        separatorBefore: true,
      })
    // A record without a login has its own status; nothing else can change it.
    if (canManage && employee.accountId === null)
      items.push({
        action: employee.status === "INACTIVE" ? "reactivate" : "deactivate",
        label: (
          <RowActionLabel
            icon={employee.status === "INACTIVE" ? UserCheck : UserX}
          >
            {employee.status === "INACTIVE"
              ? "Mark as active"
              : "Mark as inactive"}
          </RowActionLabel>
        ),
      })
    if (canManageLogin && employee.hasAccount)
      items.push(
        employee.accountIsActive
          ? {
              action: "deactivate",
              label: (
                <RowActionLabel icon={UserX}>Deactivate account</RowActionLabel>
              ),
              className: dangerItem,
              separatorBefore: true,
            }
          : {
              action: "reactivate",
              label: (
                <RowActionLabel icon={UserCheck}>
                  Reactivate account
                </RowActionLabel>
              ),
              className: positiveItem,
              separatorBefore: true,
            },
      )
  }

  if (archiveView && canManageLogin && employee.accountDeletedAt)
    items.push({
      action: "restore",
      label: (
        <RowActionLabel icon={ArchiveRestore}>Restore account</RowActionLabel>
      ),
      className: positiveItem,
    })

  if (
    employee.accountRole === "STAFF" &&
    employee.accountId !== actor.id &&
    hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
    canUseAdminPage(actor, "employees", "delete")
  )
    items.push({
      action: archiveView ? "permanent" : "delete",
      label: (
        <RowActionLabel icon={archiveView ? Trash2 : Archive}>
          {archiveView ? "Delete permanently" : "Archive account"}
        </RowActionLabel>
      ),
      disabled:
        employee.accountIsActive !== false ||
        (archiveView ? !employee.accountDeletedAt : !employee.hasAccount),
      className: dangerItem,
    })

  if (
    actor.role === "SUPERADMIN" &&
    employee.accountRole === "ADMIN" &&
    employee.accountId &&
    employee.accountId !== actor.id
  ) {
    if (!archiveView && onAdminAccess)
      items.push({
        action: "access",
        label: (
          <RowActionLabel icon={ShieldCheck}>Access Control</RowActionLabel>
        ),
      })
    if (onAccountAction) {
      if (archiveView || canManage)
        items.push({
          action: "account-status",
          label: (
            <RowActionLabel
              icon={
                archiveView
                  ? ArchiveRestore
                  : employee.accountIsActive
                    ? UserX
                    : UserCheck
              }
            >
              {archiveView
                ? "Restore account"
                : employee.accountIsActive
                  ? "Deactivate account"
                  : "Reactivate account"}
            </RowActionLabel>
          ),
        })
      items.push({
        action: "account-delete",
        label: (
          <RowActionLabel icon={archiveView ? Trash2 : Archive}>
            {archiveView ? "Delete permanently" : "Archive account"}
          </RowActionLabel>
        ),
        disabled: employee.accountIsActive !== false,
        className: dangerItem,
      })
    }
  }

  if (!items.length) return null

  return (
    <RowActionsMenu
      open={open}
      onOpenChange={onOpenChange}
      triggerId={`employee-actions-${employee.id}`}
      triggerLabel={`More actions for ${employee.fullName}`}
      menuLabel={`Actions for ${employee.fullName}`}
      items={items}
      disabled={disabled}
      onAction={(action) => {
        if (action === "view") onView()
        else if (action === "edit") onEdit()
        else if (action === "access") onAdminAccess?.()
        else if (action === "account-status" || action === "account-delete")
          onAccountAction?.(action)
        else onManageLogin(action)
      }}
    />
  )
}
