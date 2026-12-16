import Link from "next/link"
import { notFound } from "next/navigation"
import { buttonVariants } from "@/components/ui/button-variants"
import {
  PortalAccountError,
  PortalAccountLoading,
} from "@/features/auth/components/portal-account-state"
import "../../(portal)/portal.css"

const previewStates = [
  { value: "loading", label: "EXP logo reveal" },
  { value: "error", label: "503 error" },
] as const

export default async function PortalLoadersPage({
  searchParams,
}: {
  searchParams: Promise<{
    state?: string | string[]
    theme?: string | string[]
  }>
}) {
  if (process.env.NODE_ENV !== "development") notFound()

  const query = await searchParams
  const state = query.state === "error" ? "error" : "loading"
  const theme = query.theme === "light" ? "light" : "dark"
  const otherTheme = theme === "dark" ? "light" : "dark"

  return (
    <div data-portal-appearance={theme}>
      {state === "error" ? <PortalAccountError /> : <PortalAccountLoading />}
      <nav
        aria-label="Loader preview controls"
        className="fixed inset-x-4 bottom-8 flex flex-wrap justify-center gap-2"
      >
        {previewStates.map(({ value, label }) => (
          <Link
            key={value}
            href={{
              pathname: "/dev/portal-loaders",
              query: { state: value, theme },
            }}
            aria-current={state === value ? "page" : undefined}
            className={buttonVariants({
              variant: state === value ? "brand" : "brandOutline",
              size: "sm",
            })}
          >
            {label}
          </Link>
        ))}
        <Link
          href={{
            pathname: "/dev/portal-loaders",
            query: { state, theme: otherTheme },
          }}
          className={buttonVariants({ variant: "brandOutline", size: "sm" })}
        >
          Switch to {otherTheme}
        </Link>
      </nav>
    </div>
  )
}
