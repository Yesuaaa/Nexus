import { focusRing, iconButtonClass } from "@/components/layout/styles"

export const dropdownMenuClass =
  "rounded-lg border border-[color:var(--portal-border,#d7dfed)] bg-[var(--portal-elevated,var(--background))] p-1 shadow-[0_12px_32px_rgb(20_45_97_/_13%)]"

export const accountDropdownWidth = 288
export const topbarDropdownViewportPadding = 12
export const topbarDropdownMaxWidthClass = "max-w-[calc(100vw-24px)]"
export const topbarInboxClass = `${dropdownMenuClass} ${topbarDropdownMaxWidthClass} flex max-h-[min(620px,var(--radix-dropdown-menu-content-available-height,82dvh))] w-96 flex-col overflow-hidden p-0`
export const topbarInboxTriggerClass = `${iconButtonClass} relative text-[color:var(--portal-foreground,#1b1b1b)] transition-[color,background-color,scale] duration-200 ease-out active:scale-95 data-[state=open]:bg-[var(--portal-hover,#e9eef5)] data-[state=open]:text-[color:var(--portal-selected-text,#203a78)] motion-reduce:transition-none motion-reduce:active:scale-100`
export const topbarInboxBadgeClass =
  "absolute top-0.5 right-0 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--portal-brand,#203f8c)] px-1 text-[9px] font-medium text-white"
export const topbarInboxFilterClass =
  "min-h-[30px] cursor-pointer rounded-lg px-3 text-xs font-semibold whitespace-nowrap text-muted-foreground aria-checked:bg-muted aria-checked:text-foreground focus:bg-muted focus:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
export const topbarInboxItemClass =
  "grid cursor-pointer grid-cols-[34px_minmax(0,1fr)] items-start gap-3 rounded-[10px] py-2.5 pr-2.5 pl-7 whitespace-normal no-underline focus:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"

export const dropdownItemClass = `flex min-h-[38px] w-full items-center justify-between gap-3 rounded-md border-0 bg-transparent px-[10px] text-left text-foreground cursor-pointer hover:bg-[var(--portal-hover,#eef1f8)] focus-visible:bg-[var(--portal-hover,#eef1f8)] ${focusRing}`
