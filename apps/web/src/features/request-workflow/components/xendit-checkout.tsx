"use client"

import { CreditCard } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { sileo } from "@/lib/toast"
import { checkXenditPayment, startXenditCheckout } from "../api/workflow-api"
import type { WorkflowControls } from "../hooks/use-request-workflow"

export function XenditCheckout({
  requestId,
  controls,
  isTest,
}: {
  requestId: string
  controls: WorkflowControls
  isTest: boolean
}) {
  const params = useSearchParams()
  const result =
    params.get("request") === requestId ? params.get("xendit") : null
  const { refresh } = controls
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const confirming = result === "success" || pending

  useEffect(() => {
    if (!confirming) return
    const controller = new AbortController()
    void checkXenditPayment(requestId, controller.signal)
      .then(({ verified }) => {
        if (verified && !controller.signal.aborted) void refresh()
      })
      .catch(() => {
        // The existing workflow refresh and the Check payment button can recover.
      })
    return () => controller.abort()
  }, [confirming, refresh, requestId])

  async function submit(checkOnly: boolean) {
    setBusy(true)
    try {
      if (checkOnly) {
        const { verified } = await checkXenditPayment(requestId)
        if (verified) await refresh()
      } else {
        const checkout = await startXenditCheckout(requestId)
        if (checkout.status === "checkout") {
          window.location.assign(checkout.checkoutUrl)
          return
        }
        if (checkout.status === "confirming") setPending(true)
        else await refresh()
      }
    } catch (error) {
      sileo.error({
        title: "Xendit checkout",
        description:
          error instanceof Error ? error.message : "Please try again.",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-2">
      {(result === "success" || result === "cancelled") && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            window.location.assign(
              `nexus://requests/${encodeURIComponent(requestId)}?checkout=return`,
            )
          }}
        >
          Open in Converyn mobile
        </Button>
      )}
      <p className="m-0 text-xs" role="status">
        {confirming
          ? isTest
            ? "Confirming your test payment with Xendit."
            : "Confirming your payment with Xendit."
          : result === "cancelled"
            ? "You left checkout. You can return to Xendit to try again."
            : isTest
              ? "Use a Xendit test card at checkout."
              : "Complete your payment on Xendit’s secure checkout page."}
      </p>
      {confirming && (
        <Button
          type="button"
          variant="brand"
          disabled={busy || controls.busy}
          onClick={() => void submit(true)}
        >
          Check payment
        </Button>
      )}
      <Button
        type="button"
        variant={confirming ? "outline" : "brand"}
        disabled={busy || controls.busy}
        onClick={() => void submit(false)}
      >
        <CreditCard size={15} aria-hidden="true" />
        {confirming ? "Return to checkout" : "Pay with Xendit"}
      </Button>
    </div>
  )
}
