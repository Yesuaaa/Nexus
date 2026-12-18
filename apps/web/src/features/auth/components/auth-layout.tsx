import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { clientAuthColumns, staffAuthColumns } from "../styles/auth-styles"
import { StaffLoginArtwork } from "./auth-visuals"

type AuthLayoutProps = {
  language: string
  visual?: ReactNode
  staffLogin?: boolean
  header: ReactNode
  footer: ReactNode
  children: ReactNode
}

export function AuthLayout({
  language,
  visual,
  staffLogin = false,
  header,
  footer,
  children,
}: AuthLayoutProps) {
  if (staffLogin) {
    return (
      <main
        className="flex min-h-svh bg-background text-foreground"
        lang={language}
      >
        <div
          className={cn(
            "grid min-[850px]:py-(--auth-gutter)",
            staffAuthColumns,
          )}
        >
          <div className="flex min-w-0 flex-col xl:px-[clamp(1rem,2vw,2rem)]">
            <div className="px-6 sm:px-7">{header}</div>
            <section className="flex flex-1 items-center justify-center px-6 py-6 sm:px-9">
              <div className="w-full max-w-[420px]">{children}</div>
            </section>
            {footer}
          </div>
          <StaffLoginArtwork />
        </div>
      </main>
    )
  }
  if (!visual) {
    return (
      <main
        className="flex min-h-svh flex-col bg-[var(--portal-canvas)] text-foreground"
        lang={language}
      >
        {header}
        <section className="flex flex-1 items-center justify-center px-6 py-8 sm:px-9">
          {children}
        </section>
        {footer}
      </main>
    )
  }
  return (
    <main
      className={cn(
        "min-h-svh bg-background text-foreground min-[850px]:grid min-[850px]:py-(--auth-gutter)",
        clientAuthColumns,
      )}
      lang={language}
    >
      {visual}
      <div className="flex min-h-svh min-w-0 flex-col min-[850px]:min-h-[calc(100svh-2*var(--auth-gutter))] xl:px-[clamp(1rem,2vw,2rem)]">
        {header}
        {children}
        {footer}
      </div>
    </main>
  )
}
