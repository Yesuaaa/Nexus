import type { ReactNode } from "react"

type ToastOptions = {
  title: string
  description?: ReactNode
  dismissLabel?: string
}
type ToastResult = "success" | "error"
export type Toast = ToastOptions & {
  id: string
  state: ToastResult | "loading"
}

let currentToast: Toast | null = null
let dismissedLoading: Toast | null = null
let requested = false
let nextId = 0
const listeners = new Set<() => void>()

export function subscribeToasts(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const getToastSnapshot = () => requested
export const getServerToastSnapshot = () => false
export const getCurrentToast = () => currentToast

function publish(toast: Toast | null) {
  currentToast = toast
  requested ||= toast !== null
  for (const listener of listeners) listener()
}

function show(state: Toast["state"], options: ToastOptions) {
  const id = `toast-${++nextId}`
  publish({ ...options, id, state })
  return id
}

export const sileo = {
  success: (options: ToastOptions) => Promise.resolve(show("success", options)),
  error: (options: ToastOptions) => Promise.resolve(show("error", options)),
  loading: (options: ToastOptions) => show("loading", options),
  resolve(id: string, state: ToastResult, options: ToastOptions) {
    // Closing the loading message must not hide how the request ended.
    if (!currentToast && dismissedLoading?.id === id) {
      const { dismissLabel } = dismissedLoading
      dismissedLoading = null
      show(state, { dismissLabel, ...options })
      return
    }
    if (currentToast?.id !== id || currentToast.state !== "loading") return
    publish({ dismissLabel: currentToast.dismissLabel, ...options, id, state })
  },
  dismiss(id: string) {
    if (currentToast?.id !== id) return
    if (currentToast.state === "loading") dismissedLoading = currentToast
    publish(null)
  },
}
