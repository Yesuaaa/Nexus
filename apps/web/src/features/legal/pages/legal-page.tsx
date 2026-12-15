import Image from "next/image"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { contactPath } from "@/lib/support-contact"
import { LegalFooter, legalLinkClass } from "../components/legal-footer"
import type { LegalDocument } from "../content/legal-content"

export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-[#dce3ed]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3 sm:px-10">
          <Link
            href="/"
            aria-label="EXP Digital Solutions home"
            className={legalLinkClass}
          >
            <Image
              src="/auth/exp-logo.svg"
              alt="EXP"
              width={134}
              height={67}
              className="origin-left scale-50"
              priority
            />
          </Link>
          <nav
            aria-label="Account"
            className="flex items-center gap-3 sm:gap-5"
          >
            <Button
              asChild
              variant="ghost"
              className="h-10 rounded-full px-3 text-[13px] font-medium text-[#203f8c] hover:bg-[#e8edf3] hover:text-[#203f8c]"
            >
              <Link href="/login">Sign In</Link>
            </Button>
            <Button
              asChild
              variant="brand"
              className="h-10 px-5 text-[13px] font-medium"
            >
              <Link href="/register">
                Register
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-6xl px-6 py-12 sm:px-10 sm:py-16"
      >
        <div className="max-w-2xl">
          <h1 className="text-4xl font-semibold tracking-tight text-[#203f8c] sm:text-5xl">
            {document.title}
          </h1>
          <p className="mt-5 text-base leading-7 text-[#52688d]">
            {document.summary}
          </p>
        </div>

        <div className="mt-10 grid items-start gap-8 lg:mt-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
          <nav
            aria-label="On this page"
            className="rounded-2xl border border-[#dce3ed] p-5 min-[1025px]:sticky min-[1025px]:top-8"
          >
            <h2 className="text-xs font-semibold tracking-wider text-[#203f8c] uppercase">
              On this page
            </h2>
            <ol className="mt-4 grid gap-3">
              {document.sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className={`flex gap-3 text-xs leading-5 text-[#52688d] ${legalLinkClass}`}
                  >
                    <span className="tabular-nums text-[#8795ad]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article
            aria-label={document.title}
            className="min-w-0 rounded-2xl border border-[#dce3ed] bg-white px-6 py-2 sm:px-10"
          >
            {document.sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-8 border-b border-[#e8edf3] py-7 last:border-0 sm:py-8"
              >
                <h2 className="text-lg font-semibold tracking-tight text-[#203f8c]">
                  <span className="mr-3 text-sm font-medium text-[#8795ad]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {section.title}
                </h2>
                {section.paragraphs.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="mt-4 text-sm leading-7 text-[#52688d]"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
            <div className="border-t border-[#e8edf3] py-6">
              <Link
                href={contactPath}
                className={`inline-flex items-center gap-2 text-sm font-semibold text-[#203f8c] ${legalLinkClass}`}
              >
                Contact EXP Digital Solutions
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </main>

      <LegalFooter
        showPolicyLinks={false}
        className="border-t border-[#dce3ed] px-6 py-7"
      />
    </div>
  )
}
