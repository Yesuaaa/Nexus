"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ServiceRequestReceipt } from "../api/services-api"

export function ServiceRequestConfirmation({
  receipt,
  serviceName,
  packageName,
  specialistName,
  onBackToServices,
}: {
  receipt: ServiceRequestReceipt
  serviceName: string
  packageName: string
  specialistName: string | null
  onBackToServices: () => void
}) {
  const [copyStatus, setCopyStatus] = useState("")
  const reference = receipt.referenceNumber || receipt.id

  return (
    <section
      className="mt-6 grid grid-cols-[minmax(0,7fr)_minmax(0,3fr)] items-start gap-5 max-[900px]:grid-cols-1"
      aria-label="Submitted request details"
    >
      <div className="rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-6 max-[560px]:p-4">
        <h2 className="m-0 text-lg font-bold text-[color:var(--portal-foreground,#101d35)]">
          What happens next
        </h2>
        <p className="mt-2 mb-0 max-w-[560px] text-sm leading-6 text-[color:var(--portal-muted-foreground,#587095)]">
          Track the department’s review in Booked Requests. Once they accept
          your request, you can discuss the project details in Messages.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-[var(--portal-selected,#e8eef9)] px-4 py-3">
          <dl className="m-0 min-w-0 flex-1">
            <dt className="text-xs text-[color:var(--portal-muted-foreground,#587095)]">
              Reference number
            </dt>
            <dd className="m-0 min-w-0 text-sm font-semibold text-[color:var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]">
              {reference}
            </dd>
          </dl>
          <Button
            type="button"
            variant="outline"
            className="ml-auto rounded-full border-[color:var(--portal-ring,#203f8c)] text-[color:var(--portal-selected-text,#203f8c)] hover:text-[color:var(--portal-selected-text,#203f8c)]"
            aria-label="Copy reference number"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(reference)
                setCopyStatus("Reference copied.")
              } catch {
                setCopyStatus(
                  "Couldn’t copy the reference. Select it above to copy it manually.",
                )
              }
            }}
          >
            <Copy size={16} aria-hidden="true" /> Copy
          </Button>
        </div>
        <div role="status">
          {copyStatus && <p className="mt-2 text-sm">{copyStatus}</p>}
        </div>
      </div>
      <aside
        className="rounded-2xl border border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-6 max-[560px]:p-4"
        aria-label="Request summary"
      >
        <h2 className="m-0 text-lg font-bold text-[color:var(--portal-foreground,#101d35)]">
          Request summary
        </h2>
        <dl className="mt-4 mb-5 grid text-sm">
          {[
            ["Service", serviceName],
            ["Package", packageName],
            ["Preferred specialist", specialistName || "Department to assign"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 border-b border-[color:var(--portal-border,#e3e9f2)] py-3"
            >
              <dt className="text-[color:var(--portal-muted-foreground,#587095)]">
                {label}
              </dt>
              <dd className="m-0 text-right font-semibold text-[color:var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-3">
          <Button asChild variant="brand" className="w-full rounded-full">
            <Link href="/service-requests">
              View booked requests <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full rounded-full"
            onClick={onBackToServices}
          >
            Back to services
          </Button>
        </div>
      </aside>
    </section>
  )
}
