"use client"

import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps, ReactNode } from "react"

type HistoryBackLinkProps = Omit<
  ComponentProps<typeof Link>,
  "children" | "onNavigate"
> & {
  children?: ReactNode
  historyPath?: string
}

type NavigationHistory = {
  currentEntry: { index: number } | null
  entries: () => { url: string | null }[]
}

/**
 * The path visited just before this one in this tab. The browser only lists
 * pages of this site, so a search engine or another site gives null.
 */
function previousPath() {
  const { navigation } = window as unknown as { navigation?: NavigationHistory }
  const index = navigation?.currentEntry?.index ?? 0
  const url = index > 0 ? navigation?.entries()[index - 1]?.url : null
  return url ? new URL(url).pathname : null
}

/** Goes back within the site, or follows `href` when there is no useful page to return to. */
export function HistoryBackLink({
  className = "inline-flex items-center gap-2.5 text-xs text-(color:--landing-muted) hover:text-[color:var(--portal-selected-text,#203f8c)]",
  children,
  historyPath,
  ...props
}: HistoryBackLinkProps) {
  const router = useRouter()

  return (
    <Link
      {...props}
      className={className}
      onNavigate={(event) => {
        const current = window.location.pathname
        const previous = previousPath()
        // A page below this one, such as its inquiry form, links back here, so
        // returning to it would loop.
        if (
          !previous ||
          (historyPath && previous !== historyPath) ||
          previous === current ||
          previous.startsWith(`${current}/`)
        )
          return
        event.preventDefault()
        router.back()
      }}
    >
      {children ?? (
        <>
          <ArrowLeft size={16} aria-hidden="true" />
          Go Back
        </>
      )}
    </Link>
  )
}
