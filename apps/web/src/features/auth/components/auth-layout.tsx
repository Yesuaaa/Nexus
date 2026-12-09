import type { ReactNode } from "react"

type AuthLayoutProps = {
  language: string
  visual?: ReactNode
  header: ReactNode
  footer: ReactNode
  children: ReactNode
}

export function AuthLayout({
  language,
  visual,
  header,
  footer,
  children,
}: AuthLayoutProps) {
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
      className="grid min-h-svh grid-cols-[minmax(0,2fr)_minmax(320px,1fr)] bg-background text-foreground max-[850px]:block"
      lang={language}
    >
      <div className="flex min-h-svh min-w-0 flex-col">
        {header}
        {children}
        {footer}
      </div>
      {visual}
    </main>
  )
}
