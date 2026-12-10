"use client"

import { UnexpectedError } from "@/components/ui/unexpected-error"

// The sidebar and top bar stay usable; only the failed page is replaced.
export default function PortalPageError({ retry }: { retry: () => void }) {
  return (
    <div className="mt-2 overflow-hidden rounded-xl [&>main]:min-h-[calc(100dvh-84px)]">
      <UnexpectedError retry={retry} />
    </div>
  )
}
