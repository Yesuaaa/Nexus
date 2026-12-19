import { ClearFiltersButton, FilterSelect } from "@/components/ui/filter-select"
import type { AdminAccessCatalog } from "../api/accounts-api"
import { AdminPermissionMatrix } from "./admin-permission-matrix"

export function AdminPermissionEditor({
  catalog,
  access,
  disabled,
  onChange,
}: {
  catalog: AdminAccessCatalog
  access: string[]
  disabled: boolean
  onChange: (access: string[]) => void
}) {
  const preset = catalog.presets.find(
    (item) => item.access.join() === access.join(),
  )

  return (
    <>
      <div className="grid gap-2">
        <span className="text-xs font-semibold">Preset</span>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Preset"
            className="flex-1"
            triggerClassName="w-full bg-background"
            value={preset?.id ?? ""}
            disabled={disabled}
            options={[
              { value: "", label: "Custom permissions", disabled: true },
              ...catalog.presets.map(({ id, label }) => ({ value: id, label })),
            ]}
            onChange={(value) => {
              const next = catalog.presets.find((item) => item.id === value)
              if (next) onChange(next.access)
            }}
          />
          <ClearFiltersButton
            disabled={disabled || access.length === 0}
            onClear={() => onChange([])}
          >
            Clear Permissions
          </ClearFiltersButton>
        </div>
        <p className="m-0 text-xs text-muted-foreground">
          Start from a template, then fine-tune each page below.
        </p>
      </div>
      <AdminPermissionMatrix
        pages={catalog.pages}
        access={access}
        disabled={disabled}
        onChange={onChange}
      />
    </>
  )
}
