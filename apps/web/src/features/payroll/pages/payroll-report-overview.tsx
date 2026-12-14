"use client"

import { useState } from "react"
import { Banknote, ClipboardList } from "lucide-react"
import { PageHeader } from "@/components/layout/page-header"
import { contentClass } from "@/components/layout/styles"
import { KpiCards } from "@/components/ui/kpi-cards"
import { SidePanelError } from "@/components/ui/side-panel"
import { apiRequest } from "@/features/auth/api/auth-api"
import { usePortalAccount } from "@/features/auth/providers/account-context"
import { canAccessRoute } from "@/features/workspaces/model/route-policy"
import { useAsyncResource } from "@/lib/use-async-resource"
import { formatPayrollMoney } from "../model/money"
import { formatPayrollDate } from "../model/period-format"
import { FilterSelect } from "@/components/ui/filter-select"
import { PayrollDisbursementsOverviewContent } from "./payroll-disbursements-overview-content"
import { PayrollCompensationOverviewContent } from "./payroll-compensation-overview-content"

type Category = "compensation" | "disbursements" | "reconciliation"
type Report = {
  metrics: { label: string; value: string; money?: boolean }[]
  scope: { periods: number; from: string | null; to: string | null }
  trend?: {
    id: string
    period: string
    gross: string
    deductions: string
    net: string
  }[]
}

const titles: Record<Category, string> = {
  compensation: "Compensation Overview",
  disbursements: "Disbursements Overview",
  reconciliation: "Reconciliation Overview",
}

export function PayrollReportOverview({ category }: { category: Category }) {
  const account = usePortalAccount()
  const [periods, setPeriods] = useState("6")
  const canReadReports = canAccessRoute(account, "/module/payroll/reports")
  const report = useAsyncResource(
    (signal) =>
      apiRequest<Report>(
        `/api/payroll/reports?category=${category}&periods=${periods}&page=1`,
        { signal },
      ),
    [category, periods],
    {
      enabled: canReadReports && category !== "disbursements",
      fallbackError: "Couldn't load payroll reporting data.",
    },
  )
  return (
    <main className={`${contentClass} p-[clamp(16px,2.1vw,32px)]`}>
      <PageHeader
        title={titles[category]}
        description="Reporting for the latest six payroll periods with runs."
        actions={
          category === "compensation" && canReadReports ? (
            <FilterSelect
              label="Reporting period"
              value={periods}
              onChange={setPeriods}
              options={[
                { value: "3", label: "Latest 3 payroll periods" },
                { value: "6", label: "Latest 6 payroll periods" },
              ]}
            />
          ) : undefined
        }
      />
      {!canReadReports ? (
        <p className="text-sm text-muted-foreground">
          Payroll Reports access is required to view these summaries.
        </p>
      ) : category === "disbursements" ? (
        <PayrollDisbursementsOverviewContent />
      ) : report.error ? (
        <SidePanelError message={report.error} onRetry={report.retry} />
      ) : report.data && category === "compensation" ? (
        <PayrollCompensationOverviewContent
          report={report.data}
          periods={periods}
        />
      ) : report.data ? (
        <div className="mt-4 grid gap-4">
          <p className="m-0 text-xs text-muted-foreground">
            {report.data.scope.from && report.data.scope.to
              ? `${formatPayrollDate(report.data.scope.from)} – ${formatPayrollDate(report.data.scope.to)} · ${report.data.scope.periods} periods`
              : "No payroll periods match this scope."}
          </p>
          <KpiCards
            label="Report totals"
            pending={false}
            unavailable={false}
            showCharts={false}
            className="grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
            metrics={report.data.metrics.map((metric) => ({
              label: metric.label,
              value: Number(metric.value || 0),
              formattedValue: metric.value
                ? metric.money
                  ? formatPayrollMoney(metric.value)
                  : undefined
                : "Unavailable",
              icon: metric.money ? Banknote : ClipboardList,
              iconClassName: "text-[color:var(--portal-selected-text,#274b9d)]",
              description: "Selected reporting scope",
            }))}
          />
        </div>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Loading report…
        </p>
      )}
    </main>
  )
}
