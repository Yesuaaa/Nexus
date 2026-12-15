import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { AnimatedErrorCode } from "./animated-error-code"
import { FullPageState } from "./full-page-state"

export function FullPageError({
  code,
  title,
  description,
  action,
  role,
}: {
  code: 404 | 500 | 503
  title: string
  description?: string
  action: ReactNode
  role?: "alert"
}) {
  return (
    <FullPageState
      role={role}
      className="grid-rows-[1fr_auto] gap-y-4 bg-[var(--error-page-canvas,#ebf0f6)] py-2"
    >
      <div className="flex flex-col items-center">
        <AnimatedErrorCode code={code} />
        <h1
          className={cn(
            "leading-tight font-bold tracking-tight text-foreground",
            code === 500
              ? "mt-3 text-2xl"
              : "-mt-5 text-[clamp(1.25rem,2.4vw,1.75rem)]",
          )}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-xs text-[11px] leading-[17px]">
            {description}
          </p>
        )}
        <div className="mt-5">{action}</div>
      </div>
      <footer className="text-[10px] leading-4">
        &copy; {new Date().getFullYear()} EXP Digital Solutions
      </footer>
    </FullPageState>
  )
}
