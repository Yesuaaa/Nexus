import { Info, ShieldCheck, UserRound } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { panelMuted } from "@/components/ui/panel-styles"
import { SidePanelFieldset } from "@/components/ui/side-panel"
import { cn } from "@/lib/utils"
import type { EmployeeAccountRole } from "../api/employees-api"

const roles = [
  {
    value: "STAFF",
    label: "Staff",
    description:
      "Standard employee access to assigned features and personal records.",
    icon: UserRound,
  },
  {
    value: "ADMIN",
    label: "Administrator",
    description: "Management access with configurable module permissions.",
    icon: ShieldCheck,
  },
] as const

export function EmployeeRoleStep({
  value,
  onChange,
}: {
  value: EmployeeAccountRole | ""
  onChange: (value: EmployeeAccountRole) => void
}) {
  return (
    <SidePanelFieldset
      title="Choose an account role"
      description="Select the level of access this employee needs."
    >
      <div className="grid gap-3 sm:col-span-2">
        {roles.map(({ value: role, label, description, icon: Icon }) => (
          <label
            key={role}
            className={cn(
              "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-xl border p-4 transition-colors motion-reduce:transition-none",
              value === role
                ? "border-[color:var(--portal-ring,#294c96)] bg-[var(--portal-selected,#eef3ff)]"
                : "border-border hover:bg-[var(--portal-hover,#f1f5fc)]",
            )}
          >
            <span
              className={cn(
                "grid size-10 place-items-center rounded-lg",
                value === role
                  ? "bg-[var(--portal-selected,#e3eaf8)] text-[color:var(--portal-selected-text,#203f8c)]"
                  : "bg-[var(--portal-hover,#f1f5fc)] text-muted-foreground",
              )}
            >
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="grid gap-1 pt-0.5">
              <span
                id={`employee-role-${role}`}
                className="text-sm font-semibold"
              >
                {label}
              </span>
              <span
                id={`employee-role-${role}-description`}
                className={panelMuted}
              >
                {description}
              </span>
            </span>
            <input
              type="radio"
              name="employee-create-role"
              value={role}
              checked={value === role}
              required
              onChange={() => onChange(role)}
              aria-labelledby={`employee-role-${role}`}
              aria-describedby={`employee-role-${role}-description`}
              className={cn(
                "size-4 shrink-0 cursor-pointer accent-[var(--portal-brand,#203f8c)]",
                focusRing,
              )}
            />
          </label>
        ))}
        {value !== "STAFF" && (
          <p className={cn("m-0 flex items-start gap-2", panelMuted)}>
            <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            You’ll configure administrator permissions after entering employee
            details.
          </p>
        )}
      </div>
    </SidePanelFieldset>
  )
}
