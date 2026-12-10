import type { AdminPageAction } from "./admin-access-catalog.js"
import type { PageGrant } from "./admin-page.middleware.js"

const billingPages: Record<string, string> = {
  overview: "overview",
  invoices: "invoices",
  "invoice-clients": "invoices",
  requests: "invoices",
  recurring: "recurring",
  payments: "payments",
  expenses: "expenses",
  "vendor-bills": "vendor-bills",
  "expense-projects": "expenses",
  reports: "reports",
  settings: "settings",
  "payment-methods": "settings",
}

export function billingPageGrants(
  path: string,
  method: string,
): readonly PageGrant[] {
  const resource = path.split("/")[1]
  const page = Object.hasOwn(billingPages, resource)
    ? billingPages[resource]
    : undefined
  if (!page) return []
  const action: AdminPageAction =
    method === "GET"
      ? "read"
      : method === "DELETE"
        ? "delete"
        : method === "POST" && path === `/${resource}`
          ? "create"
          : "edit"
  return [[`billing-${page}`, action]]
}

const payrollRunReaders = [
  "runs",
  "approvals",
  "reconciliation",
  "disbursements",
  "payslips",
]
const payrollReaders = [
  "overview",
  "compensation",
  ...payrollRunReaders,
  "reports",
  "settings",
]
const payrollRead = (pages: string[]): PageGrant[] =>
  pages.map((page) => [`payroll-${page}`, "read"])

export function payrollPageGrants(
  path: string,
  method: string,
): readonly PageGrant[] {
  const [, resource, , operation] = path.split("/")
  const read = method === "GET"
  switch (resource) {
    case "overview":
      return [["payroll-overview", "read"]]
    case "approvals":
      return read && path === "/approvals"
        ? [["payroll-approvals", "read"]]
        : []
    case "reports":
      return [["payroll-reports", path.endsWith("/export") ? "create" : "read"]]
    case "periods":
      return read ? payrollRead(payrollReaders) : [["payroll-runs", "create"]]
    case "compensation":
      return [["payroll-compensation", read ? "read" : "edit"]]
    case "settings":
      return [["payroll-settings", read ? "read" : "edit"]]
    case "requests":
    case "payslips":
      return [["payroll-payslips", read ? "read" : "edit"]]
    case "disbursements":
      return [
        [
          "payroll-disbursements",
          read ? "read" : path === "/disbursements" ? "create" : "edit",
        ],
      ]
    case "runs":
      if (operation === "reconciliation")
        return [["payroll-reconciliation", read ? "read" : "edit"]]
      if (
        operation === "approval-history" ||
        operation === "approve" ||
        operation === "reject"
      )
        return [["payroll-approvals", read ? "read" : "edit"]]
      if (operation?.includes("payslip"))
        return [["payroll-payslips", "create"]]
      if (read) return payrollRead(payrollRunReaders)
      return [["payroll-runs", path === "/runs" ? "create" : "edit"]]
    default:
      return []
  }
}
