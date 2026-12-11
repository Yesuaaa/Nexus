"use client"

import { useEffect, useMemo } from "react"
import { useLocalTable, useTableSort } from "@/components/ui/use-local-table"
import { useAsyncResource } from "@/lib/use-async-resource"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import {
  listEmployees,
  type Employee,
  type EmploymentStatus,
  type EmploymentType,
} from "../api/employees-api"
import {
  employmentStatusLabels,
  employmentTypeLabels,
  getEmployeeStatus,
} from "../model/employment"

export type EmployeeSortKey = "name" | "type" | "startDate" | "status"

const manilaDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" })

async function loadDirectory(archived: boolean, signal: AbortSignal) {
  // The table filters and sorts locally, so it needs every row: ask for the
  // largest page the API allows.
  const pageSize = 100
  const first = await listEmployees({ archived, page: 1, pageSize, signal })
  const employees = [...first.employees]
  const totalPages = Math.ceil(first.total / first.pageSize)
  for (let page = 2; page <= totalPages; page += 1) {
    signal.throwIfAborted()
    const result = await listEmployees({ archived, page, pageSize, signal })
    employees.push(...result.employees)
  }
  return [
    ...new Map(employees.map((employee) => [employee.id, employee])).values(),
  ]
}

export function useEmployeeTable({
  search,
  departmentId,
  employmentType,
  status,
  archiveView,
}: {
  search: string
  departmentId: string
  employmentType: EmploymentType | ""
  status: EmploymentStatus | ""
  archiveView: boolean
}) {
  const directory = useAsyncResource(
    (signal) => loadDirectory(archiveView, signal),
    [archiveView],
    { fallbackError: "Couldn't load employees." },
  )
  const { retry } = directory
  useEffect(() => {
    if (archiveView) return
    let date = manilaDate.format()
    return watchVisibleRefresh(
      () => {
        const currentDate = manilaDate.format()
        if (currentDate === date) return
        date = currentDate
        retry()
      },
      { intervalMs: 60_000 },
    )
  }, [archiveView, retry])
  const sort = useTableSort<EmployeeSortKey>("name", "asc")
  const { sortKey, direction } = sort
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = (directory.data ?? []).filter(
      (employee) =>
        Boolean(employee.accountDeletedAt) === archiveView &&
        (!departmentId || employee.departmentId === departmentId) &&
        (!employmentType || employee.employmentType === employmentType) &&
        (!status || getEmployeeStatus(employee) === status) &&
        (!query ||
          [
            employee.fullName,
            employee.employeeId,
            employee.email,
            employee.contactNumber,
          ].some((value) => value?.toLowerCase().includes(query))),
    )
    const valueFor = (employee: Employee): string | null => {
      switch (sortKey) {
        case "name":
          return employee.fullName
        case "type":
          return employee.employmentType
            ? employmentTypeLabels[employee.employmentType]
            : ""
        case "status": {
          const status = getEmployeeStatus(employee)
          return status && !archiveView ? employmentStatusLabels[status] : ""
        }
        case "startDate":
          return (
            (archiveView ? employee.accountDeletedAt : employee.startDate) ??
            null
          )
      }
    }
    return filtered.sort((left, right) => {
      const leftValue = valueFor(left)
      const rightValue = valueFor(right)
      // Keep missing employment details last in either direction.
      if (!leftValue && rightValue) return 1
      if (leftValue && !rightValue) return -1
      const comparison =
        (leftValue ?? "").localeCompare(rightValue ?? "", undefined, {
          sensitivity: "base",
          numeric: true,
        }) ||
        left.fullName.localeCompare(right.fullName, undefined, {
          sensitivity: "base",
          numeric: true,
        }) ||
        left.id.localeCompare(right.id)
      return comparison * (direction === "asc" ? 1 : -1)
    })
  }, [
    directory.data,
    search,
    departmentId,
    employmentType,
    status,
    archiveView,
    sortKey,
    direction,
  ])
  const table = useLocalTable(rows, {
    view: [
      search,
      departmentId,
      employmentType,
      status,
      archiveView,
      sortKey,
      direction,
    ],
    search,
    loading: directory.loading,
  })
  return { table, sort, error: directory.error, retry: directory.retry }
}
