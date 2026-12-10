import { focusRing } from "@/components/layout/styles"

export const dropdownMenuClass =
  "rounded-lg border border-[color:var(--portal-border,#d7dfed)] bg-[var(--portal-elevated,var(--background))] p-1 shadow-[0_12px_32px_rgb(20_45_97_/_13%)]"

export const accountDropdownWidth = 288
export const topbarDropdownViewportPadding = 12
export const topbarDropdownMaxWidthClass = "max-w-[calc(100vw-24px)]"

export const dropdownItemClass = `flex min-h-[38px] w-full items-center justify-between gap-3 rounded-md border-0 bg-transparent px-[10px] text-left text-foreground cursor-pointer hover:bg-[var(--portal-hover,#eef1f8)] focus-visible:bg-[var(--portal-hover,#eef1f8)] ${focusRing}`
