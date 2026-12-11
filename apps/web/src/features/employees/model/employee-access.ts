import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import type { Account } from "@/features/auth/model/types"
import type { Employee } from "../api/employees-api"

/**
 * Whether the API will accept this person's save from the employee form.
 * Completing the HR details of an account without a record creates that
 * record, so it needs Create instead of Edit.
 */
export function canEditEmployee(
  actor: Account,
  employee: Pick<Employee, "hasEmployeeRecord">,
): boolean {
  return employee.hasEmployeeRecord === false
    ? hasPermission(actor, Permissions.EMPLOYEES_CREATE) &&
        canUseAdminPage(actor, "employees", "create")
    : hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
        canUseAdminPage(actor, "employees", "edit")
}
