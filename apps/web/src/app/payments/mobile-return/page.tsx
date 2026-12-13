"use client"

import { Suspense, useEffect, useMemo } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { buildMobilePaymentReturn } from "@/features/billing/lib/mobile-return"

function MobileReturnContent() {
  const searchParams = useSearchParams()
  const descriptor = useMemo(
    () =>
      buildMobilePaymentReturn({
        kind: searchParams.get("kind"),
        invoice: searchParams.get("invoice"),
        request: searchParams.get("request"),
        result: searchParams.get("result"),
      }),
    [searchParams],
  )

  useEffect(() => {
    if (!descriptor) return
    const timer = window.setTimeout(() => {
      window.location.replace(descriptor.appUrl)
    }, 150)
    return () => window.clearTimeout(timer)
  }, [descriptor])

  if (!descriptor) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-12 text-center">
        <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">
            Invalid payment return link
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            This return link is missing required payment details. Open Converyn
            directly to check your latest payment status.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <a
              href="nexus://billing"
              className="inline-flex w-full items-center justify-center rounded-lg bg-[#0B1D39] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#142c52]"
            >
              Open Converyn
            </a>
            <Link
              href="/billing-logs"
              className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Continue on web
            </Link>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <div className="w-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">
          Returning to Converyn
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Converyn will verify your payment status directly with our servers
          once the app opens. If the app does not open automatically, choose an
          option below.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <a
            href={descriptor.appUrl}
            className="inline-flex w-full items-center justify-center rounded-lg bg-[#0B1D39] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#142c52]"
          >
            Open Converyn
          </a>
          <Link
            href={descriptor.webUrl}
            className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Continue on web
          </Link>
        </div>
      </div>
    </main>
  )
}

export default function MobilePaymentReturnPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-6 py-12 text-sm text-slate-600">
          Returning to Converyn…
        </main>
      }
    >
      <MobileReturnContent />
    </Suspense>
  )
}
