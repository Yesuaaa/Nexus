import { useId, type ReactNode } from "react"
import { Info } from "lucide-react"
import * as Dialog from "@radix-ui/react-dialog"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"

/**
 * Small "i" button that reveals `children` in a tooltip on hover or
 * keyboard focus. The tooltip is linked via aria-describedby.
 */
export function InfoTip({
  label,
  children,
  controls,
  align = "center",
}: {
  /** Accessible name for the icon button, e.g. "About QA Team". */
  label: string
  children: ReactNode
  controls?: ReactNode
  align?: "center" | "end"
}) {
  const id = useId()
  const iconClass = cn(
    "grid size-5 place-items-center rounded-full text-[color:var(--portal-muted-foreground,#738096)] transition-colors hover:text-foreground motion-reduce:transition-none",
    focusRing,
  )

  if (controls) {
    return (
      <Dialog.Root modal={false}>
        <div className="relative inline-flex align-middle">
          <Dialog.Trigger asChild>
            <button type="button" aria-label={label} className={iconClass}>
              <Info size={14} aria-hidden="true" />
            </button>
          </Dialog.Trigger>
          <Dialog.Content className="absolute top-full left-1/2 z-40 mt-2 grid w-64 -translate-x-1/2 gap-3 rounded-md border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg max-[559px]:fixed max-[559px]:inset-x-4 max-[559px]:top-auto max-[559px]:w-auto max-[559px]:translate-x-0">
            <Dialog.Title className="font-semibold">{label}</Dialog.Title>
            <Dialog.Description className="leading-relaxed text-muted-foreground">
              {children}
            </Dialog.Description>
            {controls}
          </Dialog.Content>
        </div>
      </Dialog.Root>
    )
  }

  return (
    <span className="group/info relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className={cn(iconClass, "cursor-help")}
      >
        <Info size={14} aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute top-full left-1/2 z-30 mt-1.5 w-max max-w-64 -translate-x-1/2 translate-y-0.5 rounded-md bg-[var(--portal-tooltip-surface,#0f1a2e)] px-2.5 py-1.5 text-[11px] leading-snug font-normal tracking-normal text-white opacity-0 shadow-[0_6px_18px_rgb(7_15_31_/_18%)] transition-[opacity,transform,visibility] duration-150 group-focus-within/info:visible group-focus-within/info:translate-y-0 group-focus-within/info:opacity-100 group-hover/info:visible group-hover/info:translate-y-0 group-hover/info:opacity-100 motion-reduce:transition-none",
          align === "end" && "right-0 left-auto translate-x-0",
        )}
      >
        {children}
      </span>
    </span>
  )
}
