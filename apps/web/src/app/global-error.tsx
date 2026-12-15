"use client"

import { UnexpectedError } from "@/components/ui/unexpected-error"
import "../fonts.css"
import "../index.css"

// Replaces the root layout when the layout itself fails, so it brings its own
// document and styles.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>EXP Digital Solutions</title>
        <UnexpectedError retry={retry} />
      </body>
    </html>
  )
}
