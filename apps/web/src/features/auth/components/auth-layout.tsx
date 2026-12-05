import type { ReactNode } from "react"

type AuthLayoutProps = {
  centered?: boolean
  clientSplit?: boolean
  language: string
  visual: ReactNode
  header: ReactNode
  footer: ReactNode
  children: ReactNode
}

export function AuthLayout({
  centered = false,
  clientSplit = false,
  language,
  visual,
  header,
  footer,
  children,
}: AuthLayoutProps) {
  if (centered) {
    return (
      <main
        className="flex min-h-svh flex-col bg-[var(--portal-canvas)] text-foreground"
        lang={language}
      >
        <div className="flex min-h-svh min-w-0 flex-col">
          {header}
          <section className="flex flex-1 items-center justify-center px-6 py-8 sm:px-9">
            {children}
          </section>
          {footer}
        </div>
      </main>
    )
  }
  if (clientSplit) {
    return (
      <main
        className="grid min-h-svh grid-cols-[minmax(0,60%)_minmax(400px,40%)] bg-background text-foreground max-[850px]:block"
        lang={language}
      >
        {visual}
        <section className="flex min-h-svh min-w-0 flex-col bg-background">
          {header}
          {children}
          {footer}
        </section>
      </main>
    )
  }
  return (
    <main
      className="grid h-svh overflow-hidden grid-cols-[minmax(0,57%)_minmax(440px,43%)] bg-background text-foreground max-[1100px]:grid-cols-[minmax(0,52%)_minmax(400px,48%)] max-[850px]:block max-[850px]:h-auto max-[850px]:min-h-svh max-[850px]:overflow-visible"
      lang={language}
    >
      {visual}
      <section className="flex h-svh min-h-0 min-w-0 flex-col overflow-hidden max-[850px]:h-auto max-[850px]:min-h-svh max-[850px]:overflow-visible">
        {header}
        {children}
        {footer}
      </section>
    </main>
  )
}
