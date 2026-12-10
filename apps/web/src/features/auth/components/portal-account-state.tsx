"use client"

import { Button } from "@/components/ui/button"
import { FullPageError } from "@/components/ui/full-page-error"
import { FullPageState } from "@/components/ui/full-page-state"

export function PortalAccountLoading() {
  return (
    <FullPageState role="status">
      <span className="sr-only">Loading</span>
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2 text-[color:var(--portal-selected-text,#294a9b)] [&>span]:size-2.5 [&>span]:rounded-full [&>span]:bg-current [&>span:nth-child(2)]:[animation-delay:120ms] [&>span:nth-child(3)]:[animation-delay:240ms] motion-safe:[&>span]:animate-bounce"
      >
        <span />
        <span />
        <span />
      </div>
    </FullPageState>
  )
}

export function PortalAccountError() {
  return (
    <FullPageError
      role="alert"
      code={503}
      title="We couldn’t load your account"
      description="Something went wrong on our end. Refresh the page to try again, and contact support if it keeps happening."
      action={
        <Button
          type="button"
          variant="brand"
          size="sm"
          className="rounded-lg px-4 text-[11px] font-semibold"
          onClick={() => window.location.reload()}
        >
          Refresh page
        </Button>
      }
    />
  )
}
