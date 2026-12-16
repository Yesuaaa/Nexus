"use client"

import { Archive, UsersRound } from "lucide-react"
import { useState } from "react"
import type { TableRecordChange } from "@/components/ui/table-motion"
import dynamic from "next/dynamic"
import { SidePanelLoading } from "@/components/ui/panel-loading"
import { PlusIcon } from "@/components/layout/icons"
import { PageHeader, PageHeaderButton } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import {
  ClearFiltersButton,
  FilterSelect,
  filterBarClass,
} from "@/components/ui/filter-select"
import { TablePaginationFooter } from "@/components/ui/table-pagination-footer"
import { SearchEmptyState } from "@/components/ui/search-empty-state"
import { SearchField } from "@/components/ui/search-field"
import { cn } from "@/lib/utils"
import { useDepartments } from "@/features/departments/hooks/use-departments"
import { sileo } from "@/lib/toast"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import {
  canUseAdminPage,
  hasPermission,
  Permissions,
} from "@/features/auth/model/permissions"
import { AdminAccessPanel } from "@/features/accounts/components/admin-access-panel"
import { getManagedAccount } from "@/features/accounts/api/accounts-api"
import type { Account } from "@/features/auth/model/types"
import { errorMessage } from "@/lib/error-message"
import { WorkforceAccountDialog } from "../components/workforce-account-dialog"
import type { WorkforceAccountAction } from "../components/employee-row-actions"
import {
  EmployeeLoginActionDialog,
  type EmployeeLoginAction,
} from "../components/employee-login-action-dialog"
import { EmployeeTable } from "../components/employee-table"
import { EmployeeStatusDialog } from "../components/employee-status-dialog"
import type {
  Employee,
  EmploymentStatus,
  EmploymentType,
} from "../api/employees-api"
import { useEmployeeTable } from "../hooks/use-employee-table"
import { canEditEmployee } from "../model/employee-access"
import {
  employmentStatusOptions,
  employmentTypeOptions,
} from "../model/employment"

const ManageMembersDrawer = dynamic(
  () =>
    import("@/features/departments/components/manage-members-drawer").then(
      (module) => module.ManageMembersDrawer,
    ),
  { loading: () => <SidePanelLoading /> },
)
const EmployeeDetailsDrawer = dynamic(
  () =>
    import("../components/employee-details-drawer").then(
      (module) => module.EmployeeDetailsDrawer,
    ),
  { loading: () => <SidePanelLoading /> },
)
const EmployeeLoginPanel = dynamic(
  () =>
    import("../components/employee-login-panel").then(
      (module) => module.EmployeeLoginPanel,
    ),
  { loading: () => <SidePanelLoading /> },
)
const EmployeeFormPanel = dynamic(
  () =>
    import("../components/employee-form-panel").then(
      (module) => module.EmployeeFormPanel,
    ),
  { loading: () => <SidePanelLoading /> },
)
const employmentTypes: { value: EmploymentType | ""; label: string }[] = [
  { value: "", label: "All Types" },
  ...employmentTypeOptions,
]
const statuses: { value: EmploymentStatus | ""; label: string }[] = [
  { value: "", label: "All Statuses" },
  ...employmentStatusOptions,
]

