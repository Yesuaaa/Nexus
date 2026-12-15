import type { ComponentProps, ReactNode } from "react"
import { focusRing } from "@/components/layout/styles"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PageHeaderPlusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M7 2.5v9M2.5 7h9" />
    </svg>
  )
}

const descriptionTones = {
  /** Staff and admin pages. */
  admin: "text-[color:var(--portal-muted-foreground,#738096)]",
  /** Client-portal pages. */
  client: "text-[color:var(--portal-secondary-text,#52627a)]",
} as const

const pageHeaderBaseClass =
  "-mx-[clamp(16px,2.1vw,32px)] flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b border-[color:var(--portal-border,#eceef1)] px-[clamp(16px,2.1vw,32px)] pt-0.5 pb-5"

export const pageHeaderFrameClass = cn(
  pageHeaderBaseClass,
  "max-[1025px]:flex-col max-[1025px]:items-stretch max-[1025px]:gap-3 max-[560px]:pb-[18px]",
)

/**
 * Classes that turn a header action into a round icon button on phones when
 * its PageHeader is in `mobileActions="icon"` mode. The label text stays in
 * the DOM (font-size 0), so the accessible name is still the full label.
 */
export const compactHeaderActionClass =
  "group-data-[compact]/header:max-[560px]:size-9 group-data-[compact]/header:max-[560px]:min-h-0 group-data-[compact]/header:max-[560px]:gap-0 group-data-[compact]/header:max-[560px]:rounded-full group-data-[compact]/header:max-[560px]:p-0 group-data-[compact]/header:max-[560px]:text-[0px]"

/**
 * Standard page header: an `<h1>` and description on the left, optional
 * actions on the right, separated from the content by a full-bleed rule.
 * Pass `headingId` when other code focuses the heading (it also makes the
 * heading programmatically focusable).
 *
 * Actions stack below the text on phones and tablets by default. Opt into
 * `mobileActions="icon"` for a compact phone row when every action has an icon.
 */
export function PageHeader({
  title,
  eyebrow,
  children,
  meta,
  description,
  actions,
  headingId,
  tone = "admin",
  mobileActions = "stack",
  titleSize = "default",
  className,
}: {
  title: ReactNode
  eyebrow?: ReactNode
  children?: ReactNode
  meta?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  headingId?: string
  tone?: keyof typeof descriptionTones
  mobileActions?: "icon" | "stack"
  titleSize?: "default" | "small"
  className?: string
}) {
  const compact = Boolean(actions) && mobileActions === "icon"
  return (
    <header
      data-compact={compact || undefined}
      className={cn(
        pageHeaderBaseClass,
        children && "flex-wrap",
        "group/header max-[560px]:pb-[18px]",
        compact
          ? "max-[560px]:grid max-[560px]:grid-cols-[minmax(0,1fr)_auto] max-[560px]:items-center max-[560px]:gap-x-3 max-[560px]:gap-y-1.5"
          : "max-[1025px]:flex-col max-[1025px]:items-stretch max-[1025px]:gap-3",
        className,
      )}
    >
      <div
        className={cn(
          "min-w-0 max-w-full flex-[1_1_18rem]",
          compact
            ? "max-[560px]:contents"
            : "max-[1025px]:w-full max-[1025px]:flex-none",
        )}
      >
        {eyebrow && (
          <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-[color:var(--portal-selected-text,#2456b6)] uppercase">
            {eyebrow}
          </p>
        )}
        <div
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2",
            compact && "max-[560px]:col-start-1 max-[560px]:row-start-1",
          )}
        >
          <h1
            id={headingId}
            tabIndex={headingId ? -1 : undefined}
            className={cn(
              "m-0 min-w-0 leading-[1.25] font-[650] tracking-[-0.03em] text-foreground [overflow-wrap:anywhere]",
              titleSize === "small" ? "text-xl" : "text-[clamp(21px,2vw,25px)]",
            )}
          >
            {title}
          </h1>
          {meta}
        </div>
        {description && (
          <p
            className={cn(
              "mt-[5px] mb-0 max-w-full text-xs leading-[1.45] [overflow-wrap:anywhere]",
              descriptionTones[tone],
              compact &&
                "max-[560px]:col-span-2 max-[560px]:row-start-2 max-[560px]:mt-0",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div
          className={cn(
            "flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:max-w-full [&>a]:whitespace-normal [&>button]:whitespace-normal",
            compact &&
              "max-[560px]:col-start-2 max-[560px]:row-start-1 max-[560px]:flex-nowrap",
          )}
        >
          {actions}
        </div>
      )}
      {children && <div className="w-full">{children}</div>}
    </header>
  )
}

/** Primary navy action for a page header, e.g. "Create Employee". */
export function PageHeaderButton({
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <Button
      variant="brand"
      size="header"
      className={cn(
        "flex-none cursor-pointer",
        focusRing,
        compactHeaderActionClass,
        className,
      )}
      {...props}
    />
  )
}
