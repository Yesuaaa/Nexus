import Link from "next/link"

export const legalLinkClass =
  "rounded-sm underline-offset-4 transition-colors hover:text-[#203f8c] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#203f8c]"

export function LegalFooter({
  className = "px-6 py-6",
  privacyLabel = "Privacy Policy",
  termsLabel = "Terms of Use",
  rightsLabel = "All rights reserved.",
  showPolicyLinks = true,
}: {
  className?: string
  privacyLabel?: string
  termsLabel?: string
  rightsLabel?: string
  showPolicyLinks?: boolean
}) {
  return (
    <footer
      className={`text-center text-xs leading-relaxed text-[#52688d] ${className}`}
    >
      <div className="flex w-full flex-col items-center gap-3">
        {showPolicyLinks && (
          <nav
            aria-label="Legal"
            className="flex flex-wrap justify-center justify-self-center gap-x-5 gap-y-2"
          >
            <Link href="/privacy-policy" className={legalLinkClass}>
              {privacyLabel}
            </Link>
            <Link href="/terms-of-use" className={legalLinkClass}>
              {termsLabel}
            </Link>
          </nav>
        )}
        <span>© 2026 EXP Digital Solutions. {rightsLabel}</span>
      </div>
    </footer>
  )
}
