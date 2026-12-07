import { Check } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { Pill } from "@/components/ui/pill"
import type { DepartmentColor } from "@/features/departments/model/department-color"
import { cn } from "@/lib/utils"

export const departmentColors = [
  {
    value: "blue",
    label: "Blue",
    pill: "bg-[color:color-mix(in_srgb,#dbe8ff_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#2b4a8b_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#5b8def]",
  },
  {
    value: "violet",
    label: "Violet",
    pill: "bg-[color:color-mix(in_srgb,#ece5ff_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#5b3fb0_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#8b6cf0]",
  },
  {
    value: "pink",
    label: "Pink",
    pill: "bg-[color:color-mix(in_srgb,#fde4f1_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#a1286b_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#e65aa8]",
  },
  {
    value: "orange",
    label: "Orange",
    pill: "bg-[color:color-mix(in_srgb,#ffe9d6_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#a4500f_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#f08a3c]",
  },
  {
    value: "teal",
    label: "Teal",
    pill: "bg-[color:color-mix(in_srgb,#d9f3f0_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#14716a_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#2bb3a6]",
  },
  {
    value: "amber",
    label: "Yellow",
    pill: "bg-[color:color-mix(in_srgb,#fff1c9_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#8a6100_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#e5b025]",
  },
  {
    value: "slate",
    label: "Slate",
    pill: "bg-[color:color-mix(in_srgb,#e6eaf0_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#44546b_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#8494ab]",
  },
  {
    value: "green",
    label: "Green",
    pill: "bg-[color:color-mix(in_srgb,#dcf3e1_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#1f6b35_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#3eb35f]",
  },
  {
    value: "red",
    label: "Red",
    pill: "bg-[color:color-mix(in_srgb,#fde1e1_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#a3262b_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#e5484d]",
  },
  {
    value: "brown",
    label: "Brown",
    pill: "bg-[color:color-mix(in_srgb,#efe4dc_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#6b4430_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#a8785a]",
  },
  {
    value: "cyan",
    label: "Cyan",
    pill: "bg-[color:color-mix(in_srgb,#d6f1fa_var(--portal-badge-tint,100%),var(--card))] text-[color:color-mix(in_srgb,#0e6f8a_var(--portal-badge-ink,100%),var(--foreground))]",
    swatch: "bg-[#2fb6dc]",
  },
] as const

const presetColors: Record<string, DepartmentColor> = {
  administration: "blue",
}

function nameKey(name: string) {
  return name.trim().toLowerCase()
}

export function autoDepartmentColor(name: string): DepartmentColor {
  const key = nameKey(name)
  const preset = presetColors[key]
  if (preset) return preset
  const pool = departmentColors.filter((item) => item.value !== "blue")
  let hash = 0
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  }
  return pool[hash % pool.length].value
}

export function resolveDepartmentColor(
  color: string | null | undefined,
  name: string,
) {
  const found = departmentColors.find((item) => item.value === color)
  if (found) return found
  const auto = autoDepartmentColor(name)
  return (
    departmentColors.find((item) => item.value === auto) ?? departmentColors[0]
  )
}

type DepartmentLike = { id: string; name: string; color?: string | null }

export function getDepartmentColorValue(department: DepartmentLike) {
  return resolveDepartmentColor(department.color, department.name).value
}

export function DepartmentPill({
  department,
  className,
}: {
  department: DepartmentLike
  className?: string
}) {
  const color = resolveDepartmentColor(department.color, department.name)
  return <Pill className={cn(color.pill, className)}>{department.name}</Pill>
}

export function DepartmentColorPicker({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (value: DepartmentColor) => void
  disabled?: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Department color"
      className="flex flex-wrap gap-2"
    >
      {departmentColors.map((item) => {
        const selected = item.value === value
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={item.label}
            disabled={disabled}
            className={cn(
              "grid size-7 cursor-pointer place-items-center rounded-full border-2 border-transparent disabled:cursor-not-allowed disabled:opacity-50",
              item.swatch,
              selected && "border-white ring-2 ring-[#203f8c]",
              focusRing,
            )}
            onClick={() => onChange(item.value)}
          >
            {selected && (
              <Check size={14} className="text-white" aria-hidden="true" />
            )}
          </button>
        )
      })}
    </div>
  )
}
