"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Check, LoaderCircle, X } from "lucide-react"
import {
  getCurrentToast,
  sileo,
  subscribeToasts,
  type Toast,
} from "@/lib/toast"
import { cn } from "@/lib/utils"
import type { AuthPortal } from "../model/types"
import { clientAuthColumns, staffAuthColumns } from "../styles/auth-styles"

const statusIcons = {
  loading: LoaderCircle,
  success: Check,
  error: X,
}
const ringGeometry = { cx: 14, cy: 14, r: 12.5 }

function ToastCard({ toast }: { toast: Toast }) {
  const { id, state, title, description, dismissLabel } = toast
  const Icon = statusIcons[state]
  const descriptionId = description ? `${id}-description` : undefined

  return (
    <div
      className="toast-card"
      data-toast={state}
      tabIndex={description ? 0 : undefined}
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={descriptionId}
    >
      <div className="toast-header">
        <span className="toast-icon" aria-hidden="true">
          <svg
            className="toast-icon-ring"
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            focusable="false"
          >
            <circle {...ringGeometry} opacity={0.37} />
            {state !== "loading" && (
              <circle
                {...ringGeometry}
                className="toast-countdown"
                pathLength={100}
                transform="rotate(-90 14 14)"
                onAnimationEnd={() => sileo.dismiss(id)}
              />
            )}
          </svg>
          <Icon
            className={cn(
              "size-[0.875em]",
              state === "loading" && "motion-safe:animate-spin",
            )}
            strokeWidth={2.75}
          />
        </span>
        <p id={`${id}-title`} className="toast-title">
          {title}
        </p>
        <button
          type="button"
          className="toast-dismiss"
          aria-label={dismissLabel ?? "Dismiss notification"}
          onClick={() => sileo.dismiss(id)}
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      {description && (
        <div className="toast-description-reveal">
          <div id={descriptionId} className="toast-description">
            {description}
          </div>
        </div>
      )}
    </div>
  )
}

export function ToastViewport({ portal }: { portal?: AuthPortal }) {
  const toast = useSyncExternalStore(subscribeToasts, getCurrentToast)
  const viewport = useRef<HTMLElement>(null)
  const [announcing, setAnnouncing] = useState(false)

  // Screen readers only announce changes to a region that already exists, and
  // this one is first mounted by the first toast. Show that toast a frame later.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setAnnouncing(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  // Pressing a toast shown over a dialog must not count as a click outside it,
  // which would close the dialog. Dialogs listen on the document.
  useEffect(() => {
    const node = viewport.current
    if (!node) return
    const keepInside = (event: PointerEvent) => event.stopPropagation()
    node.addEventListener("pointerdown", keepInside)
    return () => node.removeEventListener("pointerdown", keepInside)
  }, [])

  return (
    <section
      ref={viewport}
      className={cn(
        "toast-viewport",
        portal === "client" && clientAuthColumns,
        portal === "workforce" && staffAuthColumns,
      )}
      data-sileo-viewport
      data-auth-toast={portal}
      aria-label="Notifications"
      aria-live="polite"
    >
      <div
        className={cn(
          "toast-slot",
          portal === "client" && "min-[850px]:col-start-2",
        )}
      >
        {announcing && toast && <ToastCard key={toast.id} toast={toast} />}
      </div>
    </section>
  )
}
