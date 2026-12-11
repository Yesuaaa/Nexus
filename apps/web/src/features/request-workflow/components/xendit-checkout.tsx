"use client"

import { CreditCard, ExternalLink } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  const [checkoutUrl, setCheckoutUrl] = useState<string>()
  const [openedCheckout, setOpenedCheckout] = useState(false)
  const checkoutButton = useRef<HTMLButtonElement>(null)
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
          if (isTest) setCheckoutUrl(checkout.checkoutUrl)
          else window.location.assign(checkout.checkoutUrl)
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
      {(confirming || openedCheckout) && (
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
        ref={checkoutButton}
        type="button"
        variant={confirming ? "outline" : "brand"}
        disabled={busy || controls.busy}
        onClick={() => void submit(false)}
      >
        <CreditCard size={15} aria-hidden="true" />
        {confirming ? "Return to checkout" : "Pay with Xendit"}
      </Button>
      <Dialog
        open={checkoutUrl !== undefined}
        onOpenChange={(open) => {
          if (!open) setCheckoutUrl(undefined)
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            checkoutButton.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Xendit test checkout</DialogTitle>
            <DialogDescription>
              Checkout opens in a new tab. Close it or switch back to this tab
              to return to your conversation.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Return to client chat
              </Button>
            </DialogClose>
            <Button asChild variant="brand">
              <a
                href={checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpenedCheckout(true)}
              >
                Open Xendit checkout
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
