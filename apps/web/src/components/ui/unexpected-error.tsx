"use client"

import { Button } from "@/components/ui/button"
import { FullPageError } from "@/components/ui/full-page-error"

/** Shown by the app's error files when a page fails while rendering. */
export function UnexpectedError({ retry }: { retry: () => void }) {
  return (
    <FullPageError
      role="alert"
      code={500}
      title="Something went wrong"
      description="This page couldn’t be shown. Try again, and contact support if it keeps happening."
      action={
        <Button
          type="button"
          variant="brand"
          size="sm"
          className="rounded-lg px-4 text-[11px] font-semibold"
          onClick={retry}
        >
          Try again
        </Button>
      }
    />
  )
}
