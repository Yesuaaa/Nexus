import { notFound } from "next/navigation"
import {
  PayrollSettingsPage,
  type PayrollSettingsSection,
} from "@/features/payroll/pages/payroll-settings-page"

export default async function Page({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  const { section } = await params
  if (
    ![
      "schedule",
      "overtime-premium",
      "payslips",
      "disbursements",
      "readiness",
      "audit-history",
    ].includes(section)
  )
    notFound()
  return <PayrollSettingsPage section={section as PayrollSettingsSection} />
}
