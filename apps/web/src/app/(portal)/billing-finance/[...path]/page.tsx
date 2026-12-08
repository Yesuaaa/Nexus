import { notFound, redirect } from "next/navigation"
import { BillingPage } from "@/features/billing/pages/billing-page"

const pages: Record<string, [string, string]> = {
  overview: [
    "Overview",
    "Monitor invoicing, collections, outstanding balances, and financial activity.",
  ],
  "management/invoices": [
    "Invoices",
    "Review invoices and their outstanding balances.",
  ],
  "management/payments": [
    "Payments",
    "Review collections and their allocation to invoices.",
  ],
  "management/vendor-bills": [
    "Vendor Bills",
    "Manage supplier obligations and record verified payments.",
  ],
  "management/recurring-billing": [
    "Recurring Billing",
    "Manage schedules that generate monthly invoice drafts.",
  ],
  expenses: [
    "Expenses",
    "Track operational expenses and related financial records.",
  ],
  "reports/expenses/overview": [
    "Expense Overview",
    "Review operational expense activity, spending trends, and category breakdowns.",
  ],
  "reports/expenses/records": [
    "Expense Records",
    "Track operational expenses and manage related financial records.",
  ],
  "reports/revenue": [
    "Revenue Overview",
    "Review revenue from invoiced services.",
  ],
  "reports/revenue/records": [
    "Revenue Records",
    "Review issued invoices and their collected and outstanding amounts.",
  ],
  "reports/revenue/project-financial-performance": [
    "Project Financial Performance",
    "Monitor project-attributed revenue, recorded expenses, and financial attribution coverage.",
  ],
  "reports/collections/records": [
    "Collections Records",
    "Search and export collected payments.",
  ],
  "reports/collections": [
    "Collections",
    "Review payments collected for invoiced services.",
  ],
  "reports/receivables/records": [
    "Receivables Records",
    "Review outstanding invoices by contractual due date.",
  ],
  "reports/receivables": [
    "Receivables",
    "Review outstanding invoice balances.",
  ],
  "reports/cash-planning": [
    "Cash Planning",
    "Monitor expected collections, upcoming financial obligations, and projected cash movement.",
  ],
  "reports/payroll/records": [
    "Payroll Records",
    "Review approved payroll runs, scheduling, and settlement records.",
  ],
  "reports/payroll": [
    "Payroll Report",
    "Monitor approved payroll obligations and staff disbursements.",
  ],
  settings: [
    "Billing Settings",
    "Manage billing defaults, payment methods, and invoice numbering.",
  ],
}
const splitReportTitles: Record<string, string> = {
  "reports/revenue": "Revenue",
  "reports/collections": "Collections",
  "reports/receivables": "Receivables",
  "reports/payroll": "Payroll Report",
}
const defaults: Record<string, string> = {
  management: "management/invoices",
  reports: "reports/revenue",
  "settings/billing-configuration": "settings#billing-defaults",
  "settings/payment-methods": "settings#payment-methods",
  "settings/invoice-numbering": "settings#invoice-numbering",
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const path = (await params).path.join("/")
  if (path === "reports/expense-summary") {
    const current = await searchParams
    const query = new URLSearchParams({ view: "summary" })
    for (const key of [
      "period",
      "from",
      "to",
      "search",
      "category",
      "projectId",
      "sortBy",
      "sortOrder",
    ]) {
      const value = current[key]
      if (typeof value === "string") query.set(key, value)
    }
    redirect(`/billing-finance/expenses?${query}`)
  }
  if (defaults[path]) redirect(`/billing-finance/${defaults[path]}`)
  const page = pages[path]
  if (!page) notFound()
  const reportTitle = splitReportTitles[path.replace(/\/records$/, "")]
  return (
    <BillingPage
      title={page[0]}
      description={page[1]}
      invoices={path === "management/invoices"}
      report={
        reportTitle
          ? {
              title: reportTitle,
              view: path.endsWith("/records") ? "records" : "overview",
            }
          : undefined
      }
    />
  )
}
