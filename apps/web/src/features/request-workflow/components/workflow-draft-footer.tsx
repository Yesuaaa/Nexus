import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { workflowButton } from "./workflow-primitives"

export const draftSecondaryButton = "h-9 min-w-[92px] text-[11px]"
/** Shape of the primary draft action; pair with `<Button variant="brand">`. */
export const draftPrimaryButton = `${workflowButton} min-w-[130px]`

export function WorkflowDraftFooter({
  children,
  sticky = false,
  fullBleed = false,
}: {
  children: ReactNode
  sticky?: boolean
  fullBleed?: boolean
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap justify-end gap-2 border-t border-[color:var(--portal-border,#e8ebef)] pt-3",
        // Cover the frame's horizontal and bottom padding while fields scroll
        // behind the sticky actions. Keep the divider and buttons inset.
        sticky &&
          "sticky bottom-0 z-10 bg-[var(--portal-elevated,white)] before:absolute before:-bottom-3 before:top-0 before:-z-10 before:bg-[var(--portal-elevated,white)]",
        sticky &&
          (fullBleed
            ? "before:inset-x-0"
            : "before:pointer-events-none before:-inset-x-4"),
        fullBleed && "-mx-4 -mb-3 px-4 pb-3",
      )}
    >
      {children}
    </div>
  )
}
