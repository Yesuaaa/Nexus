import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import {
  clientAuthColumns,
  staffAuthColumns,
  staffLoginCanvasClass,
} from "../styles/auth-styles"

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
        className={cn("flex min-h-svh text-foreground", staffLoginCanvasClass)}
        lang={language}
      >
        <div className={cn("grid", staffAuthColumns)}>
          <div className="flex min-w-0 flex-col">
            <div className="px-6 pt-2 sm:px-10 sm:pt-5">{header}</div>
            <section className="flex flex-1 items-center justify-center px-6 py-9 sm:px-10 sm:py-14">
              <div className="w-full max-w-[344px]">{children}</div>
            </section>
            {footer}
          </div>
          <div
            aria-hidden="true"
            data-staff-login-artwork
            className="my-6 mr-6 ml-2 hidden min-h-[min(520px,75svh)] place-items-center rounded-[28px] bg-[#12234D] shadow-[0_16px_40px_#11194526] min-[850px]:grid lg:my-9 lg:mr-9 xl:my-11 xl:mr-11"
          >
            <div className="aspect-square w-4/5 max-w-[36rem] bg-[url('/auth/converyn-logo.svg')] bg-contain bg-center bg-no-repeat opacity-25 brightness-0 invert" />
          </div>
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
        "min-h-svh bg-background text-foreground min-[850px]:grid",
        clientAuthColumns,
      )}
      lang={language}
    >
      {visual}
      <div className="flex min-h-svh min-w-0 flex-col">
        {header}
        {children}
        {footer}
      </div>
    </main>
  )
}