export function EmployeeManagementPage() {
  const actor = usePortalAccount()
  const canManage =
    hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
    canUseAdminPage(actor, "employees", "edit")
  const canDelete =
    hasPermission(actor, Permissions.EMPLOYEES_MANAGE) &&
    canUseAdminPage(actor, "employees", "delete")
  const isSuperadmin = actor.role === "SUPERADMIN"
  const canCreate = hasPermission(actor, Permissions.EMPLOYEES_CREATE)
  const canManageDepartment = hasPermission(
    actor,
    Permissions.DEPARTMENTS_MANAGE,
  )
  const [archiveView, setArchiveView] = useState(false)
  const [recordChange, setRecordChange] = useState<
    TableRecordChange & { before?: Employee }
  >()
  const [search, setSearch] = useState("")
  const query = search.trim()
  const [departmentId, setDepartmentId] = useState("")
  const [employmentType, setEmploymentType] = useState<EmploymentType | "">("")
  const [status, setStatus] = useState<EmploymentStatus | "">("")
  const [formState, setFormState] = useState<{
    employee: Employee | null
  } | null>(null)
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string | null>(null)
  const [membersDepartmentId, setMembersDepartmentId] = useState<string | null>(
    null,
  )
  const [returnEmployeeId, setReturnEmployeeId] = useState<string | null>(null)
  const [createLoginTarget, setCreateLoginTarget] = useState<Employee | null>(
    null,
  )
  const [loginAction, setLoginAction] =
    useState<EmployeeLoginAction>("deactivate")
  const [loginTarget, setLoginTarget] = useState<Employee | null>(null)
  const [loginActionPending, setLoginActionPending] = useState(false)
  const [accessTarget, setAccessTarget] = useState<Employee | null>(null)
  const [accountTarget, setAccountTarget] = useState<{
    account: Account
    action: WorkforceAccountAction
  } | null>(null)

  const {
    table: list,
    sort,
    error,
    retry,
  } = useEmployeeTable({
    search: query,
    departmentId,
    employmentType,
    status,
    archiveView,
  })
  const { setPage } = list
  const searchSkeleton = list.loading

  const departmentList = useDepartments()
  const departmentOptions = [
    { value: "", label: "All Departments" },
    ...departmentList.departments.map((department) => ({
      value: department.id,
      label: department.name,
    })),
  ]

  function updateFilters(update: () => void) {
    update()
    setPage(1)
  }

  function switchView(nextArchiveView: boolean) {
    if (nextArchiveView === archiveView) return
    setArchiveView(nextArchiveView)
    setPage(1)
    setSearch("")
    setDepartmentId("")
    setEmploymentType("")
    setStatus("")
  }

  function clearFilters() {
    updateFilters(() => {
      setSearch("")
      setDepartmentId("")
      setEmploymentType("")
      setStatus("")
    })
  }

  const hasFilters = Boolean(query || departmentId || employmentType || status)
  const shownRows = list.visible.length
  const paginationFooter = list.footer

  return (
    <main
      className={cn(contentClass, "p-[clamp(16px,2.1vw,32px)]")}
      aria-label="Employee management"
    >
      <PageHeader
        headingId="employee-directory-heading"
        title="Employee Management"
        description="Manage Admin and Staff accounts, employment details, and team placement."
        actions={
          canCreate && (
            <PageHeaderButton
              type="button"
              onClick={() => setFormState({ employee: null })}
            >
              <PlusIcon width="14" height="14" /> Create Employee
            </PageHeaderButton>
          )
        }
      />

      <section
        className="mt-[18px] min-w-0 max-[767px]:mt-[14px]"
        aria-label="Employee directory"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:pb-3">
          <ManagementViewToggle
            active={archiveView}
            ariaLabel="Employee view"
            views={[
              { value: false, label: "Employees", icon: UsersRound },
              { value: true, label: "Archive", icon: Archive },
            ]}
            disabled={loginActionPending}
            className="order-last max-[560px]:order-first max-[560px]:w-full"
            onChange={switchView}
          />
          <div className={`${filterBarClass} min-w-0 max-[560px]:w-full`}>
            <SearchField
              label="Search employees"
              placeholder="Search name, ID, email…"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
            <FilterSelect
              label="Filter by department"
              value={departmentId}
              options={departmentOptions}
              triggerClassName="w-[170px]"
              disabled={departmentList.loading || Boolean(departmentList.error)}
              onChange={(value) => updateFilters(() => setDepartmentId(value))}
            />
            <FilterSelect
              label="Filter by employment type"
              value={employmentType}
              options={employmentTypes}
              triggerClassName="w-[140px]"
              onChange={(value) =>
                updateFilters(() => setEmploymentType(value))
              }
            />
            <FilterSelect
              label="Filter by employee status"
              value={status}
              options={statuses}
              triggerClassName="w-[135px]"
              onChange={(value) => updateFilters(() => setStatus(value))}
            />
            {hasFilters && <ClearFiltersButton onClear={clearFilters} />}
          </div>
        </div>
        <EmployeeTable
          recordChange={recordChange}
          archiveView={archiveView}
          employees={list.visible}
          viewKey={searchSkeleton ? "" : list.viewKey}
          sortKey={sort.sortKey}
          sortDirection={sort.direction}
          onSort={sort.toggle}
          quickKey={query}
          onRowsSettled={list.onRowsSettled}
          loading={list.loading}
          error={error || departmentList.error}
          emptyMessage={
            query ? (
              <SearchEmptyState query={query} />
            ) : hasFilters ? (
              "No employees match these filters. Try clearing a filter or search term."
            ) : archiveView ? (
              "No archived accounts."
            ) : (
              "No employee records yet. Add an employee to get started."
            )
          }
          onRetry={() => {
            retry()
            if (departmentList.error) departmentList.retry()
          }}
          onView={(employee) => setDrawerEmployeeId(employee.id)}
          onEdit={(employee) => {
            if (canEditEmployee(actor, employee)) setFormState({ employee })
          }}
          onManageLogin={(employee, action) => {
            if (action === "create") {
              if (canCreate) setCreateLoginTarget(employee)
              return
            }
            if (
              action === "delete" || action === "permanent"
                ? !canDelete
                : !canManage
            )
              return
            setLoginAction(action)
            setLoginTarget(employee)
          }}
          onAdminAccess={isSuperadmin ? setAccessTarget : undefined}
          onAccountAction={
            isSuperadmin
              ? (employee, action) => {
                  if (employee.accountId)
                    void getManagedAccount(employee.accountId).then(
                      ({ user }) => setAccountTarget({ account: user, action }),
                      (failure: unknown) =>
                        sileo.error({
                          title: "Couldn't load the account",
                          description: errorMessage(failure, ""),
                        }),
                    )
                }
              : undefined
          }
          onManageDepartment={
            canManageDepartment ? setMembersDepartmentId : undefined
          }
        />
        {!searchSkeleton && paginationFooter && (
          <TablePaginationFooter
            {...paginationFooter}
            label="Employee pages"
            onPageChange={(nextPage) => {
              setPage(nextPage)
            }}
          />
        )}
        {!list.loading && !error && !departmentList.error && (
          <p className="sr-only" aria-live="polite">
            {shownRows} employees shown on page {list.page}.
          </p>
        )}
      </section>

      {formState &&
        (formState.employee
          ? canEditEmployee(actor, formState.employee)
          : canCreate) && (
          <EmployeeFormPanel
            employee={formState.employee}
            canCreateAdmin={isSuperadmin}
            onClose={() => setFormState(null)}
            onSaved={(saved) => {
              setRecordChange({
                id: saved.id,
                kind: formState.employee ? "update" : "insert",
                before: formState.employee ?? undefined,
              })
              setFormState(null)
              setPage(1)
              sileo.success({
                title: formState.employee
                  ? "Employee updated"
                  : "Employee added",
                description: saved.fullName,
              })
              retry()
            }}
          />
        )}
      {drawerEmployeeId && (
        <EmployeeDetailsDrawer
          employeeId={drawerEmployeeId}
          onClose={() => setDrawerEmployeeId(null)}
          onEdit={(employee) => {
            if (!canEditEmployee(actor, employee)) return
            setDrawerEmployeeId(null)
            setFormState({ employee })
          }}
          onManageDepartment={
            canManageDepartment
              ? (id) => {
                  setReturnEmployeeId(drawerEmployeeId)
                  setDrawerEmployeeId(null)
                  setMembersDepartmentId(id)
                }
              : undefined
          }
        />
      )}
      {membersDepartmentId && (
        <ManageMembersDrawer
          departmentId={membersDepartmentId}
          canManage={canManageDepartment}
          canDelete={hasPermission(actor, Permissions.DEPARTMENTS_DELETE)}
          onClose={() => {
            setMembersDepartmentId(null)
            if (returnEmployeeId) setDrawerEmployeeId(returnEmployeeId)
            setReturnEmployeeId(null)
          }}
          onChanged={retry}
        />
      )}
      {canCreate && createLoginTarget && (
        <EmployeeLoginPanel
          employee={createLoginTarget}
          onClose={() => setCreateLoginTarget(null)}
          onSaved={() => {
            setCreateLoginTarget(null)
            retry()
            sileo.success({ title: "Login account created" })
          }}
        />
      )}
      {(loginAction === "delete" || loginAction === "permanent"
        ? canDelete
        : canManage) &&
        loginTarget &&
        (loginTarget.hasEmployeeRecord &&
        (loginAction === "deactivate" || loginAction === "reactivate") ? (
          <EmployeeStatusDialog
            key={loginAction + "-" + loginTarget.id}
            employee={loginTarget}
            action={loginAction}
            onClose={() => setLoginTarget(null)}
            onSaved={() => {
              setRecordChange({
                id: loginTarget.id,
                kind: "update",
                before: loginTarget,
              })
              setLoginTarget(null)
              retry()
              sileo.success({
                title:
                  loginTarget.accountId === null
                    ? "Employee status updated"
                    : loginAction === "deactivate"
                      ? "Account deactivated"
                      : "Account reactivated",
              })
            }}
          />
        ) : (
          <EmployeeLoginActionDialog
            key={`${loginAction}-${loginTarget.id}`}
            action={loginAction}
            employee={loginTarget}
            pending={loginActionPending}
            onPendingChange={setLoginActionPending}
            onClose={() => setLoginTarget(null)}
            onCompleted={() => {
              if (["delete", "restore", "permanent"].includes(loginAction)) {
                setRecordChange({ id: loginTarget.id, kind: "remove" })
              }
              setLoginTarget(null)
              retry()
            }}
          />
        ))}
      {accessTarget?.accountId && (
        <AdminAccessPanel
          key={accessTarget.accountId}
          account={{
            id: accessTarget.accountId,
            fullName: accessTarget.fullName,
            email: accessTarget.email ?? "",
          }}
          onClose={() => setAccessTarget(null)}
        />
      )}
      {accountTarget && (
        <WorkforceAccountDialog
          key={accountTarget.account.id}
          account={accountTarget.account}
          action={accountTarget.action}
          onClose={() => setAccountTarget(null)}
          onSaved={retry}
        />
      )}
    </main>
  )
}
