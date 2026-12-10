import {
  DetailItem,
  DetailList,
  SidePanelSection,
} from "@/components/ui/side-panel"
import { humanizeEnum } from "@/lib/format"
import type { PayrollLeftOutEmployee } from "../../api/payroll-runs-api"

/** Who this calculation left out, so nobody is skipped without being seen. */
export function LeftOutEmployees({
  employees = [],
}: {
  employees?: PayrollLeftOutEmployee[]
}) {
  if (!employees.length) return null
  return (
    <SidePanelSection title={`Left out of this run (${employees.length})`}>
      <p className="m-0 text-xs text-[color:var(--portal-secondary-text,#52627a)]">
        These employees are inactive and have no attendance, approved overtime
        or leave in this period, so this run doesn&apos;t pay them. Check anyone
        on monthly pay. To pay someone, set them back to Active in Employee
        Management and recalculate.
      </p>
      <DetailList>
        {employees.map(({ id, employeeNumber, fullName, payType }) => (
          <DetailItem key={id} label={fullName}>
            {employeeNumber} ·{" "}
            {payType ? `${humanizeEnum(payType)} pay` : "No pay set"}
          </DetailItem>
        ))}
      </DetailList>
    </SidePanelSection>
  )
}
