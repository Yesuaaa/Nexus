import Link from "next/link"
import { ArrowLeft } from "lucide-react"

export function ServicesHeroBackLink() {
  return (
    <Link
      href="/"
      className="relative z-10 mb-5 inline-flex items-center gap-2 text-xs text-(color:--landing-muted) hover:text-(color:--landing-action) focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--landing-focus)"
    >
      <ArrowLeft size={15} aria-hidden="true" />
      Go Back
    </Link>
  )
}
