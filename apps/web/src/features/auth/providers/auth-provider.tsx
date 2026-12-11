"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import dynamic from "next/dynamic"
import {
  subscribeToasts,
  getToastSnapshot,
  getServerToastSnapshot,
} from "@/lib/toast"
import "@/lib/style-nonce"

const ToastViewport = dynamic(
  () =>
    import("../components/toast-viewport").then(
      (module) => module.ToastViewport,
    ),
  { ssr: false },
)

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const showToasts = useSyncExternalStore(
    subscribeToasts,
    getToastSnapshot,
    getServerToastSnapshot,
  )
  return (
    <>
      {showToasts && (
        <ToastViewport
          portal={
            pathname === "/internal/login"
              ? "workforce"
              : pathname === "/login" || pathname === "/register"
                ? "client"
                : undefined
          }
        />
      )}
      {children}
    </>
  )
}
