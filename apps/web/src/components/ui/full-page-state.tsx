import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function FullPageState({
  children,
  role,
  className,
}: {
  children: ReactNode
  role?: "alert" | "status"
  className?: string
}) {
  return (
    <main
      className={cn(
        "grid min-h-dvh place-items-center bg-[var(--portal-canvas)] px-6 text-center text-[color:var(--portal-secondary-text,#5a6f95)]",
        className,
      )}
      role={role}
    >
      {children}
    </main>
  )
}
