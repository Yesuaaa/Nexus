"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Alert } from "@/components/ui/alert"
import { downloadAuthenticatedFile } from "@/features/auth/api/auth-api"

export function InvoicePdfDownload({
  path,
  number,
}: {
  path: string
  number: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  async function download() {
    setPending(true)
    setError(false)
    try {
      await downloadAuthenticatedFile(path, number + ".pdf")
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void download()}
      >
        {pending ? "Downloading…" : "Download PDF"}
      </Button>
      {error && <Alert>Could not download the invoice. Try again.</Alert>}
    </div>
  )
}
